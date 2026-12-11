import { CheckCheck, Download, FileText, Link2, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import {
  Badge,
  Button,
  ConfirmDialog,
  DateInput,
  EmptyState,
  FormFooter,
  FormGrid,
  FormMessage,
  MoneyInput,
  Notice,
  Select,
  TextInput,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import { FilePreview } from "./FilePreview.js";
import { SubjectPicker } from "./SubjectPicker.js";
import { loadSubjectOptions, suggestedSubject } from "./subjects.js";
import {
  createMovement,
  discardReview,
  linkReview,
  reprocessDocument,
  loadDocumentAccounts,
  loadDocumentCustomers,
  loadDocumentSellers,
  loadDocumentSession,
  loadDocumentSuppliers,
  loadPendingReviews,
} from "./load.js";
import type {
  DocumentSession,
  DocumentSubjectType,
  LinkInput,
  MovementInput,
  MovementKind,
  PendingReview,
  ReviewExtraction,
} from "./types.js";

function detectedDirection(review: PendingReview): "issued" | "received" | null {
  return review.extraction?.status === "succeeded" ? review.extraction.fields.direction : null;
}

const CLASSIFICATION_LABEL = {
  invoice: "Factura",
  transfer_receipt: "Transferencia",
  ticket: "Ticket",
} as const;

const SUBJECT_OPTIONS = [
  { value: "sale", label: "Venta" },
  { value: "expense", label: "Gasto" },
  { value: "collection", label: "Cobro" },
  { value: "payment", label: "Pago de gasto" },
  { value: "commission_payment", label: "Pago de comisión" },
];

interface ReviewQueueProps {
  loadReviews?: () => Promise<LoadResult<PendingReview[]>>;
  loadCustomers?: () => Promise<LoadResult<CatalogParty[]>>;
  loadSellers?: () => Promise<LoadResult<CatalogSeller[]>>;
  loadSuppliers?: () => Promise<LoadResult<CatalogParty[]>>;
  loadAccounts?: () => Promise<LoadResult<CatalogAccount[]>>;
  session?: () => Promise<DocumentSession>;
  link?: (csrfToken: string, reviewItemId: string, input: LinkInput) => Promise<string>;
  discard?: (csrfToken: string, reviewItemId: string, idempotencyKey: string) => Promise<string>;
  create?: (csrfToken: string, reviewItemId: string, input: MovementInput) => Promise<string>;
  reprocess?: (csrfToken: string, documentId: string, idempotencyKey: string) => Promise<string>;
  embedded?: boolean;
  split?: boolean;
}

export function ReviewQueue({
  loadReviews = loadPendingReviews,
  loadCustomers: readCustomers = loadDocumentCustomers,
  loadSellers: readSellers = loadDocumentSellers,
  loadSuppliers: readSuppliers = loadDocumentSuppliers,
  loadAccounts: readAccounts = loadDocumentAccounts,
  session = loadDocumentSession,
  link = linkReview,
  discard = discardReview,
  create = createMovement,
  reprocess = reprocessDocument,
  split = false,
}: ReviewQueueProps) {
  const [reviews, setReviews] = useState<LoadResult<PendingReview[]> | undefined>();
  const [customers, setCustomers] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [sellers, setSellers] = useState<LoadResult<CatalogSeller[]> | undefined>();
  const [suppliers, setSuppliers] = useState<LoadResult<CatalogParty[]> | undefined>();
  const [accounts, setAccounts] = useState<LoadResult<CatalogAccount[]> | undefined>();
  const [write, setWrite] = useState<DocumentSession>({ status: "hidden" });
  const [version, setVersion] = useState(0);

  const reviewer =
    write.status === "ready" && (write.role === "ADMIN" || write.role === "OPERATOR");

  useEffect(() => {
    let active = true;
    // Roles without the queue never ask for the catalogs.
    if (reviewer) {
      void Promise.all([readCustomers(), readSellers(), readSuppliers(), readAccounts()]).then(
        ([nextCustomers, nextSellers, nextSuppliers, nextAccounts]) => {
          if (!active) {
            return;
          }
          setCustomers(nextCustomers);
          setSellers(nextSellers);
          setSuppliers(nextSuppliers);
          setAccounts(nextAccounts);
        },
      );
    }
    return () => {
      active = false;
    };
  }, [reviewer, readCustomers, readSellers, readSuppliers, readAccounts]);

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

  useEffect(() => {
    let active = true;
    if (write.status !== "ready" || (write.role !== "ADMIN" && write.role !== "OPERATOR")) {
      return () => {
        active = false;
      };
    }
    void loadReviews().then((next) => {
      if (active) {
        setReviews(next);
      }
    });
    return () => {
      active = false;
    };
  }, [loadReviews, version, write]);

  const ready = write.status === "ready" ? write : undefined;
  const canReview = ready?.role === "ADMIN" || ready?.role === "OPERATOR";

  return (
    <div>
      {ready === undefined ? <Notice>Iniciá sesión para ver la cola.</Notice> : null}
      {ready !== undefined && !canReview ? (
        <Notice>La cola es para un admin o un operador.</Notice>
      ) : null}
      {ready !== undefined && canReview ? (
        <ReviewList
          reviews={reviews}
          customers={customers?.status === "ok" ? customers.data : []}
          sellers={sellers?.status === "ok" ? sellers.data : []}
          suppliers={suppliers?.status === "ok" ? suppliers.data : []}
          accounts={accounts?.status === "ok" ? accounts.data : []}
          admin={ready.role === "ADMIN"}
          link={(reviewItemId, input) => link(ready.csrfToken, reviewItemId, input)}
          discard={(reviewItemId, idempotencyKey) =>
            discard(ready.csrfToken, reviewItemId, idempotencyKey)
          }
          create={(reviewItemId, input) => create(ready.csrfToken, reviewItemId, input)}
          reprocess={(documentId, idempotencyKey) =>
            reprocess(ready.csrfToken, documentId, idempotencyKey)
          }
          onChanged={() => setVersion((current) => current + 1)}
          split={split}
        />
      ) : null}
    </div>
  );
}

function ReviewList({
  reviews,
  customers,
  sellers,
  suppliers,
  accounts,
  admin,
  link,
  discard,
  create,
  reprocess,
  onChanged,
  split = false,
}: {
  reviews: LoadResult<PendingReview[]> | undefined;
  customers: readonly CatalogParty[];
  sellers: readonly CatalogSeller[];
  suppliers: readonly CatalogParty[];
  accounts: readonly CatalogAccount[];
  admin: boolean;
  link: (reviewItemId: string, input: LinkInput) => Promise<string>;
  discard: (reviewItemId: string, idempotencyKey: string) => Promise<string>;
  create: (reviewItemId: string, input: MovementInput) => Promise<string>;
  reprocess: (documentId: string, idempotencyKey: string) => Promise<string>;
  onChanged: () => void;
  split?: boolean;
}) {
  if (reviews === undefined) {
    return <Notice>Cargando la cola.</Notice>;
  }
  if (reviews.status !== "ok") {
    return <Notice>No pudimos leer la cola.</Notice>;
  }
  if (reviews.data.length === 0) {
    return (
      <EmptyState
        icon={CheckCheck}
        title="No hay comprobantes pendientes."
        detail="Todo lo que subiste ya está vinculado o descartado."
      />
    );
  }
  if (split) {
    return (
      <ReviewSplit
        reviews={reviews.data}
        customers={customers}
        sellers={sellers}
        suppliers={suppliers}
        accounts={accounts}
        admin={admin}
        link={link}
        discard={discard}
        create={create}
        reprocess={reprocess}
        onChanged={onChanged}
      />
    );
  }
  return (
    <div className="grid gap-6">
      {reviews.data.map((review) => (
        <ReviewItem
          key={review.reviewItemId}
          review={review}
          customers={customers}
          sellers={sellers}
          suppliers={suppliers}
          accounts={accounts}
          admin={admin}
          link={link}
          discard={discard}
          create={create}
          reprocess={reprocess}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}

function ReviewSplit({
  reviews,
  customers,
  sellers,
  suppliers,
  accounts,
  admin,
  link,
  discard,
  create,
  reprocess,
  onChanged,
}: {
  reviews: PendingReview[];
  customers: readonly CatalogParty[];
  sellers: readonly CatalogSeller[];
  suppliers: readonly CatalogParty[];
  accounts: readonly CatalogAccount[];
  admin: boolean;
  link: (reviewItemId: string, input: LinkInput) => Promise<string>;
  discard: (reviewItemId: string, idempotencyKey: string) => Promise<string>;
  create: (reviewItemId: string, input: MovementInput) => Promise<string>;
  reprocess: (documentId: string, idempotencyKey: string) => Promise<string>;
  onChanged: () => void;
}) {
  const [selectedId, setSelectedId] = useState(reviews[0]?.reviewItemId);
  const selected = reviews.find((review) => review.reviewItemId === selectedId) ?? reviews[0];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav
        aria-label="Comprobantes por revisar"
        className="rounded-2xl border border-line bg-surface p-1.5 shadow-xs lg:sticky lg:top-20"
      >
        <p className="px-2.5 pt-1.5 pb-2 text-micro text-ink-3 uppercase">
          Por revisar · {reviews.length}
        </p>
        <ul className="grid gap-0.5">
          {reviews.map((review) => {
            const current = selected?.reviewItemId === review.reviewItemId;
            return (
              <li key={review.reviewItemId}>
                <button
                  type="button"
                  className="relative flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-body-sm text-ink-2 transition-colors hover:bg-surface-hover focus-visible:shadow-focus focus-visible:outline-none aria-[current=true]:bg-accent-tint aria-[current=true]:font-semibold aria-[current=true]:text-ink"
                  aria-current={current ? "true" : undefined}
                  onClick={() => setSelectedId(review.reviewItemId)}
                >
                  {current ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent"
                    />
                  ) : null}
                  <FileText
                    size={15}
                    aria-hidden="true"
                    className={
                      current ? "mt-0.5 shrink-0 text-accent" : "mt-0.5 shrink-0 text-ink-4"
                    }
                  />
                  <span className="min-w-0 break-all">{review.originalFilename}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {selected === undefined ? null : (
        <ReviewItem
          key={selected.reviewItemId}
          review={selected}
          customers={customers}
          sellers={sellers}
          suppliers={suppliers}
          accounts={accounts}
          admin={admin}
          link={link}
          discard={discard}
          create={create}
          reprocess={reprocess}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}

function ReviewItem({
  review,
  customers,
  sellers,
  suppliers,
  accounts,
  admin,
  link,
  discard,
  create,
  reprocess,
  onChanged,
}: {
  review: PendingReview;
  customers: readonly CatalogParty[];
  sellers: readonly CatalogSeller[];
  suppliers: readonly CatalogParty[];
  accounts: readonly CatalogAccount[];
  admin: boolean;
  link: (reviewItemId: string, input: LinkInput) => Promise<string>;
  discard: (reviewItemId: string, idempotencyKey: string) => Promise<string>;
  create: (reviewItemId: string, input: MovementInput) => Promise<string>;
  reprocess: (documentId: string, idempotencyKey: string) => Promise<string>;
  onChanged: () => void;
}) {
  const direction = detectedDirection(review);
  const suggestion = suggestedSubject(review.classification, admin);
  const [subjectType, setSubjectType] = useState<DocumentSubjectType>(
    direction === "issued" ? "sale" : direction === "received" ? "expense" : suggestion,
  );
  const [subjectId, setSubjectId] = useState("");
  const [linkCommand, setLinkCommand] = useState(newLinkCommand);
  const [discardKey, setDiscardKey] = useState(() => crypto.randomUUID());
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [message, setMessage] = useState<string | undefined>();
  const toast = useToast();
  const done = (success: string) => () => {
    toast(success);
    onChanged();
  };

  return (
    <section className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="min-w-0 rounded-2xl border border-line bg-surface shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-title-sm font-semibold break-all text-ink">
              {review.originalFilename}
            </h2>
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              <Badge tone="info" dot={false}>
                {CLASSIFICATION_LABEL[review.classification]}
              </Badge>
              <Badge dot={false}>
                {review.source === "ai_proposal" ? (
                  <>
                    <Sparkles size={11} aria-hidden="true" />
                    Propuesta de IA
                  </>
                ) : (
                  "Carga manual"
                )}
              </Badge>
              {review.duplicateOfDocumentId === null ? null : (
                <Badge tone="warning">Posible duplicado</Badge>
              )}
              {extractionLabel(review) === null ? null : (
                <Badge tone="warning">{extractionLabel(review)}</Badge>
              )}
            </p>
            {extractionSummary(review) === null ? null : (
              <p className="mt-2 text-body-sm text-ink-2 tabular-nums">
                {extractionSummary(review)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <a
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-body-sm font-semibold text-ink shadow-xs transition-colors hover:bg-surface-hover"
              href={`/documents/${review.documentId}/file`}
            >
              <Download size={15} aria-hidden="true" />
              Descargar
            </a>
            <Button
              variant="danger-ghost"
              size="sm"
              icon={Trash2}
              onClick={() => setConfirmDiscard(true)}
            >
              Descartar
            </Button>
          </div>
        </div>
        {review.extraction?.conflicts.some(
          (conflict) => conflict.code === "net_vat_total_mismatch",
        ) ? (
          <div className="px-5 pt-4">
            <Notice tone="warning">
              El neto más el IVA no cierran con el total. Revisá los importes antes de confirmar.
            </Notice>
          </div>
        ) : null}
        {review.extraction?.conflicts.some((conflict) => conflict.code === "ambiguous_party") ? (
          <div className="px-5 pt-4">
            <Notice tone="warning">
              Hay más de un tercero con esos CUIT. Elegí la contraparte a mano.
            </Notice>
          </div>
        ) : null}
        {canReprocess(review) ? (
          <div className="px-5 pt-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void reprocess(review.documentId, crypto.randomUUID()).then((outcome) => {
                  if (outcome === "ok") {
                    toast("Volvimos a encolar la extracción.");
                    onChanged();
                    return;
                  }
                  setMessage(
                    outcome === "forbidden"
                      ? "No tenés permiso para esa operación."
                      : "No pudimos reintentar la extracción.",
                  );
                });
              }}
            >
              Reintentar extracción
            </Button>
          </div>
        ) : null}
        <div className="p-4">
          <FilePreview documentId={review.documentId} filename={review.originalFilename} />
        </div>
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        title="¿Descartar este comprobante?"
        description={`“${review.originalFilename}” sale de la cola sin vincularse a ninguna operación.`}
        confirmLabel="Descartar comprobante"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          void discard(review.reviewItemId, discardKey).then((outcome) =>
            finish(outcome, setMessage, done("Comprobante descartado."), () =>
              setDiscardKey(crypto.randomUUID()),
            ),
          );
        }}
      />
      <div className="grid gap-4">
        {message === undefined ? null : <FormMessage>{message}</FormMessage>}
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault();
            if (subjectId.trim() === "") {
              setMessage("Revisá los datos.");
              return;
            }
            void link(review.reviewItemId, {
              idempotencyKey: linkCommand.idempotencyKey,
              linkId: linkCommand.linkId,
              subjectType,
              subjectId: subjectId.trim(),
            }).then((outcome) =>
              finish(outcome, setMessage, done("Comprobante vinculado."), () =>
                setLinkCommand(newLinkCommand()),
              ),
            );
          }}
        >
          <fieldset>
            <legend>Vincular</legend>
            <p className="hint -mt-2">
              La operación ya existe: el comprobante queda como respaldo.
            </p>
            <Select
              label="Operación existente"
              value={subjectType}
              options={SUBJECT_OPTIONS}
              onChange={(next) => {
                setSubjectType(next as DocumentSubjectType);
                setSubjectId("");
              }}
            />
            <SubjectPicker
              type={subjectType}
              value={subjectId}
              onChange={setSubjectId}
              loadOptions={loadSubjectOptions}
            />
            <FormFooter>
              <Button type="submit" icon={Link2}>
                Vincular
              </Button>
            </FormFooter>
          </fieldset>
        </form>
        <MovementForm
          admin={admin}
          initialKind={
            direction === "issued" && admin
              ? "sale"
              : direction === "received"
                ? "expense"
                : suggestion
          }
          customers={customers.filter((party) => party.status === "active")}
          sellers={sellers.filter((party) => party.status === "active")}
          suppliers={suppliers.filter((party) => party.status === "active")}
          accounts={accounts.filter(
            (account) =>
              account.status === "active" &&
              account.movesCash &&
              (account.kind === "bank" || account.kind === "cash"),
          )}
          extraction={review.extraction}
          submit={(input) => create(review.reviewItemId, input)}
          onSaved={done("Operación creada desde el comprobante.")}
        />
      </div>
    </section>
  );
}

function MovementForm({
  admin,
  initialKind,
  customers,
  sellers,
  suppliers,
  accounts,
  extraction,
  submit,
  onSaved,
}: {
  admin: boolean;
  initialKind: MovementKind;
  customers: readonly CatalogParty[];
  sellers: readonly CatalogSeller[];
  suppliers: readonly CatalogParty[];
  accounts: readonly CatalogAccount[];
  extraction: ReviewExtraction | null;
  submit: (input: MovementInput) => Promise<string>;
  onSaved: () => void;
}) {
  const fields = extraction?.status === "succeeded" ? extraction.fields : null;
  const suggested = extraction?.suggestedPartyId ?? "";
  const detectedDate = fields?.issueDate ?? "";
  const [kind, setKind] = useState<MovementKind>(initialKind);
  const [customerPartyId, setCustomerPartyId] = useState("");
  const [sellerPartyId, setSellerPartyId] = useState("");
  const [supplierPartyId, setSupplierPartyId] = useState("");
  const [financialAccountId, setFinancialAccountId] = useState("");
  const [description, setDescription] = useState(detectedDescription(fields));
  const [operationDate, setOperationDate] = useState(detectedDate);
  const [dueDate, setDueDate] = useState(detectedDate);
  const [expectedDate, setExpectedDate] = useState(detectedDate);
  const [amount, setAmount] = useState(
    minorToInput(fields?.netAmountMinor ?? fields?.totalAmountMinor ?? null),
  );
  const [netAmount, setNetAmount] = useState(minorToInput(fields?.netAmountMinor ?? null));
  const [vatAmount, setVatAmount] = useState(minorToInput(fields?.vatAmountMinor ?? null));
  const [command, setCommand] = useState(newMovementCommand);
  const [message, setMessage] = useState<string | undefined>();
  const sale = kind === "sale" || kind === "sale_proposal";
  const expense = kind === "expense";
  const money = kind === "collection" || kind === "payment";
  const invoiceA = fields?.voucherType === "A" && netAmount !== "" && vatAmount !== "";

  useEffect(() => {
    if (customerPartyId === "" && customers.some((party) => party.partyId === suggested)) {
      setCustomerPartyId(suggested);
    }
    if (supplierPartyId === "" && suppliers.some((party) => party.partyId === suggested)) {
      setSupplierPartyId(suggested);
    }
  }, [customerPartyId, customers, suggested, supplierPartyId, suppliers]);

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const minor = parseArsToMinor(amount);
        if (
          operationDate === "" ||
          minor === undefined ||
          (sale &&
            (customerPartyId === "" ||
              sellerPartyId === "" ||
              description.trim() === "" ||
              dueDate === "" ||
              expectedDate === "")) ||
          (expense &&
            (supplierPartyId === "" ||
              description.trim() === "" ||
              dueDate === "" ||
              expectedDate === "")) ||
          (money &&
            (financialAccountId === "" ||
              (kind === "collection" ? customerPartyId === "" : supplierPartyId === "")))
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        void submit({
          idempotencyKey: command.idempotencyKey,
          kind,
          ...(kind === "sale_proposal" ? {} : { linkId: command.linkId }),
          subjectId: command.subjectId,
          customerPartyId,
          sellerPartyId,
          supplierPartyId,
          financialAccountId,
          description: description.trim(),
          operationDate,
          dueDate,
          expectedDate,
          amountMinor: minor,
          netAmountMinor: expense && invoiceA ? (parseArsToMinor(netAmount) ?? minor) : minor,
          vatAmountMinor:
            expense && invoiceA ? parseArsToMinor(vatAmount, { allowZero: true }) : undefined,
          invoiceKind: expense && invoiceA ? "A" : "C",
        }).then((outcome) =>
          finish(outcome, setMessage, () => {
            setCommand(newMovementCommand());
            onSaved();
          }),
        );
      }}
    >
      <fieldset>
        <legend>Crear desde el comprobante</legend>
        <p className="hint -mt-2">La operación todavía no existe: se crea y queda vinculada.</p>
        {fields?.direction === "issued" ? <Badge tone="info">Venta detectada</Badge> : null}
        {fields?.direction === "received" ? <Badge tone="info">Gasto detectado</Badge> : null}
        <Select
          label="Operación"
          value={kind}
          options={[
            ...(admin ? [{ value: "sale_proposal", label: "Venta en borrador" }] : []),
            ...(admin ? [{ value: "sale", label: "Venta confirmada" }] : []),
            { value: "expense", label: "Gasto" },
            ...(admin ? [{ value: "collection", label: "Cobro" }] : []),
            { value: "payment", label: "Pago" },
          ]}
          onChange={(next) => setKind(next as MovementKind)}
        />
        {sale || kind === "collection" ? (
          <Select
            label="Cliente"
            placeholder="Elegí un cliente"
            value={customerPartyId}
            searchable={customers.length > 5}
            searchPlaceholder="Buscar cliente…"
            emptyMessage="No hay clientes activos."
            options={customers.map((party) => ({ value: party.partyId, label: party.displayName }))}
            onChange={setCustomerPartyId}
          />
        ) : null}
        {sale ? (
          <Select
            label="Vendedor"
            placeholder="Elegí un vendedor"
            value={sellerPartyId}
            searchable={sellers.length > 5}
            emptyMessage="No hay vendedores activos."
            options={sellers.map((party) => ({ value: party.partyId, label: party.displayName }))}
            onChange={setSellerPartyId}
          />
        ) : null}
        {expense || kind === "payment" ? (
          <Select
            label="Proveedor"
            placeholder="Elegí un proveedor"
            value={supplierPartyId}
            searchable={suppliers.length > 5}
            searchPlaceholder="Buscar proveedor…"
            emptyMessage="No hay proveedores activos."
            options={suppliers.map((party) => ({ value: party.partyId, label: party.displayName }))}
            onChange={setSupplierPartyId}
          />
        ) : null}
        {money ? (
          <Select
            label="Cuenta"
            placeholder="Elegí una cuenta"
            value={financialAccountId}
            emptyMessage="No hay cuentas de banco o efectivo activas."
            options={accounts.map((account) => ({
              value: account.accountId,
              label: account.name,
              description: account.kind === "bank" ? "Banco" : "Efectivo",
            }))}
            onChange={setFinancialAccountId}
          />
        ) : null}
        {sale || expense ? (
          <TextInput
            label="Descripción"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        ) : null}
        <FormGrid>
          <DateInput
            label="Fecha"
            value={operationDate}
            onChange={(event) => setOperationDate(event.target.value)}
          />
          <MoneyInput
            label="Importe"
            value={amount}
            placeholder="0,00"
            onChange={(event) => setAmount(event.target.value)}
          />
        </FormGrid>
        {expense && invoiceA ? (
          <FormGrid>
            <MoneyInput
              label="Neto"
              value={netAmount}
              onChange={(event) => setNetAmount(event.target.value)}
            />
            <MoneyInput
              label="IVA"
              value={vatAmount}
              onChange={(event) => setVatAmount(event.target.value)}
            />
          </FormGrid>
        ) : null}
        {fields?.vatAmountMinor !== null && fields?.vatAmountMinor !== undefined && sale ? (
          <p className="hint tabular-nums">
            IVA detectado {formatArsMinor(fields.vatAmountMinor)}
            {fields.totalAmountMinor === null
              ? ""
              : ` · total ${formatArsMinor(fields.totalAmountMinor)}`}
            . El importe de la venta es el neto.
          </p>
        ) : null}
        {sale || expense ? (
          <FormGrid>
            <DateInput
              label="Vencimiento"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
            <DateInput
              label="Fecha esperada"
              value={expectedDate}
              onChange={(event) => setExpectedDate(event.target.value)}
            />
          </FormGrid>
        ) : null}
        {kind === "sale_proposal" ? (
          <p className="hint">
            El borrador no es una venta. El comprobante sigue en la cola hasta vincularlo a la venta
            confirmada.
          </p>
        ) : null}
        <FormFooter message={message}>
          <Button type="submit">Crear y vincular</Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function extractionLabel(review: PendingReview): string | null {
  const extraction = review.extraction;
  if (review.processingStatus === "processing") {
    return "Procesando…";
  }
  if (review.processingStatus === "received") {
    return "En cola";
  }
  if (review.processingStatus === "failed" || extraction?.status === "failed") {
    return "La extracción falló";
  }
  if (extraction?.status === "skipped") {
    return "Sin extracción automática";
  }
  if (extraction?.extractorKind === "afip_pdf_local" && extraction.status === "succeeded") {
    return "PDF AFIP detectado";
  }
  if (
    extraction?.extractorKind === "openai_compatible" &&
    extraction.status === "succeeded" &&
    review.source !== "ai_proposal"
  ) {
    return "Propuesta de IA";
  }
  return null;
}

function extractionSummary(review: PendingReview): string | null {
  const fields = review.extraction?.status === "succeeded" ? review.extraction.fields : null;
  if (fields === null) {
    return null;
  }
  const parts = [
    fields.voucherType === null ? null : `Comprobante ${fields.voucherType}`,
    fields.pointOfSale !== null && fields.voucherNumber !== null
      ? `${fields.pointOfSale}-${fields.voucherNumber}`
      : fields.voucherNumber,
    fields.issuerName,
    fields.totalAmountMinor === null ? null : formatArsMinor(fields.totalAmountMinor),
    fields.issueDate === null ? null : fields.issueDate.split("-").reverse().join("/"),
  ].filter((part): part is string => part !== null && part !== "");
  return parts.length === 0 ? null : parts.join(" · ");
}

function canReprocess(review: PendingReview): boolean {
  return (
    review.processingStatus === "failed" ||
    review.extraction?.status === "failed" ||
    review.extraction?.status === "skipped"
  );
}

function detectedDescription(fields: ReviewExtraction["fields"] | null): string {
  if (fields === null) {
    return "";
  }
  if (fields.concept !== null && fields.concept.trim() !== "") {
    return fields.concept.trim();
  }
  if (fields.voucherType !== null && fields.voucherNumber !== null) {
    const point = fields.pointOfSale === null ? "" : `${fields.pointOfSale}-`;
    return `Comprobante ${fields.voucherType} ${point}${fields.voucherNumber}`.trim();
  }
  return "";
}

function minorToInput(minor: string | null): string {
  if (minor === null || !/^\d+$/.test(minor)) {
    return "";
  }
  const value = BigInt(minor);
  const whole = (value / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = (value % 100n).toString().padStart(2, "0");
  return `${whole},${cents}`;
}

function finish(
  outcome: string,
  setMessage: (value: string | undefined) => void,
  onSaved: () => void,
  reset?: () => void,
): void {
  if (outcome === "ok") {
    setMessage("Listo.");
    reset?.();
    onSaved();
    return;
  }
  if (outcome === "invalid") {
    setMessage("Revisá los datos.");
    return;
  }
  if (outcome === "forbidden") {
    setMessage("No tenés permiso para esa operación.");
    return;
  }
  setMessage("No pudimos guardar la operación.");
}

function newLinkCommand(): { linkId: string; idempotencyKey: string } {
  return { linkId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}

function newMovementCommand(): { subjectId: string; linkId: string; idempotencyKey: string } {
  return {
    subjectId: crypto.randomUUID(),
    linkId: crypto.randomUUID(),
    idempotencyKey: crypto.randomUUID(),
  };
}
