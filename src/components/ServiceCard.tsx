import { Edit3, GripVertical, Play, RefreshCw, Square, Trash2 } from "lucide-react";
import { SERVICE_COLOR_STYLE_MAP } from "../constants/serviceColors";
import { useI18n } from "../contexts/I18nContext";
import { getPreviewLogs } from "../stores/serviceStore";
import { ServiceColorEnum, ServiceStatusEnum, type ServiceRecord } from "../types/service";

interface ServiceCardProps {
  service: ServiceRecord;
  onOpen: (serviceId: string) => void;
  onEdit: (service: ServiceRecord) => void;
  onDelete: (serviceId: string) => Promise<void>;
  onStart: (serviceId: string) => Promise<void>;
  onStop: (serviceId: string) => Promise<void>;
  onRestart: (serviceId: string) => Promise<void>;
  onDragStart?: (serviceId: string) => void;
  onDragEnter?: (serviceId: string) => void;
  onDragEnd?: () => void;
  isDragging?: boolean;
}

function ServiceCard({
  service,
  onOpen,
  onEdit,
  onDelete,
  onStart,
  onStop,
  onRestart,
  onDragStart,
  onDragEnter,
  onDragEnd,
  isDragging = false
}: ServiceCardProps) {
  const { getStatusLabel, t } = useI18n();
  const previewLogs = getPreviewLogs(service.logs);
  const isRunning = service.runtime.status === ServiceStatusEnum.Running;

  async function runAction(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : t.actionFailed;
      window.alert(message);
    }
  }

  return (
    <div
      className={`service-card ${service.color === ServiceColorEnum.None ? "no-accent" : ""} ${isDragging ? "dragging" : ""}`}
      style={{ ["--service-accent" as never]: SERVICE_COLOR_STYLE_MAP[service.color] }}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        onDragStart?.(service.id);
      }}
      onDragEnter={() => onDragEnter?.(service.id)}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }}
      onDragEnd={() => onDragEnd?.()}
    >
      <button className="card-header" type="button" onClick={() => onOpen(service.id)}>
        <div className="service-name-wrap">
          <span className="drag-handle">
            <GripVertical size={14} />
          </span>
          <span className="service-name">{service.name}</span>
        </div>
        <span className={`status-chip ${service.runtime.status}`}>{getStatusLabel(service.runtime.status)}</span>
      </button>
      <pre className="log-preview">{previewLogs.length ? previewLogs.join("\n") : t.noLogs}</pre>
      <div className="card-actions">
        <button
          className="btn ghost"
          type="button"
          disabled={isRunning}
          onClick={() => {
            if (isRunning) {
              return;
            }
            onEdit(service);
          }}
        >
          <Edit3 size={14} /> {t.edit}
        </button>
        {isRunning ? (
          <button
            className="btn warning"
            type="button"
            onClick={() => {
              void runAction(() => onStop(service.id));
            }}
          >
            <Square size={14} /> {t.stop}
          </button>
        ) : (
          <button
            className="btn success"
            type="button"
            onClick={() => {
              void runAction(() => onStart(service.id));
            }}
          >
            <Play size={14} /> {t.start}
          </button>
        )}
        <button
          className="btn secondary"
          type="button"
          onClick={() => {
            void runAction(() => onRestart(service.id));
          }}
        >
          <RefreshCw size={14} /> {t.restart}
        </button>
        <button
          className="btn danger"
          type="button"
          onClick={() => {
            void runAction(() => onDelete(service.id));
          }}
        >
          <Trash2 size={14} /> {t.delete}
        </button>
      </div>
    </div>
  );
}

export default ServiceCard;
