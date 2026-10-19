import { create } from "zustand";
import {
  batchUnlisten,
  loadRuntimeSnapshot,
  loadServices,
  onServiceLog,
  onServiceStatus,
  removeService,
  restartService,
  sendServiceInput,
  startService,
  stopService,
  upsertService
} from "../ipc/serviceIpc";
import {
  ServiceStatusEnum,
  type ServiceRecord,
  type ServiceRuntime,
  type UpsertServicePayload
} from "../types/service";

const LOG_BUFFER_LIMIT = 200;
const LOG_PREVIEW_LIMIT = 10;
const ANSI_REGEX = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const SERVICE_ORDER_STORAGE_KEY = "local-service-manager:service-order";

function readServiceOrder(): string[] {
  if (typeof window === "undefined") {
    return [];
  }
  const value = window.localStorage.getItem(SERVICE_ORDER_STORAGE_KEY);
  if (!value) {
    return [];
  }
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function saveServiceOrder(services: ServiceRecord[]) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(SERVICE_ORDER_STORAGE_KEY, JSON.stringify(services.map((service) => service.id)));
}

function sortServicesByStoredOrder(services: ServiceRecord[]) {
  const order = readServiceOrder();
  if (!order.length) {
    return services;
  }
  const rankMap = new Map(order.map((serviceId, index) => [serviceId, index]));
  return [...services].sort((a, b) => {
    const rankA = rankMap.get(a.id);
    const rankB = rankMap.get(b.id);
    if (rankA === undefined && rankB === undefined) {
      return b.createdAt - a.createdAt;
    }
    if (rankA === undefined) {
      return 1;
    }
    if (rankB === undefined) {
      return -1;
    }
    return rankA - rankB;
  });
}

