import "./ModulePlaceholder.css";

interface ModulePlaceholderProps {
  moduleName: string;
  description: string;
}

export function ModulePlaceholder({ moduleName, description }: ModulePlaceholderProps) {
  return (
    <div className="module-placeholder">
      <div className="module-placeholder-content">
        <h1 className="module-placeholder-title">{moduleName}</h1>
        <p className="module-placeholder-description">{description}</p>
        <div className="module-placeholder-notice">
          <p className="notice-title">Módulo en construcción</p>
          <p className="notice-text">
            Esta superficie implementará la funcionalidad definida en las especificaciones del
            producto. La navegación y el shell están operativos.
          </p>
        </div>
      </div>
    </div>
  );
}
