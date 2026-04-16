import { forwardRef, useImperativeHandle, useState } from "react";
import { Save, X } from "lucide-react";
import { SERVICE_COLOR_OPTIONS, SERVICE_COLOR_STYLE_MAP } from "../constants/serviceColors";
import { useI18n } from "../contexts/I18nContext";
import { ServiceColorEnum, type ServiceRecord, type UpsertServicePayload } from "../types/service";

interface ServiceDialogProps {
  onSubmit: (payload: UpsertServicePayload) => Promise<void>;
}

interface ServiceFormState {
  id?: string;
  name: string;
  workdir: string;
  command: string;
  color: ServiceColorEnum;
}

export interface ServiceDialogRef {
  open: (service?: ServiceRecord) => void;
}

const defaultForm: ServiceFormState = {
  id: undefined,
  name: "",
  workdir: "",
  command: "",
  color: ServiceColorEnum.None
};

const ServiceDialog = forwardRef<ServiceDialogRef, ServiceDialogProps>(({ onSubmit }, ref) => {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<ServiceFormState>(defaultForm);

  useImperativeHandle(ref, () => ({
    open: (service) => {
      if (!service) {
        setForm(defaultForm);
      } else {
        setForm({
          id: service.id,
          name: service.name,
          workdir: service.workdir,
          command: service.command,
          color: service.color
        });
      }
      setVisible(true);
    }
  }));

  if (!visible) {
    return null;
  }

  return (
    <div className="dialog-mask">
      <div className="dialog-panel">
        <div className="dialog-title">{form.id ? t.editService : t.createService}</div>
        <div className="form-row">
          <label>{t.serviceName}</label>
          <input
            value={form.name}
            onChange={(event) => setForm((state) => ({ ...state, name: event.target.value }))}
            placeholder="web-api"
          />
        </div>
        <div className="form-row">
          <label>{t.workdir}</label>
          <input
            value={form.workdir}
            onChange={(event) => setForm((state) => ({ ...state, workdir: event.target.value }))}
            placeholder="/Users/you/project"
          />
        </div>
        <div className="form-row">
          <label>{t.startupCommand}</label>
          <textarea
            value={form.command}
            onChange={(event) => setForm((state) => ({ ...state, command: event.target.value }))}
            placeholder={"npm install\nnpm run dev"}
          />
        </div>
        <div className="form-row">
          <label>{t.serviceColor}</label>
          <div className="color-picker">
            {SERVICE_COLOR_OPTIONS.map((color) => (
              <button
                key={color}
                type="button"
                className={`color-swatch ${form.color === color ? "active" : ""} ${color === ServiceColorEnum.None ? "none" : ""}`}
                style={{ backgroundColor: SERVICE_COLOR_STYLE_MAP[color] }}
                onClick={() => setForm((state) => ({ ...state, color }))}
                title={color === ServiceColorEnum.None ? t.noColor : color}
              />
            ))}
          </div>
        </div>
        <div className="dialog-actions">
          <button
            className="btn secondary"
            type="button"
            onClick={() => setVisible(false)}
            disabled={submitting}
          >
            <X size={14} /> {t.cancel}
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={submitting || !form.name.trim() || !form.workdir.trim() || !form.command.trim()}
            onClick={async () => {
              setSubmitting(true);
              try {
                await onSubmit({
                  ...form,
                  name: form.name.trim(),
                  workdir: form.workdir.trim(),
                  command: form.command.trim()
                });
                setVisible(false);
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <Save size={14} /> {t.save}
          </button>
        </div>
      </div>
    </div>
  );
});

ServiceDialog.displayName = "ServiceDialog";

export default ServiceDialog;