function moveService(services: ServiceRecord[], fromServiceId: string, toServiceId: string) {
  if (fromServiceId === toServiceId) {
    return services;
  }
  const fromIndex = services.findIndex((service) => service.id === fromServiceId);
  const toIndex = services.findIndex((service) => service.id === toServiceId);
  if (fromIndex < 0 || toIndex < 0) {
    return services;
  }
  const next = [...services];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function createDefaultRuntime(): ServiceRuntime {
  return {
    status: ServiceStatusEnum.NotStarted,
    pid: null,
    startTime: null,
    lastError: null
  };
}

function patchRuntime(
  services: ServiceRecord[],
  serviceId: string,
  patch: Partial<ServiceRuntime>
) {
  return services.map((service) =>
    service.id === serviceId ? { ...service, runtime: { ...service.runtime, ...patch } } : service
  );
}

interface ServiceStore {
  initialized: boolean;
  loading: boolean;
  selectedServiceId: string | null;
  services: ServiceRecord[];
  bootstrap: () => Promise<void>;
  selectService: (serviceId: string | null) => void;
  saveService: (payload: UpsertServicePayload) => Promise<void>;
  deleteService: (serviceId: string) => Promise<void>;
  startServiceById: (serviceId: string) => Promise<void>;
  stopServiceById: (serviceId: string) => Promise<void>;
  restartServiceById: (serviceId: string) => Promise<void>;
  sendInputById: (serviceId: string, input: string) => Promise<void>;
  interruptServiceById: (serviceId: string) => void;
  reorderServiceById: (fromServiceId: string, toServiceId: string) => void;
}

let listenersReady = false;
let unlisteners: (() => void)[] = [];

export const useServiceStore = create<ServiceStore>((set, get) => ({
  initialized: false,
  loading: false,
  selectedServiceId: null,
  services: [],
  bootstrap: async () => {
    if (get().loading) {
      return;
    }

    set({ loading: true });
    try {
      const [configs, runtimeMap] = await Promise.all([loadServices(), loadRuntimeSnapshot()]);
      const services = sortServicesByStoredOrder(configs.map((config) => ({
        ...config,
        runtime: runtimeMap[config.id] ?? createDefaultRuntime(),
        logs: []
      })));
      saveServiceOrder(services);
      set({ services, initialized: true });

      if (!listenersReady) {
        const [logUnlisten, statusUnlisten] = await Promise.all([
          onServiceLog((payload) => {
            set((state) => ({
              services: state.services.map((service) => {
                if (service.id !== payload.serviceId) {
                  return service;
                }
                const logs = [...service.logs, payload.line].slice(-LOG_BUFFER_LIMIT);
                return { ...service, logs };
              })
            }));
          }),
          onServiceStatus((payload) => {
            set((state) => ({
              services: state.services.map((service) =>
                service.id === payload.serviceId ? { ...service, runtime: payload } : service
              )
            }));
          })
        ]);
        listenersReady = true;
        if (unlisteners.length) {
          batchUnlisten(unlisteners);
        }
        unlisteners = [logUnlisten, statusUnlisten];
      }
    } finally {
      set({ loading: false });
    }
  },
  selectService: (serviceId) => set({ selectedServiceId: serviceId }),
  saveService: async (payload) => {
    const saved = await upsertService(payload);
    set((state) => {
      const target = state.services.find((service) => service.id === saved.id);
      if (!target) {
        const nextServices = [...state.services, { ...saved, runtime: createDefaultRuntime(), logs: [] }];
        saveServiceOrder(nextServices);
        return {
          services: nextServices
        };
      }
      const nextServices = state.services.map((service) =>
        service.id === saved.id ? { ...service, ...saved } : service
      );
      saveServiceOrder(nextServices);
      return {
        services: nextServices
      };
    });
  },
  deleteService: async (serviceId) => {
    await removeService(serviceId);
    set((state) => ({
      services: (() => {
        const nextServices = state.services.filter((service) => service.id !== serviceId);
        saveServiceOrder(nextServices);
        return nextServices;
      })(),
      selectedServiceId: state.selectedServiceId === serviceId ? null : state.selectedServiceId
    }));
  },
  startServiceById: async (serviceId) => {
    try {
      await startService(serviceId);
      set((state) => ({
        services: patchRuntime(state.services, serviceId, {
          status: ServiceStatusEnum.Running,
          startTime: Date.now(),
          lastError: null
        })
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "启动失败";
      set((state) => ({
        services: patchRuntime(state.services, serviceId, {
          status: ServiceStatusEnum.Error,
          lastError: message
        })
      }));
      throw error;
    }
  },
  stopServiceById: async (serviceId) => {
    try {
      await stopService(serviceId);
      set((state) => ({
        services: patchRuntime(state.services, serviceId, {
          status: ServiceStatusEnum.Stopped,
          pid: null,
          startTime: null,
          lastError: null
        })
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "停止失败";
      set((state) => ({
        services: patchRuntime(state.services, serviceId, {
          status: ServiceStatusEnum.Error,
          lastError: message
        })
      }));
      throw error;
    }
  },
  restartServiceById: async (serviceId) => {
    await restartService(serviceId);
    set((state) => ({
      services: patchRuntime(state.services, serviceId, {
        status: ServiceStatusEnum.Running,
        startTime: Date.now(),
        lastError: null
      })
    }));
  },
  sendInputById: async (serviceId, input) => {
    await sendServiceInput(serviceId, input);
  },
  interruptServiceById: (serviceId) => {
    set((state) => ({
      services: patchRuntime(state.services, serviceId, {
        status: ServiceStatusEnum.Stopped,
        startTime: null,
        lastError: null
      })
    }));
  },
  reorderServiceById: (fromServiceId, toServiceId) => {
    set((state) => {
      const nextServices = moveService(state.services, fromServiceId, toServiceId);
      saveServiceOrder(nextServices);
      return { services: nextServices };
    });
  }
}));

export function getPreviewLogs(logs: string[]) {
  const normalized = logs
    .flatMap((chunk) => chunk.split(/\r?\n/))
    .map((line) => line.replace(ANSI_REGEX, ""))
    .filter((line) => line.trim().length > 0);
  return normalized.slice(-LOG_PREVIEW_LIMIT);
}
