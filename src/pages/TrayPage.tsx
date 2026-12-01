import { useEffect, useRef, useState } from "react";
import { Cpu, HardDrive, MemoryStick, Play, Server } from "lucide-react";
import MetricChart from "../components/MetricChart";
import { useI18n } from "../contexts/I18nContext";
import { listRemoteServers, loadRemoteServerMetrics } from "../ipc/remoteServerIpc";
import { loadRuntimeSnapshot, loadServices } from "../ipc/serviceIpc";
import { ServiceStatusEnum } from "../types/service";
import type { RemoteServerRecord } from "../types/remoteServer";

const HISTORY_LIMIT = 24;

interface RunningLocalService {
  id: string;
  name: string;
  pid: number | null;
  startTime: number | null;
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index > 2 ? 1 : 0)} ${units[index]}`;
}

function formatDuration(startTime: number | null) {
  if (!startTime) return "-";
  const seconds = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
  const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const remainingSeconds = String(seconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${remainingSeconds}`;
}

function TrayPage() {
  const { t } = useI18n();
  const [servers, setServers] = useState<RemoteServerRecord[]>([]);
  const [runningServices, setRunningServices] = useState<RunningLocalService[]>([]);
  const cpuHistoryRef = useRef<Record<string, number[]>>({});
  const memoryHistoryRef = useRef<Record<string, number[]>>({});
  const loadingRef = useRef(false);

  async function refresh() {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const [remoteServers, localServices, runtimeMap] = await Promise.all([
        listRemoteServers(),
        loadServices(),
        loadRuntimeSnapshot()
      ]);
      const nextServers = await Promise.all(remoteServers.map(async (server) => {
        try {
          const metrics = await loadRemoteServerMetrics(server.id);
          cpuHistoryRef.current[server.id] = [...(cpuHistoryRef.current[server.id] ?? []), metrics.cpuPercent].slice(-HISTORY_LIMIT);
          memoryHistoryRef.current[server.id] = [...(memoryHistoryRef.current[server.id] ?? []), metrics.memoryPercent].slice(-HISTORY_LIMIT);
          return { ...server, metrics, lastError: null };
        } catch (error) {
          return { ...server, lastError: typeof error === "string" ? error : t.connectionFailed };
        }
      }));
      setServers(nextServers);
      setRunningServices(localServices.flatMap((service) => {
        const runtime = runtimeMap[service.id];
        return runtime?.status === ServiceStatusEnum.Running
          ? [{ id: service.id, name: service.name, pid: runtime.pid, startTime: runtime.startTime }]
          : [];
      }));
    } finally {
      loadingRef.current = false;
    }
  }

  useEffect(() => {
    document.documentElement.classList.add("tray-window");
    document.body.classList.add("tray-window");
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      window.clearInterval(timer);
      document.documentElement.classList.remove("tray-window");
      document.body.classList.remove("tray-window");
    };
  }, []);

  return (
    <main className="tray-page">
      <header className="tray-title"><Server size={18} /> {t.remoteServers}</header>
      <div className="tray-server-list">
        {servers.length ? servers.map((server) => (
          <section className="tray-server" key={server.id}>
            <div className="tray-server-title"><strong>{server.name}</strong><span>{server.address}</span></div>
            {server.lastError && <div className="tray-error">{server.lastError}</div>}
            <div className="tray-metrics">
              <span><Cpu size={13} /> CPU <strong>{server.metrics.cpuPercent.toFixed(1)}%</strong></span>
              <span><MemoryStick size={13} /> {t.memory} <strong>{server.metrics.memoryPercent.toFixed(1)}%</strong></span>
              <span><HardDrive size={13} /> {t.disk} <strong>{server.metrics.diskPercent.toFixed(1)}%</strong></span>
            </div>
            <div className="tray-charts">
              <div><span>CPU</span><MetricChart values={cpuHistoryRef.current[server.id] ?? [server.metrics.cpuPercent]} color="#3b82f6" /></div>
              <div><span>{t.memory}</span><MetricChart values={memoryHistoryRef.current[server.id] ?? [server.metrics.memoryPercent]} color="#8b5cf6" /></div>
            </div>
            <div className="tray-capacity">{t.memory} {formatBytes(server.metrics.memoryUsedBytes)} / {formatBytes(server.metrics.memoryTotalBytes)} · {t.disk} {formatBytes(server.metrics.diskUsedBytes)} / {formatBytes(server.metrics.diskTotalBytes)}</div>
          </section>
        )) : <div className="tray-empty">{t.noRemoteServers}</div>}
      </div>
      <section className="tray-local-services">
        <h2><Play size={14} /> {t.activeLocalServices}</h2>
        {runningServices.length ? (
          <div className="tray-service-list">
            {runningServices.map((service) => (
              <div className="tray-service-row" key={service.id}>
                <strong>{service.name}</strong>
                <span>{t.pid} <b>{service.pid ?? "-"}</b></span>
                <span>{t.runtime} <b>{formatDuration(service.startTime)}</b></span>
              </div>
            ))}
          </div>
        ) : <div className="tray-empty">{t.noActiveLocalServices}</div>}
      </section>
    </main>
  );
}

export default TrayPage;
