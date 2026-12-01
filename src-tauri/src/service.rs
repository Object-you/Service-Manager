use portable_pty::{native_pty_system, Child as PtyChild, ChildKiller, CommandBuilder, PtySize};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    io::{Read, Write},
    path::PathBuf,
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{api::path::app_config_dir, AppHandle, Manager, State};

const LOG_EVENT: &str = "service://log";
const STATUS_EVENT: &str = "service://status";
const CONFIG_FILE_NAME: &str = "services.json";
const DEFAULT_SERVICE_COLOR: &str = "none";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ServiceStatus {
    NotStarted,
    Running,
    Error,
    Stopped,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceConfig {
    pub id: String,
    pub name: String,
    pub workdir: String,
    pub command: String,
    #[serde(default = "default_service_color")]
    pub color: String,
    pub created_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceRuntime {
    pub status: ServiceStatus,
    pub pid: Option<u32>,
    pub start_time: Option<u64>,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceLogPayload {
    pub service_id: String,
    pub line: String,
    pub stream: String,
    pub ts: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceStatusPayload {
    pub service_id: String,
    pub status: ServiceStatus,
    pub pid: Option<u32>,
    pub start_time: Option<u64>,
    pub last_error: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpsertServicePayload {
    pub id: Option<String>,
    pub name: String,
    pub workdir: String,
    pub command: String,
    pub color: String,
}

fn default_service_color() -> String {
    DEFAULT_SERVICE_COLOR.to_string()
}

#[derive(Clone)]
struct ManagedProcess {
    pid: u32,
    child: Arc<Mutex<Box<dyn PtyChild + Send + Sync>>>,
    killer: Arc<Mutex<Box<dyn ChildKiller + Send + Sync>>>,
    stdin: Arc<Mutex<Box<dyn Write + Send>>>,
    stop_requested: Arc<AtomicBool>,
}

#[derive(Default)]
struct ServiceEngine {
    loaded: bool,
    config_path: Option<PathBuf>,
    services: Vec<ServiceConfig>,
    runtimes: HashMap<String, ServiceRuntime>,
    processes: HashMap<String, ManagedProcess>,
}

pub struct AppShared {
    engine: Mutex<ServiceEngine>,
}

impl AppShared {
    pub fn new() -> Self {
        Self {
            engine: Mutex::new(ServiceEngine::default()),
        }
    }

    fn now_millis() -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_millis() as u64)
            .unwrap_or(0)
    }

    fn home_dir() -> Option<String> {
        std::env::var("HOME").ok()
    }

    fn expand_tilde(value: &str) -> String {
        if value == "~" {
            return Self::home_dir().unwrap_or_else(|| value.to_string());
        }
        if let Some(stripped) = value.strip_prefix("~/") {
            if let Some(home) = Self::home_dir() {
                return format!("{home}/{stripped}");
            }
        }
        value.to_string()
    }

    fn build_shell_path() -> String {
        let mut paths = vec![
            "/opt/homebrew/bin".to_string(),
            "/usr/local/bin".to_string(),
            "/opt/homebrew/sbin".to_string(),
            "/usr/local/sbin".to_string(),
            "/usr/bin".to_string(),
            "/bin".to_string(),
            "/usr/sbin".to_string(),
            "/sbin".to_string(),
        ];

        if let Some(home) = Self::home_dir() {
            paths.push(format!("{home}/.nvm/versions/node/current/bin"));
            paths.push(format!("{home}/.volta/bin"));
            paths.push(format!("{home}/.fnm"));
        }

        if let Ok(current_path) = std::env::var("PATH") {
            paths.push(current_path);
        }

        paths.join(":")
    }

    fn resolve_binary(bin: &str) -> Option<String> {
        let candidates = [
            format!("/opt/homebrew/bin/{bin}"),
            format!("/usr/local/bin/{bin}"),
            format!("/usr/bin/{bin}"),
        ];

        candidates
            .into_iter()
            .find(|candidate| std::path::Path::new(candidate).exists())
    }

    fn normalize_startup_command(command: &str) -> String {
        let trimmed = command.trim();
        let Some((head, tail)) = trimmed.split_once(' ') else {
            return Self::resolve_binary(trimmed).unwrap_or_else(|| trimmed.to_string());
        };

        match head {
            "npm" | "npx" | "node" | "pnpm" | "yarn" => {
                let binary = Self::resolve_binary(head).unwrap_or_else(|| head.to_string());
                format!("{binary} {tail}")
            }
            _ => trimmed.to_string(),
        }
    }

    fn kill_process(pid: u32) {
        let pid_text = pid.to_string();
        if cfg!(target_os = "windows") {
            let _ = Command::new("taskkill")
                .args(["/PID", &pid_text, "/T", "/F"])
                .status();
        } else {
            let descendants = AppShared::collect_descendants(pid);
            for child_pid in descendants.iter().rev() {
                let _ = Command::new("/bin/kill")
                    .args(["-TERM", &child_pid.to_string()])
                    .status();
            }
            let _ = Command::new("/bin/kill")
                .args(["-TERM", &pid_text])
                .status();

            std::thread::sleep(Duration::from_millis(350));

            let survivors = AppShared::collect_descendants(pid);
            for child_pid in survivors.iter().rev() {
                let _ = Command::new("/bin/kill")
                    .args(["-KILL", &child_pid.to_string()])
                    .status();
            }
            let _ = Command::new("/bin/kill")
                .args(["-KILL", &pid_text])
                .status();
        }
    }

    fn collect_descendants(root_pid: u32) -> Vec<u32> {
        let mut queue = vec![root_pid];
        let mut descendants = Vec::new();
        while let Some(parent_pid) = queue.pop() {
            let output = Command::new("/usr/bin/pgrep")
                .args(["-P", &parent_pid.to_string()])
                .output();
            let Ok(output) = output else {
                continue;
            };
            if !output.status.success() {
                continue;
            }
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                if let Ok(child_pid) = line.trim().parse::<u32>() {
                    descendants.push(child_pid);
                    queue.push(child_pid);
                }
            }
        }
        descendants
    }

    fn init_if_needed(&self, app_handle: &AppHandle) -> Result<(), String> {
        let mut engine = self.engine.lock().map_err(|_| "状态锁被占用".to_string())?;
        if engine.loaded {
            return Ok(());
        }
        let dir = app_config_dir(&app_handle.config())
            .ok_or_else(|| "无法定位应用配置目录".to_string())?
            .join("local-service-manager");
        fs::create_dir_all(&dir).map_err(|error| format!("创建配置目录失败: {error}"))?;
        let config_path = dir.join(CONFIG_FILE_NAME);
        if !config_path.exists() {
            fs::write(&config_path, "[]")
                .map_err(|error| format!("初始化配置文件失败: {error}"))?;
        }

        let data =
            fs::read_to_string(&config_path).map_err(|error| format!("读取配置失败: {error}"))?;
        let services: Vec<ServiceConfig> =
            serde_json::from_str(&data).map_err(|error| format!("解析配置失败: {error}"))?;
        let mut runtimes = HashMap::new();
        for service in &services {
            runtimes.insert(
                service.id.clone(),
                ServiceRuntime {
                    status: ServiceStatus::NotStarted,
                    pid: None,
                    start_time: None,
                    last_error: None,
                },
            );
        }

        engine.loaded = true;
        engine.config_path = Some(config_path);
        engine.services = services;
        engine.runtimes = runtimes;
        Ok(())
    }

    fn persist_services(engine: &ServiceEngine) -> Result<(), String> {
        let Some(path) = engine.config_path.as_ref() else {
            return Err("配置路径不存在".to_string());
        };
        let json = serde_json::to_string_pretty(&engine.services)
            .map_err(|error| format!("序列化配置失败: {error}"))?;
        fs::write(path, json).map_err(|error| format!("写入配置失败: {error}"))
    }

    fn emit_status(app_handle: &AppHandle, payload: ServiceStatusPayload) {
        let _ = app_handle.emit_all(STATUS_EVENT, payload);
    }

    fn emit_log(app_handle: &AppHandle, payload: ServiceLogPayload) {
        let _ = app_handle.emit_all(LOG_EVENT, payload);
    }
}

#[tauri::command]
pub fn load_services(
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<Vec<ServiceConfig>, String> {
    state.init_if_needed(&app_handle)?;
    let engine = state
        .engine
        .lock()
        .map_err(|_| "状态锁被占用".to_string())?;
    Ok(engine.services.clone())
}

#[tauri::command]
pub fn load_runtime_snapshot(
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<HashMap<String, ServiceRuntime>, String> {
    state.init_if_needed(&app_handle)?;
    let engine = state
        .engine
        .lock()
        .map_err(|_| "状态锁被占用".to_string())?;
    Ok(engine.runtimes.clone())
}

#[tauri::command]
pub fn upsert_service(
    payload: UpsertServicePayload,
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<ServiceConfig, String> {
    state.init_if_needed(&app_handle)?;
    let mut engine = state
        .engine
        .lock()
        .map_err(|_| "状态锁被占用".to_string())?;
    let candidate_id = payload
        .id
        .clone()
        .unwrap_or_else(|| format!("service-{}", AppShared::now_millis()));
    let created_at = engine
        .services
        .iter()
        .find(|item| item.id == candidate_id)
        .map(|item| item.created_at)
        .unwrap_or_else(AppShared::now_millis);
    let config = ServiceConfig {
        id: candidate_id.clone(),
        name: payload.name,
        workdir: payload.workdir,
        command: payload.command,
        color: payload.color,
        created_at,
    };

    if payload.id.is_some() {
        let mut updated = false;
        for service in &mut engine.services {
            if service.id == candidate_id {
                service.name = config.name.clone();
                service.workdir = config.workdir.clone();
                service.command = config.command.clone();
                service.color = config.color.clone();
                updated = true;
            }
        }
        if !updated {
            engine.services.push(config.clone());
        }
    } else {
        engine.services.push(config.clone());
    }
    engine
        .runtimes
        .entry(config.id.clone())
        .or_insert(ServiceRuntime {
            status: ServiceStatus::NotStarted,
            pid: None,
            start_time: None,
            last_error: None,
        });
    AppShared::persist_services(&engine)?;
    Ok(config)
}

#[tauri::command]
pub fn remove_service(
    service_id: String,
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<(), String> {
    state.init_if_needed(&app_handle)?;
    stop_service(service_id.clone(), state.clone(), app_handle.clone())?;
    let mut engine = state
        .engine
        .lock()
        .map_err(|_| "状态锁被占用".to_string())?;
    engine.services.retain(|item| item.id != service_id);
    engine.runtimes.remove(&service_id);
    AppShared::persist_services(&engine)?;
    Ok(())
}

#[tauri::command]
pub fn start_service(
    service_id: String,
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<(), String> {
    state.init_if_needed(&app_handle)?;
    let startup_command_for_existing = {
        let engine = state
            .engine
            .lock()
            .map_err(|_| "状态锁被占用".to_string())?;
        let service = engine
            .services
            .iter()
            .find(|item| item.id == service_id)
            .ok_or_else(|| "服务不存在".to_string())?;
        AppShared::normalize_startup_command(&service.command)
    };
    let (service, active_process) = {
        let engine = state
            .engine
            .lock()
            .map_err(|_| "状态锁被占用".to_string())?;
        let service = engine
            .services
            .iter()
            .find(|item| item.id == service_id)
            .cloned()
            .ok_or_else(|| "服务不存在".to_string())?;
        let active = engine.processes.get(&service_id).cloned();
        (service, active)
    };

    if active_process.is_some() {
        let process = active_process.unwrap();
        {
            let mut stdin_writer = process
                .stdin
                .lock()
                .map_err(|_| "stdin 被占用".to_string())?;
            stdin_writer
                .write_all(startup_command_for_existing.as_bytes())
                .map_err(|error| format!("写入启动命令失败: {error}"))?;
            stdin_writer
                .write_all(b"\n")
                .map_err(|error| format!("写入启动换行失败: {error}"))?;
            stdin_writer
                .flush()
                .map_err(|error| format!("刷新启动命令失败: {error}"))?;
        }

        {
            let mut engine = state
                .engine
                .lock()
                .map_err(|_| "状态锁被占用".to_string())?;
            engine.runtimes.insert(
                service_id.clone(),
                ServiceRuntime {
                    status: ServiceStatus::Running,
                    pid: Some(process.pid),
                    start_time: Some(AppShared::now_millis()),
                    last_error: None,
                },
            );
        }

        AppShared::emit_status(
            &app_handle,
            ServiceStatusPayload {
                service_id,
                status: ServiceStatus::Running,
                pid: Some(process.pid),
                start_time: Some(AppShared::now_millis()),
                last_error: None,
            },
        );
        return Ok(());
    }

    let workdir = AppShared::expand_tilde(&service.workdir);
    let startup_command = AppShared::normalize_startup_command(&service.command);
    let shell_path = AppShared::build_shell_path();

    let pty_system = native_pty_system();
    let pty_pair = pty_system
        .openpty(PtySize {
            rows: 48,
            cols: 160,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|error| format!("创建终端失败: {error}"))?;

    let shell = if cfg!(target_os = "windows") {
        "cmd.exe"
    } else if cfg!(target_os = "macos") {
        "/bin/zsh"
    } else {
        "/bin/sh"
    };
    let mut cmd = CommandBuilder::new(shell);
    if cfg!(target_os = "macos") {
        cmd.arg("-il");
    } else if !cfg!(target_os = "windows") {
        cmd.arg("-i");
    }
    cmd.cwd(workdir.clone());
    cmd.env("PATH", shell_path);
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    cmd.env("CLICOLOR", "1");
    cmd.env("CLICOLOR_FORCE", "1");
    cmd.env("FORCE_COLOR", "1");

    let child = pty_pair
        .slave
        .spawn_command(cmd)
        .map_err(|error| format!("启动 shell 失败: {error}；工作目录: {workdir}"))?;
    let pid = child.process_id().unwrap_or_default();
    let start_time = AppShared::now_millis();

    let writer = pty_pair
        .master
        .take_writer()
        .map_err(|error| format!("获取终端写入器失败: {error}"))?;
    let mut reader = pty_pair
        .master
        .try_clone_reader()
        .map_err(|error| format!("获取终端读取器失败: {error}"))?;
    let child_arc = Arc::new(Mutex::new(child));
    let killer = {
        let child_guard = child_arc.lock().map_err(|_| "进程锁被占用".to_string())?;
        child_guard.clone_killer()
    };
    let stop_requested = Arc::new(AtomicBool::new(false));
    let managed = ManagedProcess {
        pid,
        child: child_arc.clone(),
        killer: Arc::new(Mutex::new(killer)),
        stdin: Arc::new(Mutex::new(writer)),
        stop_requested: stop_requested.clone(),
    };

    {
        let mut engine = state
            .engine
            .lock()
            .map_err(|_| "状态锁被占用".to_string())?;
        engine.processes.insert(service_id.clone(), managed.clone());
        engine.runtimes.insert(
            service_id.clone(),
            ServiceRuntime {
                status: ServiceStatus::Running,
                pid: Some(pid),
                start_time: Some(start_time),
                last_error: None,
            },
        );
    }

    AppShared::emit_status(
        &app_handle,
        ServiceStatusPayload {
            service_id: service_id.clone(),
            status: ServiceStatus::Running,
            pid: Some(pid),
            start_time: Some(start_time),
            last_error: None,
        },
    );

    let app_log_handle = app_handle.clone();
    let stream_service_id = service_id.clone();
    std::thread::spawn(move || {
        let mut buffer = vec![0_u8; 4096];
        loop {
            let Ok(read_size) = reader.read(&mut buffer) else {
                break;
            };
            if read_size == 0 {
                break;
            }
            let chunk = String::from_utf8_lossy(&buffer[..read_size]).to_string();
            if chunk.is_empty() {
                continue;
            }
            AppShared::emit_log(
                &app_log_handle,
                ServiceLogPayload {
                    service_id: stream_service_id.clone(),
                    line: chunk,
                    stream: "stdout".to_string(),
                    ts: AppShared::now_millis(),
                },
            );
        }
    });

    // 在 shell 中执行初始命令，保留会话，后续仍可继续交互输入。
    {
        let mut stdin_writer = managed
            .stdin
            .lock()
            .map_err(|_| "stdin 被占用".to_string())?;
        stdin_writer
            .write_all(startup_command.as_bytes())
            .map_err(|error| format!("写入启动命令失败: {error}"))?;
        stdin_writer
            .write_all(b"\n")
            .map_err(|error| format!("写入启动换行失败: {error}"))?;
        stdin_writer
            .flush()
            .map_err(|error| format!("刷新启动命令失败: {error}"))?;
    }

    let state_for_wait = state.inner().clone();
    let wait_service_id = service_id;
    std::thread::spawn(move || {
        let wait_result = {
            let mut child = managed.child.lock().ok();
            match child.as_mut() {
                Some(process) => process.wait().ok(),
                None => None,
            }
        };
        let stop_signal = managed.stop_requested.load(Ordering::SeqCst);
        let mut runtime = ServiceRuntime {
            status: ServiceStatus::Stopped,
            pid: None,
            start_time: None,
            last_error: None,
        };
        if !stop_signal {
            if let Some(status) = wait_result {
                if !status.success() {
                    runtime.status = ServiceStatus::Error;
                    runtime.last_error = Some(format!("进程退出状态: {:?}", status));
                }
            }
        }
        if let Ok(mut engine) = state_for_wait.engine.lock() {
            engine.processes.remove(&wait_service_id);
            engine
                .runtimes
                .insert(wait_service_id.clone(), runtime.clone());
        }
        AppShared::emit_status(
            &app_handle,
            ServiceStatusPayload {
                service_id: wait_service_id,
                status: runtime.status,
                pid: runtime.pid,
                start_time: runtime.start_time,
                last_error: runtime.last_error,
            },
        );
    });

    Ok(())
}

#[tauri::command]
pub fn stop_service(
    service_id: String,
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<(), String> {
    state.init_if_needed(&app_handle)?;
    let (process, runtime_pid) = {
        let engine = state
            .engine
            .lock()
            .map_err(|_| "状态锁被占用".to_string())?;
        (
            engine.processes.get(&service_id).cloned(),
            engine
                .runtimes
                .get(&service_id)
                .and_then(|runtime| runtime.pid),
        )
    };

    if let Some(process) = process {
        process.stop_requested.store(true, Ordering::SeqCst);
        if let Ok(mut killer) = process.killer.lock() {
            let _ = killer.kill();
        }
        AppShared::kill_process(process.pid);
    } else if let Some(pid) = runtime_pid {
        AppShared::kill_process(pid);
    }

    {
        let mut engine = state
            .engine
            .lock()
            .map_err(|_| "状态锁被占用".to_string())?;
        engine.processes.remove(&service_id);
        engine.runtimes.insert(
            service_id.clone(),
            ServiceRuntime {
                status: ServiceStatus::Stopped,
                pid: None,
                start_time: None,
                last_error: None,
            },
        );
    }

    AppShared::emit_status(
        &app_handle,
        ServiceStatusPayload {
            service_id,
            status: ServiceStatus::Stopped,
            pid: None,
            start_time: None,
            last_error: None,
        },
    );
    Ok(())
}

#[tauri::command]
pub fn restart_service(
    service_id: String,
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<(), String> {
    stop_service(service_id.clone(), state.clone(), app_handle.clone())?;
    start_service(service_id, state, app_handle)
}

#[tauri::command]
pub fn send_service_input(
    service_id: String,
    input: String,
    state: State<Arc<AppShared>>,
    app_handle: AppHandle,
) -> Result<(), String> {
    state.init_if_needed(&app_handle)?;
    let process = {
        let engine = state
            .engine
            .lock()
            .map_err(|_| "状态锁被占用".to_string())?;
        engine.processes.get(&service_id).cloned()
    };

    let Some(process) = process else {
        return Err("服务未运行".to_string());
    };
    let mut stdin = process
        .stdin
        .lock()
        .map_err(|_| "stdin 被占用".to_string())?;
    stdin
        .write_all(input.as_bytes())
        .map_err(|error| format!("写入 stdin 失败: {error}"))?;
    stdin
        .flush()
        .map_err(|error| format!("刷新 stdin 失败: {error}"))?;
    Ok(())
}

pub fn stop_all_services(state: &Arc<AppShared>) -> Result<(), String> {
    let processes = {
        let engine = state
            .engine
            .lock()
            .map_err(|_| "状态锁被占用".to_string())?;
        engine.processes.clone()
    };
    for (_, process) in processes {
        process.stop_requested.store(true, Ordering::SeqCst);
        AppShared::kill_process(process.pid);
    }
    Ok(())
}
