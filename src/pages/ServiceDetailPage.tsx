import { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Play, RefreshCw, Square } from "lucide-react";
import LanguageSwitch from "../components/LanguageSwitch";
import TerminalPanel from "../components/TerminalPanel";
import { useI18n } from "../contexts/I18nContext";
import { useServiceStore } from "../stores/serviceStore";
import { ServiceStatusEnum } from "../types/service";

function formatDuration(startTime: number | null) {
  if (!startTime) {
    return "-";
  }
  const seconds = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
  const hh = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function ServiceDetailPage() {
  const { getStatusLabel, t } = useI18n();
  const navigate = useNavigate();
  const { serviceId = "" } = useParams();
  const services = useServiceStore((state) => state.services);
  const sendInputById = useServiceStore((state) => state.sendInputById);
  const interruptServiceById = useServiceStore((state) => state.interruptServiceById);
  const startServiceById = useServiceStore((state) => state.startServiceById);
  const stopServiceById = useServiceStore((state) => state.stopServiceById);
  const restartServiceById = useServiceStore((state) => state.restartServiceById);
  const service = useMemo(
    () => services.find((item) => item.id === serviceId) ?? null,
    [services, serviceId]
  );

  if (!service) {
    return (
      <main className="page">
        <button className="btn secondary" type="button" onClick={() => navigate("/")}>
          <ArrowLeft size={14} /> {t.back}
        </button>
        <p>{t.serviceMissing}</p>
      </main>
    );
  }

  const isRunning = service.runtime.status === ServiceStatusEnum.Running;

  async function runAction(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : t.operationFailed;
      window.alert(message);
    }
  }

  return (
    <main className="page detail-page">
      <header className="topbar">
        <div className="detail-header-left">
          <button className="btn secondary" type="button" onClick={() => navigate("/")}>
            <ArrowLeft size={14} /> {t.backHome}
          </button>
          <h1>{service.name}</h1>
          <span className={`status-chip ${service.runtime.status}`}>{getStatusLabel(service.runtime.status)}</span>
        </div>
        <div className="detail-header-actions">
          <LanguageSwitch />
          {isRunning ? (
            <button
              className="btn warning"
              type="button"
              onClick={() => {
                void runAction(() => stopServiceById(service.id));
              }}
            >
              <Square size={14} /> {t.stop}
            </button>
          ) : (
            <button
              className="btn success"
              type="button"
              onClick={() => {
                void runAction(() => startServiceById(service.id));
              }}
            >
              <Play size={14} /> {t.start}
            </button>
          )}
          <button
            className="btn secondary"
            type="button"
            onClick={() => {
              void runAction(() => restartServiceById(service.id));
            }}
          >
            <RefreshCw size={14} /> {t.restart}
          </button>
        </div>
      </header>
      <section className="detail-meta">
        <span>{t.pid}: {service.runtime.pid ?? "-"}</span>
        <span>{t.runtime}: {formatDuration(service.runtime.startTime)}</span>
        <pre className="detail-command">{t.command}: {service.command}</pre>
      </section>
      <section className="terminal-wrap">
        <TerminalPanel
          key={service.id}
          lines={service.logs}
          onSubmit={(input) => sendInputById(service.id, input)}
          onInterrupt={() => interruptServiceById(service.id)}
        />
      </section>
    </main>
  );
}

export default ServiceDetailPage;
