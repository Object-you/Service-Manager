import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, RefreshCw, Server } from "lucide-react";
import LanguageSwitch from "../components/LanguageSwitch";
import ResizableGrid from "../components/ResizableGrid";
import ServiceCard from "../components/ServiceCard";
import ServiceDialog, { type ServiceDialogRef } from "../components/ServiceDialog";
import RemoteServerCard from "../components/RemoteServerCard";
import RemoteServerDialog, { type RemoteServerDialogRef } from "../components/RemoteServerDialog";
import { useI18n } from "../contexts/I18nContext";
import { listRemoteServers } from "../ipc/remoteServerIpc";
import { useServiceStore } from "../stores/serviceStore";
import type { ServiceRecord, UpsertServicePayload } from "../types/service";
import type { RemoteServerRecord } from "../types/remoteServer";
import { appConfirm } from "../utils/appConfirm";

function HomePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const dialogRef = useRef<ServiceDialogRef>(null);
  const remoteDialogRef = useRef<RemoteServerDialogRef>(null);
  const services = useServiceStore((state) => state.services);
  const saveService = useServiceStore((state) => state.saveService);
  const deleteService = useServiceStore((state) => state.deleteService);
  const startServiceById = useServiceStore((state) => state.startServiceById);
  const stopServiceById = useServiceStore((state) => state.stopServiceById);
  const restartServiceById = useServiceStore((state) => state.restartServiceById);
  const reorderServiceById = useServiceStore((state) => state.reorderServiceById);
  const bootstrap = useServiceStore((state) => state.bootstrap);
  const [draggingServiceId, setDraggingServiceId] = useState("");
  const [remoteServers, setRemoteServers] = useState<RemoteServerRecord[]>([]);

  useEffect(() => {
    void listRemoteServers().then(setRemoteServers);
  }, []);

  function openDetail(serviceId: string) {
    navigate(`/service/${serviceId}`);
  }

  function openEdit(service: ServiceRecord) {
    dialogRef.current?.open(service);
  }

  async function handleSubmit(payload: UpsertServicePayload) {
    await saveService(payload);
  }

  async function handleDelete(serviceId: string) {
    const target = services.find((item) => item.id === serviceId);
    const confirmText = target ? `${t.confirmDeleteService}\n${target.name}` : t.confirmDeleteService;
    const ok = await appConfirm(confirmText, t.appTitle);
    if (!ok) {
      return;
    }
    await deleteService(serviceId);
  }

  function handleDragStart(serviceId: string) {
    setDraggingServiceId(serviceId);
  }

  function handleDragEnter(targetServiceId: string) {
    if (!draggingServiceId || draggingServiceId === targetServiceId) {
      return;
    }
    reorderServiceById(draggingServiceId, targetServiceId);
  }

  return (
    <main className="page">
      <header className="topbar">
        <h1 className="brand-title">
          <img src="/logo.png" alt="logo" />
          {t.appTitle}
        </h1>
        <div className="topbar-actions">
          <LanguageSwitch />
          <button className="btn secondary" type="button" onClick={() => void bootstrap()}>
            <RefreshCw size={14} /> {t.refresh}
          </button>
          <button className="btn primary" type="button" onClick={() => dialogRef.current?.open()}>
            <Plus size={14} /> {t.addService}
          </button>
          <button className="btn primary" type="button" onClick={() => remoteDialogRef.current?.open()}>
            <Server size={14} /> {t.addRemoteServer}
          </button>
        </div>
      </header>
      {remoteServers.length > 0 && (
        <section className="remote-section">
          <h2>{t.remoteServers}</h2>
          <div className="remote-server-grid">
            {remoteServers.map((server) => (
              <RemoteServerCard
                key={server.id}
                server={server}
                onChange={(nextServer) => setRemoteServers((items) => items.map((item) => item.id === nextServer.id ? nextServer : item))}
                onDelete={(serverId) => setRemoteServers((items) => items.filter((item) => item.id !== serverId))}
              />
            ))}
          </div>
        </section>
      )}
      <ResizableGrid>
        {services.map((service) => (
          <ServiceCard
            key={service.id}
            service={service}
            onOpen={openDetail}
            onEdit={openEdit}
            onDelete={handleDelete}
            onStart={startServiceById}
            onStop={stopServiceById}
            onRestart={restartServiceById}
            onDragStart={handleDragStart}
            onDragEnter={handleDragEnter}
            onDragEnd={() => setDraggingServiceId("")}
            isDragging={draggingServiceId === service.id}
          />
        ))}
      </ResizableGrid>
      <ServiceDialog ref={dialogRef} onSubmit={handleSubmit} />
      <RemoteServerDialog ref={remoteDialogRef} onOk={(server) => setRemoteServers((items) => [...items, server])} />
    </main>
  );
}

export default HomePage;
