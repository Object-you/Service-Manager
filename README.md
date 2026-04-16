# Local Service Manager / 本地服务管理器

一个基于 `Tauri + React + xterm.js` 的 macOS 本地服务管理器。  
A macOS local service manager built with `Tauri + React + xterm.js`.

它用于管理本地命令行服务，支持启动、停止、重启、日志预览、终端交互、多语言切换和本地 JSON 持久化。  
It helps you manage local CLI services with start/stop/restart actions, log preview, interactive terminal support, language switching, and local JSON persistence.

## Preview / 界面预览

![Local Service Manager Preview](./image.png)

## Features / 功能特性

### Core Features / 核心能力

- 服务新增、编辑、删除
- Support creating, editing, and deleting services

- 支持配置工作目录、启动命令、多行命令
- Supports working directory, startup command, and multi-line commands

- 首页卡片支持启动、停止、重启、删除快捷操作
- Home cards support quick start, stop, restart, and delete actions

- 服务详情页支持真实 PTY 终端交互
- Service detail page provides real PTY terminal interaction

- 支持 `Ctrl+C` 中断前台任务，并继续在同一终端会话中输入下一条命令
- Supports `Ctrl+C` to interrupt the foreground task while keeping the shell session alive

- 日志实时输出，首页卡片展示最近 10 行预览
- Real-time logs with the latest 10 lines shown on service cards

- 本地 JSON 持久化，应用重启后配置不丢失
- Local JSON persistence, service configs survive app restarts

- 支持中英文切换，并记住当前语言
- Supports Chinese/English switching and remembers the selected language

- 支持卡片尺寸切换，并记住当前尺寸
- Supports card size switching and remembers the selected size

- 支持服务卡片颜色配置，默认无颜色，可选 8 种颜色
- Supports service card accent color selection, default is no color with 8 optional presets

## Tech Stack / 技术栈

- Frontend: `React 18`, `TypeScript`, `Vite`
- Desktop shell: `Tauri 1`
- Terminal: `xterm.js`
- State management: `zustand`
- Backend process layer: `Rust`
- PTY session: `portable-pty`

## Screens / 页面说明

### Home Page / 首页

- 网格化展示本地服务
- Grid layout for all configured local services

- 显示服务名称、状态、日志预览
- Shows service name, status, and log preview

- 支持卡片尺寸切换：小 / 中 / 大 / 极大
- Supports card sizing: Small / Medium / Large / XL

- 支持卡片颜色底边
- Supports card accent bottom border

### Service Detail Page / 服务详情页

- 显示服务状态、PID、运行时长、启动命令
- Shows service status, PID, runtime, and startup command

- 提供真实 shell 会话的 PTY 终端
- Provides a PTY terminal backed by a real shell session

- 支持直接在终端内输入命令
- Allows direct command input in the terminal

- `Ctrl+C` 只中断前台任务，不销毁整个终端会话
- `Ctrl+C` interrupts only the foreground task instead of destroying the whole shell session

## Project Structure / 项目结构

```text
.
├── src
│   ├── components
│   ├── constants
│   ├── contexts
│   ├── ipc
│   ├── pages
│   ├── stores
│   ├── types
│   ├── App.tsx
│   └── main.tsx
├── src-tauri
│   ├── src
│   │   ├── main.rs
│   │   └── service.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
├── package.json
└── README.md
```

## Requirements / 环境要求

### Runtime / 运行环境

- macOS
- Rust toolchain (`rustc`, `cargo`)
- Node.js
- npm

### Recommended / 推荐

- Apple Silicon macOS environment
- Homebrew installed Node.js and Rust

## Install / 安装

```bash
npm install
```

如果你本地没有 Rust，请先安装：

```bash
rustc --version
cargo --version
```

If Rust is not installed, install it before building the desktop app.

## Development / 开发

启动前端开发环境：

```bash
npm run dev
```

启动 Tauri 桌面开发模式：

```bash
npm run tauri dev
```

## Build / 打包

项目已经把构建所需的 Cargo 环境变量写进了 `package.json`，直接执行：

```bash
npm run tauri build
```

生成成功后会输出 `.app` 和 `.dmg`。

## Output / 产物

打包完成后，Tauri 会输出类似如下路径：

- `.app`
- `.dmg`

项目中也可能会额外把 `.dmg` 拷贝到 `artifacts/` 目录，便于直接取用。

## Configuration / 服务配置说明

每个服务包含以下字段：

- `name`: 服务名称
- `workdir`: 工作目录，支持 `~/xxx`
- `command`: 启动命令，支持多行
- `color`: 卡片颜色，可选或无颜色

多行命令示例：

```bash
npm install
npm run dev
```

## Terminal Behavior / 终端行为

### Why PTY / 为什么使用 PTY

普通 `stdin/stdout` 管道只能“像终端”，但不是真正 shell 会话。  
为了支持：

- `Ctrl+C`
- shell prompt 继续存在
- 中断前台任务后继续输入下一条命令
- 保留更真实的终端行为

项目最终使用了 `portable-pty` 来启动真实 shell 会话。

### Color Output / 彩色日志

后端会为子进程注入常见颜色环境变量：

- `TERM=xterm-256color`
- `COLORTERM=truecolor`
- `CLICOLOR=1`
- `CLICOLOR_FORCE=1`
- `FORCE_COLOR=1`

这会尽量保留 CLI 工具的彩色输出。  
某些工具如果仍不输出颜色，可能需要额外添加命令参数，例如：

```bash
vite --color=always
```

## Status Model / 状态模型

### Card Status / 卡片状态

- 未启动 / Not Started
- 运行中 / Running
- 异常 / Error
- 已停止 / Stopped

### Important Note / 重要说明

详情页中的 shell 会话和“服务运行状态”不是完全同一个概念：

- shell 会话可以持续存在
- 前台任务可能被 `Ctrl+C` 中断
- 中断后状态会更新为 `已停止`
- 之后你仍然可以在详情页继续输入命令

## Language Switch / 中英文切换

应用内置中文 / English 两种语言。

- 首页右上角可切换语言
- 详情页头部也可切换语言
- 当前语言会写入本地存储，重启后自动恢复

## Persisted Settings / 本地记忆项

应用会记住以下设置：

- 当前语言
- 首页卡片尺寸
- 服务配置列表

## Common Issues / 常见问题

### 1. `npm: command not found`

项目已在 Rust 启动层对 `PATH` 做了兜底，并优先解析常见 Node 可执行文件路径。  
如果你仍然遇到问题，请确认：

- 机器上已经安装 Node.js
- `npm` 实际可执行路径存在
- 工作目录配置正确

### 2. `~/path` 无法使用

当前版本已支持 `~/xxx` 自动展开到用户主目录。

### 3. `Ctrl+C` 之后还能继续输入命令吗？

可以。  
当前实现基于 PTY，`Ctrl+C` 中断的是前台任务，不会直接销毁整个 shell 会话。

### 4. 首页日志预览为什么不保留颜色？

首页预览会去掉 ANSI 控制字符，避免显示乱码。  
详情页终端会尽量保留真实终端输出效果。

## Notes for Developers / 二次开发说明

### Frontend / 前端

- 状态管理使用 `zustand`
- 文案切换使用内置轻量 i18n 上下文
- 页面与组件拆分较轻，适合继续按业务扩展

### Backend / 后端

- Rust 负责 PTY、进程生命周期、配置持久化
- 当前主逻辑集中在 `src-tauri/src/service.rs`
- 若后续功能继续增加，建议拆分为：
  - config
  - pty session
  - process lifecycle
  - tauri commands

## License / 许可证

MIT
