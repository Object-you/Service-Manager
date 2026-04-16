import { invoke } from "@tauri-apps/api/tauri";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  ServiceEventEnum,
  type ServiceConfig,
  type ServiceLogEvent,
  type ServiceRuntime,
  type ServiceStatusEvent,
  type UpsertServicePayload
} from "../types/service";

export async function loadServices() {
  return invoke<ServiceConfig[]>("load_services");
}

export async function loadRuntimeSnapshot() {
  return invoke<Record<string, ServiceRuntime>>("load_runtime_snapshot");
}

export async function upsertService(payload: UpsertServicePayload) {
  return invoke<ServiceConfig>("upsert_service", { payload });
}

export async function removeService(serviceId: string) {
  return invoke<void>("remove_service", { service_id: serviceId, serviceId });
}

export async function startService(serviceId: string) {
  return invoke<void>("start_service", { service_id: serviceId, serviceId });
}

export async function stopService(serviceId: string) {
  return invoke<void>("stop_service", { service_id: serviceId, serviceId });
}

export async function restartService(serviceId: string) {
  return invoke<void>("restart_service", { service_id: serviceId, serviceId });
}

export async function sendServiceInput(serviceId: string, input: string) {
  return invoke<void>("send_service_input", { service_id: serviceId, serviceId, input });
}

export function onServiceLog(handler: (payload: ServiceLogEvent) => void) {
  return listen<ServiceLogEvent>(ServiceEventEnum.Log, (event) => handler(event.payload));
}

export function onServiceStatus(handler: (payload: ServiceStatusEvent) => void) {
  return listen<ServiceStatusEvent>(ServiceEventEnum.Status, (event) => handler(event.payload));
}

export function batchUnlisten(unlisteners: UnlistenFn[]) {
  unlisteners.forEach((unlisten) => unlisten());
}
