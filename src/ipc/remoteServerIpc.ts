import { invoke } from "@tauri-apps/api/tauri";
import type { RemoteServerMetrics, RemoteServerPayload, RemoteServerRecord } from "../types/remoteServer";

export function connectRemoteServer(payload: RemoteServerPayload) {
  return invoke<RemoteServerRecord>("connect_remote_server", { payload });
}

export function listRemoteServers() {
  return invoke<RemoteServerRecord[]>("list_remote_servers");
}

export function loadRemoteServerMetrics(serverId: string) {
  return invoke<RemoteServerMetrics>("load_remote_server_metrics", { server_id: serverId, serverId });
}

export function disconnectRemoteServer(serverId: string) {
  return invoke<void>("disconnect_remote_server", { server_id: serverId, serverId });
}
