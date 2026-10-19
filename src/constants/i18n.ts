import { LanguageEnum } from "../types/i18n";

export interface TranslationSchema {
  appTitle: string;
  refresh: string;
  addService: string;
  back: string;
  backHome: string;
  serviceMissing: string;
  serviceName: string;
  workdir: string;
  startupCommand: string;
  serviceColor: string;
  cancel: string;
  save: string;
  editService: string;
  createService: string;
  noLogs: string;
  edit: string;
  start: string;
  stop: string;
  restart: string;
  delete: string;
  actionFailed: string;
  statusNotStarted: string;
  statusRunning: string;
  statusError: string;
  statusStopped: string;
  cardSize: string;
  sizeSmall: string;
  sizeMedium: string;
  sizeLarge: string;
  sizeExtraLarge: string;
  sizeSmallDesc: string;
  sizeMediumDesc: string;
  sizeLargeDesc: string;
  sizeExtraLargeDesc: string;
  pid: string;
  runtime: string;
  command: string;
  noColor: string;
  operationFailed: string;
  checkConfig: string;
  confirmCreateService: string;
  confirmDeleteService: string;
}

export const I18N_STORAGE_KEY = "local-service-manager:language";

export const TRANSLATIONS: Record<LanguageEnum, TranslationSchema> = {
  [LanguageEnum.ZhCn]: {
    appTitle: "本地服务管理器",
    refresh: "刷新",
    addService: "新增服务",
    back: "返回",
    backHome: "返回首页",
    serviceMissing: "服务不存在或已被删除。",
    serviceName: "服务名称",
    workdir: "工作目录",
    startupCommand: "启动命令",
    serviceColor: "卡片颜色",
    cancel: "取消",
    save: "保存",
    editService: "编辑服务",
    createService: "新增服务",
    noLogs: "暂无日志输出",
    edit: "编辑",
    start: "启动",
    stop: "停止",
    restart: "重启",
    delete: "删除",
    actionFailed: "操作失败，请检查服务配置",
    statusNotStarted: "未启动",
    statusRunning: "运行中",
    statusError: "异常",
    statusStopped: "已停止",
    cardSize: "卡片尺寸",
    sizeSmall: "小",
    sizeMedium: "中",
    sizeLarge: "大",
    sizeExtraLarge: "极大",
    sizeSmallDesc: "一行6个",
    sizeMediumDesc: "一行4个",
    sizeLargeDesc: "一行2个",
    sizeExtraLargeDesc: "一行1个",
    pid: "PID",
    runtime: "运行时长",
    command: "命令",
    noColor: "无颜色",
    operationFailed: "操作失败，请检查服务状态",
    checkConfig: "请检查服务配置",
    confirmCreateService: "确认新增这个服务吗？",
    confirmDeleteService: "确认删除该服务吗？此操作不可恢复。"
  },
  [LanguageEnum.EnUs]: {
    appTitle: "Local Service Manager",
    refresh: "Refresh",
    addService: "Add Service",
    back: "Back",
    backHome: "Back Home",
    serviceMissing: "Service not found or has been removed.",
    serviceName: "Service Name",
    workdir: "Working Directory",
    startupCommand: "Startup Command",
    serviceColor: "Card Color",
    cancel: "Cancel",
    save: "Save",
    editService: "Edit Service",
    createService: "New Service",
    noLogs: "No log output",
    edit: "Edit",
    start: "Start",
    stop: "Stop",
    restart: "Restart",
    delete: "Delete",
    actionFailed: "Action failed. Please check the service configuration.",
    statusNotStarted: "Not Started",
    statusRunning: "Running",
    statusError: "Error",
    statusStopped: "Stopped",
    cardSize: "Card Size",
    sizeSmall: "Small",
    sizeMedium: "Medium",
    sizeLarge: "Large",
    sizeExtraLarge: "XL",
    sizeSmallDesc: "6 per row",
    sizeMediumDesc: "4 per row",
    sizeLargeDesc: "2 per row",
    sizeExtraLargeDesc: "1 per row",
    pid: "PID",
    runtime: "Runtime",
    command: "Command",
    noColor: "No Color",
    operationFailed: "Action failed. Please check the service status.",
    checkConfig: "Please check the service configuration",
    confirmCreateService: "Confirm creating this service?",
    confirmDeleteService: "Confirm deleting this service? This action cannot be undone."
  }
};
