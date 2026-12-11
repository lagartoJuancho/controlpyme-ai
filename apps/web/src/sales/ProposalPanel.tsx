import { Check, FileClock, Pencil, Trash2, UserRound } from "lucide-react";
import { useState } from "react";
import type { CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import { loadMessage } from "../catalog/messages.js";
import {
  Badge,
  Breakdown,
  Button,
  ConfirmDialog,
  CurrencyField,
  DateInput,
  Drawer,
  EmptyState,
  FormFooter,
  FormGrid,
  FormMessage,
  FormSection,
  IconButton,
  MoneyInput,
  Notice,
  RowActions,
  SectionHeader,
  Select,
  TextInput,
} from "../components/ui/index.js";
import { useToast } from "../components/ui/toast.js";
import { formatDay } from "../dashboard/range.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import type { SalesOutcome } from "./load.js";
import type {
  ProposalCorrectionInput,
  ProposalInput,
  ProposalResolutionInput,
  SaleProposalRow,
} from "./types.js";
import { saleBreakdown } from "./vat.js";

export function ProposalPanel({
  role,
  sellerPartyId,
  proposals,
  customers,
  sellers,
  submitProposal,
  correctProposal,
  confirmProposal,
  rejectProposal,
  onSaved,
  onCreated,
  hideCreateForm = false,
  hideList = false,
}: {
  role: "ADMIN" | "SELLER";
  sellerPartyId?: string;
  proposals: LoadResult<SaleProposalRow[]> | undefined;
  customers: CatalogParty[];
  sellers: CatalogSeller[];
  submitProposal: (input: ProposalInput) => Promise<SalesOutcome>;
  correctProposal: (input: ProposalCorrectionInput) => Promise<SalesOutcome>;
  confirmProposal: (input: ProposalResolutionInput) => Promise<SalesOutcome>;
  rejectProposal: (input: ProposalResolutionInput) => Promise<SalesOutcome>;
  onSaved: () => void;
  /** Called after a new draft is saved, instead of onSaved. */
  onCreated?: (message: string) => void;
  hideCreateForm?: boolean;
  hideList?: boolean;
}) {
  const lockedSeller = role === "SELLER" ? sellerPartyId : undefined;
  const [editingId, setEditingId] = useState<string | null>(null);
  const toast = useToast();
  const editing =
    proposals?.status === "ok"
      ? proposals.data.find((proposal) => proposal.proposalId === editingId)
      : undefined;
  const customerName = new Map(customers.map((party) => [party.partyId, party.displayName]));
  const sellerName = new Map(sellers.map((party) => [party.partyId, party.displayName]));

  return (
    <section className="grid gap-4">
      {hideCreateForm ? null : (
        <ProposalForm
          legend="Cargar venta"
          customers={customers}
          sellers={sellers}
          {...(lockedSeller === undefined ? {} : { lockedSellerId: lockedSeller })}
          submit={submitProposal}
          onSaved={onCreated ?? onSaved}
          success="Venta cargada. Queda pendiente hasta que un administrador la confirme."
          note="Cargar la venta no calcula el IVA ni abre una cuenta por cobrar."
        />
      )}
      {hideList ? null : (
        <div>
          <SectionHeader
            title="Borradores pendientes"
            description="Ventas cargadas por vendedores. No calculan IVA ni abren cuenta por cobrar hasta confirmarlas."
          />
          {proposals === undefined ? (
            <Notice>Cargando borradores…</Notice>
          ) : proposals.status !== "ok" ? (
            <Notice>{loadMessage(proposals)}</Notice>
          ) : proposals.data.length === 0 ? (
            <EmptyState
              icon={FileClock}
              title="No hay borradores pendientes."
              detail="Cuando un vendedor cargue una venta, la vas a ver acá para confirmarla."
            />
          ) : (
            <ul className="grid gap-3">
              {proposals.data.map((proposal) => (
                <li
                  key={proposal.proposalId}
                  className="rounded-2xl border border-line bg-surface shadow-xs transition-shadow hover:shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-body font-semibold text-ink">{proposal.description}</p>
                        <Badge tone="neutral">Borrador · v{proposal.currentVersion}</Badge>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-body-sm text-ink-3">
                        <span className="inline-flex items-center gap-1">
                          <UserRound size={13} aria-hidden="true" />
                          {customerName.get(proposal.customerPartyId) ?? "Cliente"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{sellerName.get(proposal.sellerPartyId) ?? "Vendedor"}</span>
                        <span aria-hidden="true">·</span>
                        <span className="amount">
                          {formatDay(proposal.saleDate)} · vence {formatDay(proposal.dueDate)}
                        </span>
                      </p>
                    </div>
                    <p className="text-right">
                      <span className="amount block text-title font-semibold whitespace-nowrap text-ink">
                        {formatArsMinor(proposal.netAmountMinor)}
                      </span>
                      <span className="text-micro text-ink-3 uppercase">Neto, sin IVA</span>
                    </p>
                  </div>
                  {role === "ADMIN" ? (
                    <ResolutionButtons
                      key={`${proposal.proposalId}:${proposal.currentVersion}`}
                      proposal={proposal}
                      confirmProposal={confirmProposal}
                      rejectProposal={rejectProposal}
                      onEdit={() => setEditingId(proposal.proposalId)}
                      onSaved={(message) => {
                        toast(message);
                        onSaved();
                      }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Drawer
        open={editing !== undefined}
        title="Editar borrador"
        description="La versión anterior queda guardada."
        onClose={() => setEditingId(null)}
      >
        {editing === undefined ? null : (
          <ProposalForm
            key={editing.proposalId}
            legend="Corregir borrador"
            customers={customers}
            sellers={sellers}
            initial={editing}
            submit={(input) =>
              correctProposal({
                ...input,
                proposalId: editing.proposalId,
                expectedVersion: editing.currentVersion,
              })
            }
            onSaved={(message) => {
              setEditingId(null);
              toast(message);
              onSaved();
            }}
            success="Borrador corregido. La versión anterior queda guardada."
          />
        )}
      </Drawer>
    </section>
  );
}

function ProposalForm({
  legend,
  customers,
  sellers,
  lockedSellerId,
  initial,
  submit,
  onSaved,
  success,
  note,
}: {
  legend: string;
  customers: CatalogParty[];
  sellers: CatalogSeller[];
  lockedSellerId?: string;
  initial?: SaleProposalRow;
  submit: (input: ProposalInput) => Promise<SalesOutcome>;
  onSaved: (message: string) => void;
  success: string;
  note?: string;
}) {
  const [customerPartyId, setCustomerPartyId] = useState(initial?.customerPartyId ?? "");
  const [sellerPartyId, setSellerPartyId] = useState(
    lockedSellerId ?? initial?.sellerPartyId ?? "",
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [saleDate, setSaleDate] = useState(initial?.saleDate ?? today());
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? today());
  const [expectedCashDate, setExpectedCashDate] = useState(initial?.expectedCashDate ?? today());
  const [currency, setCurrency] = useState(initial?.currency ?? "ARS");
  const [net, setNet] = useState(
    initial === undefined ? "" : formatArsMinor(initial.netAmountMinor).replace("$ ", ""),
  );
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = [
    customerPartyId,
    sellerPartyId,
    description,
    saleDate,
    dueDate,
    expectedCashDate,
    currency,
    net,
  ].join("\n");
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }
  const netPreview = parseArsToMinor(net);

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const netAmountMinor = parseArsToMinor(net);
        if (
          pending ||
          customerPartyId === "" ||
          sellerPartyId === "" ||
          description.trim() === "" ||
          netAmountMinor === undefined
        ) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          proposalId: command.id,
          idempotencyKey: command.idempotencyKey,
          customerPartyId,
          sellerPartyId,
          description: description.trim(),
          saleDate,
          dueDate,
          expectedCashDate,
          currency: currency.trim().toUpperCase(),
          netAmountMinor,
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            if (initial === undefined) {
              setCustomerPartyId("");
              if (lockedSellerId === undefined) {
                setSellerPartyId("");
              }
              setDescription("");
              setNet("");
            }
            setMessage(success);
            onSaved(success);
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>{legend}</legend>
        <FormSection title="Operación">
          <PartySelect
            label="Cliente"
            value={customerPartyId}
            parties={customers}
            onChange={setCustomerPartyId}
          />
          {lockedSellerId === undefined ? (
            <PartySelect
              label="Vendedor"
              value={sellerPartyId}
              parties={sellers}
              onChange={setSellerPartyId}
            />
          ) : (
            <p className="text-body-sm text-ink-2">
              Vendedor:{" "}
              {sellers.find((party) => party.partyId === lockedSellerId)?.displayName ??
                "Tu usuario"}
            </p>
          )}
          <TextInput
            label="Descripción"
            value={description}
            placeholder="Qué se vendió"
            onChange={(event) => setDescription(event.target.value)}
          />
        </FormSection>
        <FormSection title="Fechas">
          <FormGrid>
            <DateInput
              label="Fecha"
              value={saleDate}
              onChange={(event) => setSaleDate(event.target.value)}
            />
            <DateInput
              label="Vencimiento"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </FormGrid>
          <DateInput
            label="Fecha estimada de cobro"
            value={expectedCashDate}
            onChange={(event) => setExpectedCashDate(event.target.value)}
          />
        </FormSection>
        <FormSection title="Importe">
          <CurrencyField value={currency} onChange={setCurrency} />
          <MoneyInput
            label="Neto"
            currency={currency}
            value={net}
            placeholder="0,00"
            onChange={(event) => setNet(event.target.value)}
          />
        </FormSection>
        {note === undefined ? null : <p className="hint">{note}</p>}
        <FormFooter
          summary={netPreview === undefined ? null : <Breakdown rows={saleBreakdown(netPreview)} />}
          message={message}
        >
          <Button type="submit" pending={pending}>
            {legend}
          </Button>
        </FormFooter>
      </fieldset>
    </form>
  );
}

function ResolutionButtons({
  proposal,
  confirmProposal,
  rejectProposal,
  onEdit,
  onSaved,
}: {
  proposal: SaleProposalRow;
  confirmProposal: (input: ProposalResolutionInput) => Promise<SalesOutcome>;
  rejectProposal: (input: ProposalResolutionInput) => Promise<SalesOutcome>;
  onEdit: () => void;
  onSaved: (message: string) => void;
}) {
  const [confirmCommand] = useState(newCommand);
  const [rejectCommand] = useState(newCommand);
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [confirmingReject, setConfirmingReject] = useState(false);

  function run(
    command: { idempotencyKey: string },
    action: (input: ProposalResolutionInput) => Promise<SalesOutcome>,
    success: string,
  ) {
    if (pending) {
      return;
    }
    setPending(true);
    setMessage(undefined);
    void action({
      proposalId: proposal.proposalId,
      idempotencyKey: command.idempotencyKey,
      expectedVersion: proposal.currentVersion,
    }).then((outcome) => {
      setPending(false);
      if (outcome === "ok") {
        setMessage(success);
        onSaved(success);
        return;
      }
      setMessage(outcomeMessage(outcome));
    });
  }

  return (
    <div className="grid gap-2 border-t border-line-soft bg-surface-sunken px-5 py-2.5 sm:rounded-b-2xl">
      <div className="flex items-center justify-between gap-3">
        <p className="text-caption text-ink-3">Confirmar abre la cuenta por cobrar.</p>
        <RowActions>
          <IconButton
            label="Confirmar"
            icon={Check}
            tone="primary"
            disabled={pending}
            onClick={() =>
              run(
                confirmCommand,
                confirmProposal,
                "Borrador confirmado. El IVA y la cuenta por cobrar se calculan ahora, sin emitir factura.",
              )
            }
          />
          <IconButton label="Editar" icon={Pencil} disabled={pending} onClick={onEdit} />
          <IconButton
            label="Eliminar"
            icon={Trash2}
            tone="danger"
            disabled={pending}
            onClick={() => setConfirmingReject(true)}
          />
        </RowActions>
      </div>
      {message === undefined ? null : <FormMessage>{message}</FormMessage>}
      <ConfirmDialog
        open={confirmingReject}
        title="¿Eliminar este borrador?"
        description={`“${proposal.description}” se rechaza y no genera una venta. El vendedor puede cargarlo de nuevo.`}
        confirmLabel="Eliminar borrador"
        pending={pending}
        onCancel={() => setConfirmingReject(false)}
        onConfirm={() => {
          setConfirmingReject(false);
          run(rejectCommand, rejectProposal, "Borrador rechazado. No se generó una venta.");
        }}
      />
    </div>
  );
}

function PartySelect({
  label,
  value,
  parties,
  onChange,
}: {
  label: string;
  value: string;
  parties: Array<{ partyId: string; displayName: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      label={label}
      placeholder={label === "Cliente" ? "Elegí un cliente" : "Elegí un vendedor"}
      value={value}
      searchable={parties.length > 5}
      searchPlaceholder={label === "Cliente" ? "Buscar cliente…" : "Buscar vendedor…"}
      emptyMessage={label === "Cliente" ? "No hay clientes activos." : "No hay vendedores activos."}
      options={parties.map((party) => ({ value: party.partyId, label: party.displayName }))}
      onChange={onChange}
    />
  );
}

function outcomeMessage(outcome: Exclude<SalesOutcome, "ok">): string {
  if (outcome === "invalid") {
    return "Revisá los datos.";
  }
  if (outcome === "conflict") {
    return "Esa clave ya se usó con otros datos.";
  }
  if (outcome === "locked") {
    return "La venta ya tiene cobros o cheques y no se puede modificar.";
  }
  if (outcome === "forbidden") {
    return "No tenés permiso para cargar esto.";
  }
  return "No pudimos guardar.";
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function newCommand(): { id: string; idempotencyKey: string } {
  return { id: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}
