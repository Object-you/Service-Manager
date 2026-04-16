import { useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, RefreshCw } from "lucide-react";
import LanguageSwitch from "../components/LanguageSwitch";
import ResizableGrid from "../components/ResizableGrid";
import ServiceCard from "../components/ServiceCard";
import ServiceDialog, { type ServiceDialogRef } from "../components/ServiceDialog";
import { useI18n } from "../contexts/I18nContext";
import { useServiceStore } from "../stores/serviceStore";
import type { ServiceRecord } from "../types/service";

function HomePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const dialogRef = useRef<ServiceDialogRef>(null);
  const services = useServiceStore((state) => state.services);
  const saveService = useServiceStore((state) => state.saveService);
  const deleteService = useServiceStore((state) => state.deleteService);
  const startServiceById = useServiceStore((state) => state.startServiceById);
  const stopServiceById = useServiceStore((state) => state.stopServiceById);
  const restartServiceById = useServiceStore((state) => state.restartServiceById);
  const bootstrap = useServiceStore((state) => state.bootstrap);

  const sortedServices = useMemo(
    () => [...services].sort((a, b) => b.createdAt - a.createdAt),
    [services]
  );

  function openDetail(serviceId: string) {
    navigate(`/service/${serviceId}`);
  }

  function openEdit(service: ServiceRecord) {
    dialogRef.current?.open(service);
  }

  return (
    <main className="page">
      <header className="topbar">
        <h1>{t.appTitle}</h1>
        <div className="topbar-actions">
          <LanguageSwitch />
          <button className="btn secondary" type="button" onClick={() => void bootstrap()}>
            <RefreshCw size={14} /> {t.refresh}
          </button>
          <button className="btn primary" type="button" onClick={() => dialogRef.current?.open()}>
            <Plus size={14} /> {t.addService}
          </button>
        </div>
      </header>
      <ResizableGrid>
        {sortedServices.map((service) => (
          <ServiceCard
            key={service.id}
            service={service}
            onOpen={openDetail}
            onEdit={openEdit}
            onDelete={deleteService}
            onStart={startServiceById}
            onStop={stopServiceById}
            onRestart={restartServiceById}
          />
        ))}
      </ResizableGrid>
      <ServiceDialog ref={dialogRef} onSubmit={saveService} />
    </main>
  );
}

export default HomePage;
