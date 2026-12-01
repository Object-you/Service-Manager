export enum RemoteServerStatusEnum {
  Connected = "connected",
  Error = "error"
}

export enum RemoteServerRefreshIntervalEnum {
  OneSecond = 1,
  FiveSeconds = 5,
  TenSeconds = 10,
  ThirtySeconds = 30
}

export interface RemoteServerPayload {
  name: string;
  address: string;
  port: number;
  username: string;
  password: string;
  refreshInterval: RemoteServerRefreshIntervalEnum;
}

export interface RemoteProcessInfo {
  pid: number;
  cpuPercent: number;
  memoryPercent: number;
  command: string;
}

export interface RemoteServerMetrics {
  cpuPercent: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  memoryPercent: number;
  diskUsedBytes: number;
  diskTotalBytes: number;
  diskPercent: number;
  networkReceiveBytesPerSecond: number;
  networkTransmitBytesPerSecond: number;
  processes: RemoteProcessInfo[];
  collectedAt: number;
}

export interface RemoteServerRecord {
  id: string;
  name: string;
  address: string;
  port: number;
  username: string;
  refreshInterval: RemoteServerRefreshIntervalEnum;
  status: RemoteServerStatusEnum;
  lastError: string | null;
  metrics: RemoteServerMetrics;
}
