import { useEffect, useState } from "react";
import type { CatalogAccount, CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import { Badge, Button, Card, EmptyState, Notice, PageHeader } from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import { FilePreview } from "./FilePreview.js";
import { SubjectPicker } from "./SubjectPicker.js";
import { loadSubjectOptions, suggestedSubject } from "./subjects.js";
import {
  createMovement,
  discardReview,
  linkReview,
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
} from "./types.js";

const CLASSIFICATION_LABEL = {
  invoice: "Factura",
  transfer_receipt: "Transferencia",
  ticket: "Ticket",
} as const;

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
  embedded = false,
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
      {embedded ? null : (
        <PageHeader
          title="Revisión"
          description="Comprobantes pendientes de vincular, descartar o convertir en una operación."
        />
      )}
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
    return <EmptyState title="No hay comprobantes pendientes." />;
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
  onChanged: () => void;
}) {
  const [selectedId, setSelectedId] = useState(reviews[0]?.reviewItemId);
  const selected = reviews.find((review) => review.reviewItemId === selectedId) ?? reviews[0];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <ul className="rounded-2xl border border-[#E5E0D8] bg-white p-2">
        {reviews.map((review) => (
          <li key={review.reviewItemId}>
            <button
              type="button"
              className="w-full rounded-lg px-2 py-2 text-left text-sm break-all hover:bg-[#F6F6FF] aria-[current=true]:bg-[#EBEAFF] aria-[current=true]:font-semibold"
              aria-current={selected?.reviewItemId === review.reviewItemId ? "true" : undefined}
              onClick={() => setSelectedId(review.reviewItemId)}
            >
              {review.originalFilename}
            </button>
          </li>
        ))}
      </ul>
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
  onChanged: () => void;
}) {
  const suggestion = suggestedSubject(review.classification, admin);
  const [subjectType, setSubjectType] = useState<DocumentSubjectType>(suggestion);
  const [subjectId, setSubjectId] = useState("");
  const [linkCommand, setLinkCommand] = useState(newLinkCommand);
  const [discardKey, setDiscardKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState<string | undefined>();
  const toast = useToast();
  const done = (success: string) => () => {
    toast(success);
    onChanged();
  };

  return (
    <section className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Card>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold break-all">{review.originalFilename}</h2>
            <p className="mt-1 flex flex-wrap gap-1.5">
              <Badge tone="info">{CLASSIFICATION_LABEL[review.classification]}</Badge>
              <Badge>{review.source === "ai_proposal" ? "Propuesta de IA" : "Carga manual"}</Badge>
              {review.duplicateOfDocumentId === null ? null : (
                <Badge tone="warning">Posible duplicado</Badge>
              )}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <a
              className="text-sm font-semibold text-[#5B44DA]"
              href={`/documents/${review.documentId}/file`}
            >
              Descargar
            </a>
            <Button
              variant="danger"
              onClick={() => {
                void discard(review.reviewItemId, discardKey).then((outcome) =>
                  finish(outcome, setMessage, done("Comprobante descartado."), () =>
                    setDiscardKey(crypto.randomUUID()),
                  ),
                );
              }}
            >
              Descartar
            </Button>
          </div>
        </div>
        <FilePreview documentId={review.documentId} filename={review.originalFilename} />
      </Card>
      <div className="grid gap-4">
        {message === undefined ? null : <p className="form-message">{message}</p>}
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
            <label>
              Operación existente
              <select
                value={subjectType}
                onChange={(event) => {
                  setSubjectType(event.target.value as DocumentSubjectType);
                  setSubjectId("");
                }}
              >
                <option value="sale">Venta</option>
                <option value="expense">Gasto</option>
                <option value="collection">Cobro</option>
                <option value="payment">Pago de gasto</option>
                <option value="commission_payment">Pago de comisión</option>
              </select>
            </label>
            <SubjectPicker
              type={subjectType}
              value={subjectId}
              onChange={setSubjectId}
              loadOptions={loadSubjectOptions}
            />
            <Button type="submit">Vincular</Button>
          </fieldset>
        </form>
        <MovementForm
          admin={admin}
          initialKind={suggestion}
          customers={customers.filter((party) => party.status === "active")}
          sellers={sellers.filter((party) => party.status === "active")}
          suppliers={suppliers.filter((party) => party.status === "active")}
          accounts={accounts.filter(
            (account) =>
              account.status === "active" &&
              account.movesCash &&
              (account.kind === "bank" || account.kind === "cash"),
          )}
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
  submit,
  onSaved,
}: {
  admin: boolean;
  initialKind: MovementKind;
  customers: readonly CatalogParty[];
  sellers: readonly CatalogSeller[];
  suppliers: readonly CatalogParty[];
  accounts: readonly CatalogAccount[];
  submit: (input: MovementInput) => Promise<string>;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<MovementKind>(initialKind);
  const [customerPartyId, setCustomerPartyId] = useState("");
  const [sellerPartyId, setSellerPartyId] = useState("");
  const [supplierPartyId, setSupplierPartyId] = useState("");
  const [financialAccountId, setFinancialAccountId] = useState("");
  const [description, setDescription] = useState("");
  const [operationDate, setOperationDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [amount, setAmount] = useState("");
  const [command, setCommand] = useState(newMovementCommand);
  const [message, setMessage] = useState<string | undefined>();
  const sale = kind === "sale" || kind === "sale_proposal";
  const expense = kind === "expense";
  const money = kind === "collection" || kind === "payment";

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
          netAmountMinor: minor,
          invoiceKind: "C",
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
        <label>
          Operación
          <select value={kind} onChange={(event) => setKind(event.target.value as MovementKind)}>
            {admin ? <option value="sale_proposal">Venta en borrador</option> : null}
            {admin ? <option value="sale">Venta confirmada</option> : null}
            <option value="expense">Gasto</option>
            {admin ? <option value="collection">Cobro</option> : null}
            <option value="payment">Pago</option>
          </select>
        </label>
        {sale || kind === "collection" ? (
          <label>
            Cliente
            <select
              value={customerPartyId}
              onChange={(event) => setCustomerPartyId(event.target.value)}
            >
              <option value="">Elegí un cliente</option>
              {customers.map((party) => (
                <option key={party.partyId} value={party.partyId}>
                  {party.displayName}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {sale ? (
          <label>
            Vendedor
            <select
              value={sellerPartyId}
              onChange={(event) => setSellerPartyId(event.target.value)}
            >
              <option value="">Elegí un vendedor</option>
              {sellers.map((party) => (
                <option key={party.partyId} value={party.partyId}>
                  {party.displayName}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {expense || kind === "payment" ? (
          <label>
            Proveedor
            <select
              value={supplierPartyId}
              onChange={(event) => setSupplierPartyId(event.target.value)}
            >
              <option value="">Elegí un proveedor</option>
              {suppliers.map((party) => (
                <option key={party.partyId} value={party.partyId}>
                  {party.displayName}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {money ? (
          <label>
            Cuenta
            <select
              value={financialAccountId}
              onChange={(event) => setFinancialAccountId(event.target.value)}
            >
              <option value="">Elegí una cuenta</option>
              {accounts.map((account) => (
                <option key={account.accountId} value={account.accountId}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {sale || expense ? (
          <label>
            Descripción
            <input value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
        ) : null}
        <label>
          Fecha
          <input
            type="date"
            value={operationDate}
            onChange={(event) => setOperationDate(event.target.value)}
          />
        </label>
        {sale || expense ? (
          <>
            <label>
              Vencimiento
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </label>
            <label>
              Fecha esperada
              <input
                type="date"
                value={expectedDate}
                onChange={(event) => setExpectedDate(event.target.value)}
              />
            </label>
          </>
        ) : null}
        <label>
          Importe
          <input value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <Button type="submit">Crear y vincular</Button>
        {kind === "sale_proposal" ? (
          <p className="hint">
            El borrador no es una venta. El comprobante sigue en la cola hasta vincularlo a la venta
            confirmada.
          </p>
        ) : null}
        {message === undefined ? null : <p className="form-message">{message}</p>}
      </fieldset>
    </form>
  );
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
