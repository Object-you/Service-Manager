import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import VersionBadge from "./components/VersionBadge";
import { I18nProvider } from "./contexts/I18nContext";
import HomePage from "./pages/HomePage";
import ServiceDetailPage from "./pages/ServiceDetailPage";
import { useServiceStore } from "./stores/serviceStore";

function App() {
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <VersionBadge />
      </>
    </I18nProvider>
  );
}

export default App;
