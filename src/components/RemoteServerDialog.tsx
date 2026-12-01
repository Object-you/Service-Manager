import { forwardRef, useImperativeHandle, useState } from "react";
import { Server, X } from "lucide-react";
import { connectRemoteServer } from "../ipc/remoteServerIpc";
import { RemoteServerRefreshIntervalEnum, type RemoteServerPayload, type RemoteServerRecord } from "../types/remoteServer";
import { useI18n } from "../contexts/I18nContext";

export interface RemoteServerDialogRef {
  open: () => void;
}

interface RemoteServerDialogProps {
  onOk: (server: RemoteServerRecord) => void;
}

const defaultForm: RemoteServerPayload = {
  name: "",
  address: "",
  port: 22,
  username: "root",
  password: "",
  refreshInterval: RemoteServerRefreshIntervalEnum.FiveSeconds
};

const RemoteServerDialog = forwardRef<RemoteServerDialogRef, RemoteServerDialogProps>(({ onOk }, ref) => {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(defaultForm);

  useImperativeHandle(ref, () => ({
    open: () => {
      setForm(defaultForm);
      setError("");
      setVisible(true);
    }
  }));

  if (!visible) {
    return null;
  }

  async function handleConnect() {
    setSubmitting(true);
    setError("");
    try {
      const server = await connectRemoteServer({ ...form, name: form.name.trim(), address: form.address.trim(), username: form.username.trim() });
      onOk(server);
      setVisible(false);
    } catch (connectError) {
      setError(typeof connectError === "string" ? connectError : connectError instanceof Error ? connectError.message : t.connectionFailed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="dialog-mask">
      <div className="dialog-panel remote-dialog">
        <div className="dialog-title">{t.addRemoteServer}</div>
        <div className="remote-form-grid">
          <div className="form-row remote-address"><label>{t.serverName}</label><input autoFocus value={form.name} placeholder={t.serverNamePlaceholder} onChange={(event) => setForm((state) => ({ ...state, name: event.target.value }))} /></div>
          <div className="form-row remote-address"><label>{t.serverAddress}</label><input value={form.address} placeholder="192.168.1.10" onChange={(event) => setForm((state) => ({ ...state, address: event.target.value }))} /></div>
          <div className="form-row"><label>{t.port}</label><input type="number" min="1" max="65535" value={form.port} onChange={(event) => setForm((state) => ({ ...state, port: Number(event.target.value) }))} /></div>
          <div className="form-row"><label>{t.username}</label><input value={form.username} autoComplete="username" onChange={(event) => setForm((state) => ({ ...state, username: event.target.value }))} /></div>
          <div className="form-row"><label>{t.password}</label><input type="password" value={form.password} autoComplete="current-password" onChange={(event) => setForm((state) => ({ ...state, password: event.target.value }))} /></div>
          <div className="form-row"><label>{t.refreshInterval}</label><select value={form.refreshInterval} onChange={(event) => setForm((state) => ({ ...state, refreshInterval: Number(event.target.value) as RemoteServerRefreshIntervalEnum }))}>{Object.values(RemoteServerRefreshIntervalEnum).filter((value): value is number => typeof value === "number").map((value) => <option key={value} value={value}>{value} {t.seconds}</option>)}</select></div>
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="dialog-actions">
          <button className="btn secondary" type="button" disabled={submitting} onClick={() => setVisible(false)}><X size={14} /> {t.cancel}</button>
          <button className="btn primary" type="button" disabled={submitting || !form.name.trim() || !form.address.trim() || !form.username.trim() || !form.password || !form.port} onClick={() => void handleConnect()}><Server size={14} /> {submitting ? t.connecting : t.connect}</button>
        </div>
      </div>
    </div>
  );
});

RemoteServerDialog.displayName = "RemoteServerDialog";
export default RemoteServerDialog;
