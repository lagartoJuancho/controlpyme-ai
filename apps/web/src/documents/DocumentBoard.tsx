import { useEffect, useState } from "react";
import { Button, Drawer } from "../components/ui/index.js";
import type { LoadResult } from "../catalog/types.js";
import "../catalog/catalog.css";
import { loadDocumentSession, loadDocuments, uploadDocument } from "./load.js";
import type {
  DocumentClassification,
  DocumentRow,
  DocumentSession,
  DocumentSubjectType,
  UploadInput,
} from "./types.js";

const CLASSIFICATION_LABEL = {
  invoice: "Factura",
  transfer_receipt: "Transferencia",
  ticket: "Ticket",
} as const;

interface DocumentBoardProps {
  loadDocuments?: () => Promise<LoadResult<DocumentRow[]>>;
  session?: () => Promise<DocumentSession>;
  upload?: (csrfToken: string, input: UploadInput) => Promise<string>;
  embedded?: boolean;
  linkStatus?: "all" | "linked";
  uploadStartsOpen?: boolean;
}

export function DocumentBoard({
  loadDocuments: readDocuments = loadDocuments,
  session = loadDocumentSession,
  upload = uploadDocument,
  embedded = false,
  linkStatus = "all",
  uploadStartsOpen = false,
}: DocumentBoardProps) {
  const [documents, setDocuments] = useState<LoadResult<DocumentRow[]> | undefined>();
  const [write, setWrite] = useState<DocumentSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(uploadStartsOpen);

  useEffect(() => {
    let active = true;
    void readDocuments().then((next) => {
      if (active) {
        setDocuments(next);
      }
    });
    return () => {
      active = false;
    };
  }, [readDocuments, version]);

  useEffect(() => {
    let active = true;
    void session().then((next) => {
      if (active) {
        setWrite(next);
      }
    });
    return () => {
      active = false;
    };
  }, [session]);

  const ready = write.status === "ready" ? write : undefined;
  const canUpload = ready !== undefined && ready.role !== "OWNER";
  const visible =
    documents?.status === "ok" && linkStatus === "linked"
      ? { status: "ok" as const, data: documents.data.filter((row) => row.linkStatus === "linked") }
      : documents;

  return (
    <div className={embedded ? "" : "catalog-page"}>
      {embedded ? null : (
        <>
          <h1>Documentos</h1>
          <p className="catalog-lead">
            Comprobantes del workspace. Un vendedor ve solo los que subió.
          </p>
        </>
      )}
      {ready === undefined ? (
        <p className="catalog-message">Iniciá sesión para cargar un comprobante.</p>
      ) : canUpload && !embedded ? (
        <UploadForm
          submit={(input) => upload(ready.csrfToken, input)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : canUpload ? (
        <Button onClick={() => setUploadOpen(true)}>Subir comprobante</Button>
      ) : null}
      <DocumentTable documents={visible} />
      <Drawer
        open={embedded && uploadOpen}
        title="Subir comprobante"
        onClose={() => setUploadOpen(false)}
      >
        {canUpload && ready !== undefined ? (
          <UploadForm
            submit={(input) => upload(ready.csrfToken, input)}
            onSaved={() => {
              setVersion((current) => current + 1);
              setUploadOpen(false);
            }}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

function UploadForm({
  submit,
  onSaved,
}: {
  submit: (input: UploadInput) => Promise<string>;
  onSaved: () => void;
}) {
  const [classification, setClassification] = useState<DocumentClassification>("invoice");
  const [subjectType, setSubjectType] = useState<"" | DocumentSubjectType>("");
  const [subjectId, setSubjectId] = useState("");
  const [file, setFile] = useState<File | undefined>();
  const [command, setCommand] = useState(newCommand);
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  return (
    <form
      className="catalog-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (file === undefined || (subjectType !== "" && subjectId.trim() === "")) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          documentId: command.documentId,
          blobId: command.blobId,
          idempotencyKey: command.idempotencyKey,
          filename: file.name,
          mediaType: file.type,
          file,
          classification,
          ...(subjectType === "" ? {} : { subjectType, subjectId: subjectId.trim() }),
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setFile(undefined);
            setSubjectId("");
            setCommand(newCommand());
            setMessage("Comprobante guardado.");
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset disabled={pending}>
        <legend>Cargar comprobante</legend>
        <label>
          Archivo
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(event) => setFile(event.target.files?.[0])}
          />
        </label>
        <label>
          Clasificación
          <select
            value={classification}
            onChange={(event) => setClassification(event.target.value as DocumentClassification)}
          >
            <option value="invoice">Factura</option>
            <option value="transfer_receipt">Transferencia</option>
            <option value="ticket">Ticket</option>
          </select>
        </label>
        <label>
          Vincular a
          <select
            value={subjectType}
            onChange={(event) => setSubjectType(event.target.value as "" | DocumentSubjectType)}
          >
            <option value="">Dejar pendiente</option>
            <option value="sale">Venta</option>
            <option value="expense">Gasto</option>
            <option value="collection">Cobro</option>
            <option value="payment">Pago</option>
          </select>
        </label>
        {subjectType !== "" ? (
          <label>
            Identificador
            <input value={subjectId} onChange={(event) => setSubjectId(event.target.value)} />
          </label>
        ) : null}
        <button type="submit">Subir</button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function DocumentTable({ documents }: { documents: LoadResult<DocumentRow[]> | undefined }) {
  if (documents === undefined) {
    return <p className="catalog-message">Cargando comprobantes.</p>;
  }
  if (documents.status === "unauthorized") {
    return <p className="catalog-message">Tenés que iniciar sesión.</p>;
  }
  if (documents.status !== "ok") {
    return <p className="catalog-message">No pudimos leer los comprobantes.</p>;
  }
  if (documents.data.length === 0) {
    return <p className="catalog-message">Todavía no hay comprobantes.</p>;
  }
  return (
    <table className="catalog-table">
      <thead>
        <tr>
          <th>Archivo</th>
          <th>Clasificación</th>
          <th>Vínculo</th>
          <th>Archivo</th>
        </tr>
      </thead>
      <tbody>
        {documents.data.map((document) => (
          <tr key={document.documentId}>
            <td>{document.originalFilename}</td>
            <td>{CLASSIFICATION_LABEL[document.classification]}</td>
            <td>{document.linkStatus === "linked" ? "Vinculado" : "Pendiente"}</td>
            <td>
              <a href={`/documents/${document.documentId}/file`}>Descargar</a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function outcomeMessage(outcome: string): string {
  if (outcome === "invalid") {
    return "Revisá los datos.";
  }
  if (outcome === "conflict") {
    return "Esa carga ya se había enviado con otros datos.";
  }
  if (outcome === "too-large") {
    return "El archivo supera el tamaño permitido.";
  }
  if (outcome === "forbidden") {
    return "No tenés permiso para cargar este comprobante.";
  }
  return "No pudimos guardar el comprobante.";
}

function newCommand(): { documentId: string; blobId: string; idempotencyKey: string } {
  return {
    documentId: crypto.randomUUID(),
    blobId: crypto.randomUUID(),
    idempotencyKey: crypto.randomUUID(),
  };
}
