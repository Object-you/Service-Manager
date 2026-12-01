import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import VersionBadge from "./components/VersionBadge";
import { I18nProvider } from "./contexts/I18nContext";
import HomePage from "./pages/HomePage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import TrayPage from "./pages/TrayPage";
import { useServiceStore } from "./stores/serviceStore";

function App() {
  const location = useLocation();
  const initialized = useServiceStore((state) => state.initialized);
  const bootstrap = useServiceStore((state) => state.bootstrap);

  useEffect(() => {
    if (!initialized) {
      void bootstrap();
    }
  }, [initialized, bootstrap]);

  return (
    <I18nProvider>
      <>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/service/:serviceId" element={<ServiceDetailPage />} />
          <Route path="/tray" element={<TrayPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {location.pathname !== "/tray" && <VersionBadge />}
      </>
    </I18nProvider>
  );
}

export default App;
