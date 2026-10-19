function VersionBadge() {
  const version = import.meta.env.VITE_APP_VERSION ?? "0.0.0";

  return <div className="version-badge">v{version}</div>;
}

export default VersionBadge;
