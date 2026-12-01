import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Cpu, HardDrive, MemoryStick, RefreshCw, Server, Trash2 } from "lucide-react";
import { disconnectRemoteServer, loadRemoteServerMetrics } from "../ipc/remoteServerIpc";
import { RemoteServerStatusEnum, type RemoteServerRecord } from "../types/remoteServer";
import { useI18n } from "../contexts/I18nContext";
import MetricChart from "./MetricChart";

interface RemoteServerCardProps {
  server: RemoteServerRecord;
  onChange: (server: RemoteServerRecord) => void;
  onDelete: (serverId: string) => void;
}

const HISTORY_LIMIT = 30;

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index > 2 ? 1 : 0)} ${units[index]}`;
}

function RemoteServerCard({ server, onChange, onDelete }: RemoteServerCardProps) {
  const { t } = useI18n();
  const [cpuHistory, setCpuHistory] = useState([server.metrics.cpuPercent]);
  const [memoryHistory, setMemoryHistory] = useState([server.metrics.memoryPercent]);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);

  async function refresh() {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      const metrics = await loadRemoteServerMetrics(server.id);
      setCpuHistory((history) => [...history, metrics.cpuPercent].slice(-HISTORY_LIMIT));
      setMemoryHistory((history) => [...history, metrics.memoryPercent].slice(-HISTORY_LIMIT));
      onChange({ ...server, metrics, status: RemoteServerStatusEnum.Connected, lastError: null });
    } catch (error) {
      onChange({ ...server, status: RemoteServerStatusEnum.Error, lastError: typeof error === "string" ? error : t.connectionFailed });
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), server.refreshInterval * 1000);
    return () => window.clearInterval(timer);
  });

  const metricItems: Array<{ icon: typeof Cpu; label: string; value: string }> = [
    { icon: Cpu, label: t.cpu, value: `${server.metrics.cpuPercent.toFixed(1)}%` },
    { icon: MemoryStick, label: t.memory, value: `${formatBytes(server.metrics.memoryUsedBytes)} / ${formatBytes(server.metrics.memoryTotalBytes)}` },
    { icon: HardDrive, label: t.disk, value: `${formatBytes(server.metrics.diskUsedBytes)} / ${formatBytes(server.metrics.diskTotalBytes)}` }
  ];

  return (
    <article className="remote-server-card">
      <header className="remote-card-header"><div><div className="remote-server-name"><Server size={18} /> {server.name}</div><span className="remote-endpoint">{server.username}@{server.address}:{server.port}</span></div><span className={`status-chip ${server.status}`}>{server.status === RemoteServerStatusEnum.Connected ? t.connected : t.disconnected}</span></header>
      {server.lastError && <div className="remote-error">{server.lastError}</div>}
      <div className="remote-metrics">{metricItems.map(({ icon: Icon, label, value }) => <div className="remote-metric" key={label}><span><Icon size={15} /> {label}</span><strong>{value}</strong></div>)}</div>
      <div className="chart-grid"><div className="chart-panel"><div><span>{t.cpuTrend}</span><strong>{server.metrics.cpuPercent.toFixed(1)}%</strong></div><MetricChart values={cpuHistory} color="#3b82f6" /></div><div className="chart-panel"><div><span>{t.memoryTrend}</span><strong>{server.metrics.memoryPercent.toFixed(1)}%</strong></div><MetricChart values={memoryHistory} color="#8b5cf6" /></div></div>
      <div className="network-row"><span><ArrowDown size={14} /> {t.receive} {formatBytes(server.metrics.networkReceiveBytesPerSecond)}/s</span><span><ArrowUp size={14} /> {t.send} {formatBytes(server.metrics.networkTransmitBytesPerSecond)}/s</span></div>
      <div className="process-title">{t.processInfo}</div>
      <div className="process-table"><div className="process-row process-head"><span>PID</span><span>CPU</span><span>{t.memory}</span><span>{t.process}</span></div>{server.metrics.processes.map((process) => <div className="process-row" key={process.pid}><span>{process.pid}</span><span>{process.cpuPercent.toFixed(1)}%</span><span>{process.memoryPercent.toFixed(1)}%</span><span title={process.command}>{process.command}</span></div>)}</div>
      <footer className="remote-card-footer"><span>{t.updatedAt} {new Date(server.metrics.collectedAt).toLocaleTimeString()}</span><div><button className="btn secondary" type="button" disabled={refreshing} onClick={() => void refresh()}><RefreshCw size={14} /> {t.refresh}</button><button className="btn danger" type="button" onClick={async () => { await disconnectRemoteServer(server.id); onDelete(server.id); }}><Trash2 size={14} /> {t.delete}</button></div></footer>
    </article>
  );
}

export default RemoteServerCard;
