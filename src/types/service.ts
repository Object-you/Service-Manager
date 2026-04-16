export enum ServiceStatusEnum {
  NotStarted = "not_started",
  Running = "running",
  Error = "error",
  Stopped = "stopped"
}

export enum ServiceColorEnum {
  None = "none",
  Slate = "slate",
  Blue = "blue",
  Emerald = "emerald",
  Violet = "violet",
  Amber = "amber",
  Rose = "rose",
  Cyan = "cyan",
  Orange = "orange"
}

export enum ServiceStreamEnum {
  Stdout = "stdout",
  Stderr = "stderr"
}

export enum ServiceEventEnum {
  Log = "service://log",
  Status = "service://status"
}

export interface ServiceConfig {
  id: string;
  name: string;
  workdir: string;
  command: string;
  color: ServiceColorEnum;
  createdAt: number;
}

export interface ServiceRuntime {
  status: ServiceStatusEnum;
  pid: number | null;
  startTime: number | null;
  lastError: string | null;
}

export interface ServiceLogEvent {
  serviceId: string;
  line: string;
  stream: ServiceStreamEnum;
  ts: number;
}

export interface ServiceStatusEvent {
  serviceId: string;
  status: ServiceStatusEnum;
  pid: number | null;
  startTime: number | null;
  lastError: string | null;
}

export interface ServiceRecord extends ServiceConfig {
  runtime: ServiceRuntime;
  logs: string[];
}

export interface UpsertServicePayload {
  id?: string;
  name: string;
  workdir: string;
  command: string;
  color: ServiceColorEnum;
}
