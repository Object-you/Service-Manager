use serde::{Deserialize, Serialize};
use ssh2::Session;
use std::{
    collections::HashMap,
    fs,
    io::Read,
    net::{TcpStream, ToSocketAddrs},
    path::PathBuf,
    process::Command,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{api::path::app_config_dir, AppHandle};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(8);
const CONFIG_FILE_NAME: &str = "remote-servers.json";
const KEYCHAIN_SERVICE: &str = "com.local.servicemanager.remote";
const METRICS_COMMAND: &str = r#"
LC_ALL=C;
echo "CPU1 $(head -n 1 /proc/stat)";
set -- $(awk -F'[: ]+' 'NR>2 {rx+=$3; tx+=$11} END {print rx,tx}' /proc/net/dev); rx1=$1; tx1=$2;
sleep 1;
echo "CPU2 $(head -n 1 /proc/stat)";
set -- $(awk -F'[: ]+' 'NR>2 {rx+=$3; tx+=$11} END {print rx,tx}' /proc/net/dev); rx2=$1; tx2=$2;
awk '/MemTotal:/ {t=$2} /MemAvailable:/ {a=$2} /MemFree:/ {f=$2} /Buffers:/ {b=$2} /^Cached:/ {c=$2} END {available=a ? a : f+b+c; printf "MEM %.0f %.0f\n", (t-available)*1024,t*1024}' /proc/meminfo;
df -Pk / | awk 'NR==2 {printf "DISK %.0f %.0f\n",$3*1024,$2*1024}';
echo "NET $((rx2-rx1)) $((tx2-tx1))";
echo "PROCESSES";
ps -eo pid=,pcpu=,pmem=,comm= --sort=-pcpu | head -n 8;
"#;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteServerPayload {
    pub name: String,
    pub address: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub refresh_interval: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteProcessInfo {
    pub pid: u32,
    pub cpu_percent: f64,
    pub memory_percent: f64,
    pub command: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteServerMetrics {
    pub cpu_percent: f64,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    pub memory_percent: f64,
    pub disk_used_bytes: u64,
    pub disk_total_bytes: u64,
    pub disk_percent: f64,
    pub network_receive_bytes_per_second: u64,
    pub network_transmit_bytes_per_second: u64,
    pub processes: Vec<RemoteProcessInfo>,
    pub collected_at: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteServerRecord {
    pub id: String,
    pub name: String,
    pub address: String,
    pub port: u16,
    pub username: String,
    pub refresh_interval: u64,
    pub status: String,
    pub last_error: Option<String>,
    pub metrics: RemoteServerMetrics,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RemoteConnection {
    name: String,
    address: String,
    port: u16,
    username: String,
    refresh_interval: u64,
    #[serde(skip)]
    password: String,
    #[serde(skip, default = "default_metrics")]
    metrics: RemoteServerMetrics,
}

#[derive(Default)]
pub struct RemoteServerState {
    connections: Mutex<HashMap<String, RemoteConnection>>,
    loaded: Mutex<bool>,
    config_path: Mutex<Option<PathBuf>>,
}

impl RemoteServerState {
    pub fn new() -> Self {
        Self::default()
    }

    fn init_if_needed(&self, app_handle: &AppHandle) -> Result<(), String> {
        let mut loaded = self
            .loaded
            .lock()
            .map_err(|_| "远程配置状态被占用".to_string())?;
        if *loaded {
            return Ok(());
        }
        let dir = app_config_dir(&app_handle.config())
            .ok_or_else(|| "无法定位应用配置目录".to_string())?
            .join("local-service-manager");
        fs::create_dir_all(&dir).map_err(|error| format!("创建远程配置目录失败: {error}"))?;
        let config_path = dir.join(CONFIG_FILE_NAME);
        let saved: HashMap<String, RemoteConnection> = if config_path.exists() {
            let content = fs::read_to_string(&config_path)
                .map_err(|error| format!("读取远程服务器配置失败: {error}"))?;
            serde_json::from_str(&content)
                .map_err(|error| format!("解析远程服务器配置失败: {error}"))?
        } else {
            HashMap::new()
        };
        let connections = saved
            .into_iter()
            .filter_map(|(id, mut connection)| match load_password(&id) {
                Ok(password) => {
                    connection.password = password;
                    connection.metrics = default_metrics();
                    Some((id, connection))
                }
                Err(_) => None,
            })
            .collect();
        *self
            .connections
            .lock()
            .map_err(|_| "远程连接状态被占用".to_string())? = connections;
        *self
            .config_path
            .lock()
            .map_err(|_| "远程配置路径被占用".to_string())? = Some(config_path);
        *loaded = true;
        Ok(())
    }

    fn persist(&self) -> Result<(), String> {
        let connections = self
            .connections
            .lock()
            .map_err(|_| "远程连接状态被占用".to_string())?;
        let path = self
            .config_path
            .lock()
            .map_err(|_| "远程配置路径被占用".to_string())?
            .clone()
            .ok_or_else(|| "远程配置路径不存在".to_string())?;
        let content = serde_json::to_string_pretty(&*connections)
            .map_err(|error| format!("序列化远程服务器配置失败: {error}"))?;
        fs::write(path, content).map_err(|error| format!("保存远程服务器配置失败: {error}"))
    }
}

fn default_metrics() -> RemoteServerMetrics {
    RemoteServerMetrics {
        cpu_percent: 0.0,
        memory_used_bytes: 0,
        memory_total_bytes: 0,
        memory_percent: 0.0,
        disk_used_bytes: 0,
        disk_total_bytes: 0,
        disk_percent: 0.0,
        network_receive_bytes_per_second: 0,
        network_transmit_bytes_per_second: 0,
        processes: Vec::new(),
        collected_at: 0,
    }
}

#[cfg(target_os = "macos")]
fn save_password(id: &str, password: &str) -> Result<(), String> {
    let status = Command::new("/usr/bin/security")
        .args([
            "add-generic-password",
            "-U",
            "-a",
            id,
            "-s",
            KEYCHAIN_SERVICE,
            "-w",
            password,
        ])
        .status()
        .map_err(|error| format!("调用 macOS 钥匙串失败: {error}"))?;
    status
        .success()
        .then_some(())
        .ok_or_else(|| "保存密码到 macOS 钥匙串失败".to_string())
}

#[cfg(target_os = "macos")]
fn load_password(id: &str) -> Result<String, String> {
    let output = Command::new("/usr/bin/security")
        .args([
            "find-generic-password",
            "-w",
            "-a",
            id,
            "-s",
            KEYCHAIN_SERVICE,
        ])
        .output()
        .map_err(|error| format!("读取 macOS 钥匙串失败: {error}"))?;
    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).trim().to_string())
        .ok_or_else(|| "macOS 钥匙串中没有该服务器密码".to_string())
}

#[cfg(target_os = "macos")]
fn delete_password(id: &str) {
    let _ = Command::new("/usr/bin/security")
        .args(["delete-generic-password", "-a", id, "-s", KEYCHAIN_SERVICE])
        .status();
}

#[cfg(not(target_os = "macos"))]
fn save_password(_id: &str, _password: &str) -> Result<(), String> {
    Err("当前系统暂不支持安全保存远程服务器密码".to_string())
}
#[cfg(not(target_os = "macos"))]
fn load_password(_id: &str) -> Result<String, String> {
    Err("当前系统暂不支持读取远程服务器密码".to_string())
}
#[cfg(not(target_os = "macos"))]
fn delete_password(_id: &str) {}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

fn execute_metrics(connection: &RemoteConnection) -> Result<RemoteServerMetrics, String> {
    let target = format!("{}:{}", connection.address, connection.port);
    let socket_address = target
        .to_socket_addrs()
        .map_err(|error| format!("服务器地址无效: {error}"))?
        .next()
        .ok_or_else(|| "无法解析服务器地址".to_string())?;
    let tcp = TcpStream::connect_timeout(&socket_address, CONNECT_TIMEOUT)
        .map_err(|error| format!("连接服务器失败: {error}"))?;
    tcp.set_read_timeout(Some(CONNECT_TIMEOUT)).ok();
    tcp.set_write_timeout(Some(CONNECT_TIMEOUT)).ok();

    let mut session = Session::new().map_err(|error| format!("创建 SSH 会话失败: {error}"))?;
    session.set_tcp_stream(tcp);
    session
        .handshake()
        .map_err(|error| format!("SSH 握手失败: {error}"))?;
    session
        .userauth_password(&connection.username, &connection.password)
        .map_err(|error| format!("用户名或密码验证失败: {error}"))?;
    if !session.authenticated() {
        return Err("用户名或密码验证失败".to_string());
    }

    let mut channel = session
        .channel_session()
        .map_err(|error| format!("创建 SSH 通道失败: {error}"))?;
    channel
        .exec(METRICS_COMMAND)
        .map_err(|error| format!("执行采集命令失败: {error}"))?;
    let mut output = String::new();
    channel
        .read_to_string(&mut output)
        .map_err(|error| format!("读取监控数据失败: {error}"))?;
    channel.wait_close().ok();
    if channel.exit_status().unwrap_or(1) != 0 {
        return Err(
            "远程系统不支持监控采集，请确认服务器为 Linux 且已安装 ps、awk、df".to_string(),
        );
    }
    parse_metrics(&output)
}

fn parse_metrics(output: &str) -> Result<RemoteServerMetrics, String> {
    let mut cpu_samples = (None, None);
    let mut memory = (0, 0);
    let mut disk = (0, 0);
    let mut network = (0, 0);
    let mut processes = Vec::new();
    let mut reading_processes = false;

    for line in output.lines().filter(|line| !line.trim().is_empty()) {
        let values: Vec<&str> = line.split_whitespace().collect();
        match values.first().copied() {
            Some("CPU1") => cpu_samples.0 = parse_cpu_sample(&values),
            Some("CPU2") => cpu_samples.1 = parse_cpu_sample(&values),
            Some("MEM") => memory = parse_pair(&values),
            Some("DISK") => disk = parse_pair(&values),
            Some("NET") => network = parse_pair(&values),
            Some("PROCESSES") => reading_processes = true,
            _ if reading_processes && values.len() >= 4 => processes.push(RemoteProcessInfo {
                pid: values[0].parse().unwrap_or_default(),
                cpu_percent: values[1].parse().unwrap_or_default(),
                memory_percent: values[2].parse().unwrap_or_default(),
                command: values[3..].join(" "),
            }),
            _ => {}
        }
    }
    let cpu = calculate_cpu_percent(cpu_samples.0, cpu_samples.1);
    let mut missing = Vec::new();
    if cpu.is_none() {
        missing.push("CPU(/proc/stat)");
    }
    if memory.1 == 0 {
        missing.push("内存(/proc/meminfo)");
    }
    if disk.1 == 0 {
        missing.push("硬盘(df -Pk)");
    }
    if !missing.is_empty() {
        return Err(format!("监控数据解析失败：{}", missing.join("、")));
    }
    Ok(RemoteServerMetrics {
        cpu_percent: cpu.unwrap_or_default(),
        memory_used_bytes: memory.0,
        memory_total_bytes: memory.1,
        memory_percent: memory.0 as f64 * 100.0 / memory.1 as f64,
        disk_used_bytes: disk.0,
        disk_total_bytes: disk.1,
        disk_percent: disk.0 as f64 * 100.0 / disk.1 as f64,
        network_receive_bytes_per_second: network.0,
        network_transmit_bytes_per_second: network.1,
        processes,
        collected_at: now_millis(),
    })
}

//============ CPU 采样
// /proc/stat 的 idle 与 iowait 均属于空闲时间，两次采样的差值用于计算 CPU 使用率。
fn parse_cpu_sample(values: &[&str]) -> Option<(u64, u64)> {
    let numbers: Vec<u64> = values
        .iter()
        .skip(2)
        .take(8)
        .filter_map(|value| value.parse().ok())
        .collect();
    if numbers.len() < 5 {
        return None;
    }
    Some((numbers.iter().sum(), numbers[3] + numbers[4]))
}

fn calculate_cpu_percent(first: Option<(u64, u64)>, second: Option<(u64, u64)>) -> Option<f64> {
    let (first_total, first_idle) = first?;
    let (second_total, second_idle) = second?;
    let total_delta = second_total.checked_sub(first_total)?;
    let idle_delta = second_idle.checked_sub(first_idle)?;
    let busy_delta = total_delta.checked_sub(idle_delta)?;
    (total_delta > 0).then(|| busy_delta as f64 * 100.0 / total_delta as f64)
}

fn parse_pair(values: &[&str]) -> (u64, u64) {
    (
        values
            .get(1)
            .and_then(|value| value.parse().ok())
            .unwrap_or_default(),
        values
            .get(2)
            .and_then(|value| value.parse().ok())
            .unwrap_or_default(),
    )
}

async fn collect_metrics(connection: RemoteConnection) -> Result<RemoteServerMetrics, String> {
    tauri::async_runtime::spawn_blocking(move || execute_metrics(&connection))
        .await
        .map_err(|error| format!("监控采集任务执行失败: {error}"))?
}

#[tauri::command]
pub async fn connect_remote_server(
    payload: RemoteServerPayload,
    state: tauri::State<'_, Arc<RemoteServerState>>,
    app_handle: AppHandle,
) -> Result<RemoteServerRecord, String> {
    state.init_if_needed(&app_handle)?;
    if payload.name.trim().is_empty()
        || payload.address.trim().is_empty()
        || payload.username.trim().is_empty()
        || payload.password.is_empty()
    {
        return Err("服务器名称、地址、用户和密码不能为空".to_string());
    }
    let id = format!("remote-{}", now_millis());
    let connection = RemoteConnection {
        name: payload.name.trim().to_string(),
        address: payload.address.trim().to_string(),
        port: payload.port,
        username: payload.username.trim().to_string(),
        password: payload.password,
        refresh_interval: payload.refresh_interval,
        metrics: default_metrics(),
    };
    let metrics = collect_metrics(connection.clone()).await?;
    let mut connection = connection;
    connection.metrics = metrics.clone();
    save_password(&id, &connection.password)?;
    state
        .connections
        .lock()
        .map_err(|_| "远程连接状态被占用".to_string())?
        .insert(id.clone(), connection.clone());
    state.persist()?;
    Ok(RemoteServerRecord {
        id,
        name: connection.name.clone(),
        address: connection.address.clone(),
        port: connection.port,
        username: connection.username.clone(),
        refresh_interval: connection.refresh_interval,
        status: "connected".to_string(),
        last_error: None,
        metrics,
    })
}

#[tauri::command]
pub async fn load_remote_server_metrics(
    server_id: String,
    state: tauri::State<'_, Arc<RemoteServerState>>,
    app_handle: AppHandle,
) -> Result<RemoteServerMetrics, String> {
    state.init_if_needed(&app_handle)?;
    let connection = state
        .connections
        .lock()
        .map_err(|_| "远程连接状态被占用".to_string())?
        .get(&server_id)
        .cloned()
        .ok_or_else(|| "远程服务器连接不存在".to_string())?;
    let metrics = collect_metrics(connection).await?;
    if let Ok(mut connections) = state.connections.lock() {
        if let Some(connection) = connections.get_mut(&server_id) {
            connection.metrics = metrics.clone();
        }
    }
    Ok(metrics)
}

#[tauri::command]
pub fn list_remote_servers(
    state: tauri::State<Arc<RemoteServerState>>,
    app_handle: AppHandle,
) -> Result<Vec<RemoteServerRecord>, String> {
    state.init_if_needed(&app_handle)?;
    let connections = state
        .connections
        .lock()
        .map_err(|_| "远程连接状态被占用".to_string())?;
    Ok(connections
        .iter()
        .map(|(id, connection)| RemoteServerRecord {
            id: id.clone(),
            name: connection.name.clone(),
            address: connection.address.clone(),
            port: connection.port,
            username: connection.username.clone(),
            refresh_interval: connection.refresh_interval,
            status: "connected".to_string(),
            last_error: None,
            metrics: connection.metrics.clone(),
        })
        .collect())
}

#[tauri::command]
pub fn disconnect_remote_server(
    server_id: String,
    state: tauri::State<Arc<RemoteServerState>>,
    app_handle: AppHandle,
) -> Result<(), String> {
    state.init_if_needed(&app_handle)?;
    state
        .connections
        .lock()
        .map_err(|_| "远程连接状态被占用".to_string())?
        .remove(&server_id);
    state.persist()?;
    delete_password(&server_id);
    Ok(())
}
