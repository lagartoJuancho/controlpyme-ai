import { Download, FileStack, FileText, Image as ImageIcon, Receipt, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  FileInput,
  FormFooter,
  Notice,
  PageHeader,
  RowActions,
  SegmentedControl,
  Select,
  Table,
  Td,
  Th,
  Tooltip,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import type { LoadResult } from "../catalog/types.js";
import { argentinaToday, formatDay } from "../dashboard/range.js";
import { loadDocumentSession, loadDocuments, uploadDocument } from "./load.js";
import { SubjectPicker } from "./SubjectPicker.js";
import { loadSubjectOptions } from "./subjects.js";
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
  /** Only the upload button and drawer, for tabs that already show their own list. */
  hideList?: boolean;
  onUploaded?: () => void;
}

export function DocumentBoard({
  loadDocuments: readDocuments = loadDocuments,
  session = loadDocumentSession,
  upload = uploadDocument,
  embedded = false,
  linkStatus = "all",
  uploadStartsOpen = false,
  hideList = false,
  onUploaded,
}: DocumentBoardProps) {
  const [documents, setDocuments] = useState<LoadResult<DocumentRow[]> | undefined>();
  const [write, setWrite] = useState<DocumentSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(uploadStartsOpen);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    if (!hideList) {
      void readDocuments().then((next) => {
        if (active) {
          setDocuments(next);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [readDocuments, version, hideList]);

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
  const form = (onSaved: () => void) =>
    canUpload && ready !== undefined ? (
      <UploadForm
        seller={ready.role === "SELLER"}
        submit={(input) => upload(ready.csrfToken, input)}
        onSaved={onSaved}
      />
    ) : null;
  const reload = () => setVersion((current) => current + 1);

  return (
    <div className="grid gap-4">
      {embedded ? null : (
        <PageHeader
          title="Documentos"
          description="Comprobantes del workspace. Un vendedor ve solo los que subió."
        />
      )}
      {ready === undefined ? <Notice>Iniciá sesión para cargar un comprobante.</Notice> : null}
      {embedded && canUpload ? (
        <div className="flex justify-end">
          <Button icon={Upload} onClick={() => setUploadOpen(true)}>
            Subir comprobante
          </Button>
        </div>
      ) : null}
      {embedded ? null : form(reload)}
      {hideList ? null : <DocumentTable documents={visible} />}
      <Drawer
        open={embedded && uploadOpen}
        title="Subir comprobante"
        description="Una factura, un ticket o un comprobante de transferencia. Si no lo vinculás, queda en la cola para revisar."
        onClose={() => setUploadOpen(false)}
      >
        {form(() => {
          setUploadOpen(false);
          toast("Comprobante guardado.");
          reload();
          onUploaded?.();
        })}
      </Drawer>
    </div>
  );
}

function UploadForm({
  seller,
  submit,
  onSaved,
}: {
  seller: boolean;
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
      className="form"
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
        <FileInput
          label="Archivo"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          file={file}
          onFile={setFile}
        />
        <SegmentedControl
          label="Clasificación"
          value={classification}
          fullWidth
          onChange={(next) => setClassification(next as DocumentClassification)}
          options={[
            { value: "invoice", label: "Factura", icon: FileText },
            { value: "transfer_receipt", label: "Transferencia", icon: FileStack },
            { value: "ticket", label: "Ticket", icon: Receipt },
          ]}
        />
        <Select
          label="Vincular a"
          value={subjectType}
          options={[
            { value: "", label: "Dejar pendiente", description: "Queda en la cola para revisar" },
            { value: "sale", label: "Venta" },
            ...(seller ? [] : [{ value: "expense", label: "Gasto" }]),
            { value: "collection", label: "Cobro" },
            ...(seller ? [] : [{ value: "payment", label: "Pago de gasto" }]),
            ...(seller ? [] : [{ value: "commission_payment", label: "Pago de comisión" }]),
          ]}
          onChange={(next) => {
            setSubjectType(next as "" | DocumentSubjectType);
            setSubjectId("");
          }}
        />
        {subjectType !== "" ? (
          <SubjectPicker
            type={subjectType}
            value={subjectId}
            onChange={setSubjectId}
            loadOptions={loadSubjectOptions}
          />
        ) : null}
        <FormFooter message={message}>
          <Button type="submit" icon={Upload} pending={pending}>
            Subir
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function DocumentTable({ documents }: { documents: LoadResult<DocumentRow[]> | undefined }) {
  if (documents === undefined) {
    return <Notice>Cargando comprobantes.</Notice>;
  }
  if (documents.status === "unauthorized") {
    return <Notice>Tenés que iniciar sesión.</Notice>;
  }
  if (documents.status !== "ok") {
    return <Notice>No pudimos leer los comprobantes.</Notice>;
  }
  if (documents.data.length === 0) {
    return (
      <EmptyState
        icon={FileStack}
        title="Todavía no hay comprobantes."
        detail="Subí facturas, tickets o transferencias para tener el respaldo de cada operación."
      />
    );
  }
  return (
    <Table label="Comprobantes">
      <thead>
        <tr>
          <Th>Archivo</Th>
          <Th>Recibido</Th>
          <Th>Clasificación</Th>
          <Th>Vínculo</Th>
          <Th className="w-20 !text-right">Acción</Th>
        </tr>
      </thead>
      <tbody>
        {documents.data.map((document) => {
          const Icon = document.detectedMediaType.startsWith("image/") ? ImageIcon : FileText;
          return (
            <tr key={document.documentId}>
              <Td className="break-all">
                <span className="inline-flex items-start gap-2.5 font-medium">
                  <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-4" />
                  {document.originalFilename}
                </span>
              </Td>
              <Td className="whitespace-nowrap tabular-nums">{receivedDay(document.receivedAt)}</Td>
              <Td className="text-ink-2">{CLASSIFICATION_LABEL[document.classification]}</Td>
              <Td>
                <Badge tone={document.linkStatus === "linked" ? "success" : "warning"}>
                  {document.linkStatus === "linked" ? "Vinculado" : "Pendiente"}
                </Badge>
              </Td>
              <Td>
                <RowActions>
                  <Tooltip label="Descargar">
                    <a
                      aria-label="Descargar"
                      className="inline-flex size-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-paper-deep hover:text-ink focus-visible:shadow-focus focus-visible:outline-none"
                      href={`/documents/${document.documentId}/file`}
                    >
                      <Download size={16} aria-hidden="true" />
                    </a>
                  </Tooltip>
                </RowActions>
              </Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

/** receivedAt may be a plain date or a timestamp; a timestamp is read in Argentina time. */
function receivedDay(receivedAt: string): string {
  if (receivedAt.length <= 10) {
    return formatDay(receivedAt);
  }
  const parsed = new Date(receivedAt);
  return Number.isNaN(parsed.getTime()) ? receivedAt : formatDay(argentinaToday(parsed));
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
