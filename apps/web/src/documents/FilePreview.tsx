import { useEffect, useState } from "react";

const IMAGE = /\.(png|jpe?g|webp)$/i;
const PDF = /\.pdf$/i;

export function FilePreview({ documentId, filename }: { documentId: string; filename: string }) {
  const url = `/documents/${documentId}/file`;
  if (IMAGE.test(filename)) {
    return (
      <img
        src={url}
        alt={`Vista previa de ${filename}`}
        className="max-h-[36rem] w-full rounded-xl border border-line bg-surface-sunken object-contain"
      />
    );
  }
  if (PDF.test(filename)) {
    return <PdfPreview url={url} filename={filename} />;
  }
  return <NoPreview />;
}

/** The API serves files as downloads, so the PDF is read into a blob to show it in place. */
function PdfPreview({ url, filename }: { url: string; filename: string }) {
  const [source, setSource] = useState<string | null | undefined>();

  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;
    setSource(undefined);
    void fetch(url, { credentials: "same-origin" })
      .then(async (response) => {
        // Only a real PDF goes into the frame; anything else could run as a page.
        if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) {
          return null;
        }
        const bytes = await response.arrayBuffer();
        return new Blob([bytes], { type: "application/pdf" });
      })
      .then((blob) => {
        if (!active) {
          return;
        }
        objectUrl = blob === null ? undefined : URL.createObjectURL(blob);
        setSource(objectUrl ?? null);
      })
      .catch(() => {
        if (active) {
          setSource(null);
        }
      });
    return () => {
      active = false;
      if (objectUrl !== undefined) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [url]);

  if (source === undefined) {
    return <p className="hint">Cargando vista previa…</p>;
  }
  if (source === null) {
    return <NoPreview />;
  }
  return (
    <iframe
      src={source}
      title={`Vista previa de ${filename}`}
      className="h-[36rem] w-full rounded-xl border border-line bg-surface-sunken"
    />
  );
}

function NoPreview() {
  return (
    <p className="rounded-xl border border-dashed border-line-strong bg-surface-sunken px-4 py-12 text-center text-body-sm text-ink-3">
      No hay vista previa. Descargá el archivo para verlo.
    </p>
  );
}
