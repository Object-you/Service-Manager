# Local Service Manager (由AI开发)(包括README文件)

一款面向开发者的 macOS 桌面工具，用于在一个界面中管理本地命令行服务，并通过 SSH 查看远程 Linux 服务器的运行状态。

基于 **Tauri + React + TypeScript + Rust** 构建，支持真实 PTY 终端、服务状态管理、实时日志、远程资源监控和菜单栏快捷查看。

![Local Service Manager 界面预览](./image.png)

## 功能亮点

### 本地服务管理

- 新增、编辑、删除和拖拽排序本地服务
- 配置工作目录、启动命令和多行命令
- 一键启动、停止或重启服务
- 实时查看运行状态、PID、运行时长和最近日志
- 使用真实 PTY 终端，支持交互式命令和彩色输出
- 支持 `Ctrl+C` 中断前台任务，并保留当前 Shell 会话
- 可切换卡片尺寸和强调色，相关偏好会自动保存

### 远程服务器监控

- 通过 SSH 用户名和密码连接远程 Linux 服务器
- 查看 CPU、内存、磁盘和网络收发速率
- 展示 CPU、内存变化趋势及高 CPU 进程
- 支持 1、5、10、30 秒自动刷新和手动刷新
- SSH 密码保存至 macOS 钥匙串，不写入普通配置文件

### 桌面体验

- 点击 macOS 菜单栏图标，快速查看远程服务器和正在运行的本地服务
- 内置简体中文与 English，可记忆语言选择
- 服务配置和远程服务器配置保存在本地，重启应用后自动恢复
- 应用退出时自动停止由应用管理的本地服务

## 技术栈

| 模块 | 技术 |
| --- | --- |
| 桌面框架 | Tauri 1 |
| 前端 | React 18、TypeScript、Vite |
| 状态管理 | Zustand |
| 终端 | xterm.js、portable-pty |
| 后端 | Rust |
| SSH | ssh2 |

## 快速开始

### 环境要求

- macOS
- Node.js 与 npm
- Rust 工具链（`rustc`、`cargo`）
- Tauri 1 所需的系统依赖

可先检查本地环境：

```bash
node --version
npm --version
rustc --version
cargo --version
```

未安装 Rust 时，可参考 [Rust 官方安装说明](https://www.rust-lang.org/tools/install)。

### 安装依赖

```bash
git clone https://github.com/Object-you/Service-Manager.git
cd Service-Manager
npm install
```

### 开发运行

启动完整桌面应用：

```bash
npm run tauri dev
```

如只需调试前端页面：

```bash
npm run dev
```

前端开发服务默认运行在 `http://localhost:1420`。

### 构建应用

```bash
npm run tauri build
```

构建产物位于 `src-tauri/target/release/bundle/`，具体格式由当前平台和 Tauri 打包配置决定。

## 使用说明

### 添加本地服务

点击首页的“新增服务”，填写：

| 字段 | 说明 | 示例 |
| --- | --- | --- |
| 服务名称 | 用于区分服务 | `Web API` |
| 工作目录 | 命令执行目录，支持 `~/` | `~/projects/web-api` |
| 启动命令 | 支持单行或多行命令 | `npm run dev` |
| 卡片颜色 | 可选的卡片强调色 | Blue |

多行命令示例：

```bash
npm install
npm run dev
```

启动服务后，可从服务卡片查看日志摘要，也可进入详情页使用完整的交互式终端。

### 添加远程服务器

点击“添加远程服务器”，填写服务器名称、地址、SSH 端口、用户名、密码和刷新频率。首次连接成功后，应用会保存服务器配置并开始定时采集指标。

远程监控当前有以下要求：

- 目标机器为 Linux，并可通过 SSH 访问
- 支持密码认证；当前版本未提供 SSH 私钥认证
- 目标机器提供 `/proc/stat`、`/proc/meminfo` 和 `/proc/net/dev`
- 已安装 `awk`、`df`、`ps`、`head` 等常用命令
- 当前监控磁盘为根挂载点 `/`

## 数据与安全

应用数据均保存在本机，不依赖云端服务：

| 数据 | 存储方式 |
| --- | --- |
| 本地服务配置 | Tauri 应用配置目录中的 `services.json` |
| 远程服务器配置 | Tauri 应用配置目录中的 `remote-servers.json` |
| SSH 密码 | macOS 钥匙串 |
| 语言、卡片尺寸、服务排序 | WebView Local Storage |

远程服务器配置文件只保存名称、地址、端口、用户名和刷新频率，不保存明文密码。删除远程服务器时，对应的钥匙串密码也会一并删除。

## 终端与状态说明

服务详情页使用真实 PTY Shell，而不是普通的 `stdin/stdout` 管道，因此能够保留更接近系统终端的交互行为：

- 可直接输入后续命令
- 支持 `Ctrl+C` 中断前台任务
- 中断任务后 Shell 会话仍可继续使用
- 尽可能保留 CLI 工具的 ANSI 彩色输出

Shell 会话与服务状态是两个不同概念：前台任务被中断后，服务状态会变为“已停止”，但详情页中的 Shell 会话仍然存在。

如果某个 CLI 工具没有输出颜色，可尝试为命令添加其专用参数，例如：

```bash
vite --color=always
```

## 项目结构

```text
.
├── public/                  # 静态资源
├── src/
│   ├── components/          # UI 组件、终端、弹窗和监控卡片
│   ├── constants/           # 国际化文案和服务颜色
│   ├── contexts/            # React Context
│   ├── ipc/                 # Tauri IPC 调用封装
│   ├── pages/               # 首页、服务详情页、菜单栏浮窗
│   ├── stores/              # Zustand 状态管理
│   ├── types/               # TypeScript 类型与枚举
│   ├── App.tsx
│   └── main.tsx
├── src-tauri/
│   ├── src/
│   │   ├── main.rs          # Tauri 启动、命令注册和菜单栏逻辑
│   │   ├── service.rs       # 本地服务、PTY 与配置持久化
│   │   └── remote_server.rs # SSH 连接和远程指标采集
│   ├── Cargo.toml
│   └── tauri.conf.json
├── package.json
└── README.md
```

## 常见问题

### 应用中提示 `npm: command not found`

请确认 Node.js 已安装、工作目录正确，并且 `npm` 位于常见可执行路径或当前 `PATH` 中。后端会补充 Homebrew、Volta、nvm 等常用路径，但仍以本机实际环境为准。

### `~/path` 可以作为工作目录吗？

可以。应用会将以 `~/` 开头的路径展开为当前用户的主目录。

### 为什么远程服务器连接成功后没有监控数据？

请确认目标机器为 Linux，并具备 SSH 密码认证、`/proc` 文件系统以及 `awk`、`df`、`ps` 等采集命令。连接和采集的错误信息会显示在服务器卡片中。

### 为什么首页日志没有颜色？

首页仅展示最近日志的纯文本摘要，会移除 ANSI 控制字符；进入服务详情页后可查看保留终端样式的完整输出。

## License

MIT
