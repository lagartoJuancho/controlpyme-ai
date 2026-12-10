import { useState } from "react";
import type { CatalogParty, CatalogSeller, LoadResult } from "../catalog/types.js";
import { loadMessage } from "../catalog/messages.js";
import { formatArsMinor } from "../money/format-ars.js";
import { parseArsToMinor } from "../money/parse-ars.js";
import type { SalesOutcome } from "./load.js";
import type {
  ProposalCorrectionInput,
  ProposalInput,
  ProposalResolutionInput,
  SaleProposalRow,
} from "./types.js";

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
  hideCreateForm = false,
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
  hideCreateForm?: boolean;
}) {
  const lockedSeller = role === "SELLER" ? sellerPartyId : undefined;
  return (
    <section>
      {hideCreateForm ? null : (
        <ProposalForm
          legend="Cargar venta"
          customers={customers}
          sellers={sellers}
          lockedSellerId={lockedSeller}
          submit={submitProposal}
          onSaved={onSaved}
          success="Venta cargada. Queda pendiente hasta que un administrador la confirme."
          note="Cargar la venta no calcula el IVA ni abre una cuenta por cobrar."
        />
      )}
      <h2>Borradores pendientes</h2>
      {proposals === undefined ? null : proposals.status === "ok" ? (
        proposals.data.length === 0 ? (
          <p>No hay borradores pendientes.</p>
        ) : (
          <ul>
            {proposals.data.map((proposal) => (
              <li key={proposal.proposalId}>
                <p>
                  {proposal.description} · {formatArsMinor(proposal.netAmountMinor)} · versión{" "}
                  {proposal.currentVersion}
                </p>
                {role === "ADMIN" ? (
                  <>
                    <ProposalForm
                      legend="Corregir borrador"
                      customers={customers}
                      sellers={sellers}
                      initial={proposal}
                      submit={(input) =>
                        correctProposal({
                          ...input,
                          proposalId: proposal.proposalId,
                          expectedVersion: proposal.currentVersion,
                        })
                      }
                      onSaved={onSaved}
                      success="Borrador corregido. La versión anterior queda guardada."
                    />
                    <ResolutionButtons
                      proposal={proposal}
                      confirmProposal={confirmProposal}
                      rejectProposal={rejectProposal}
                      onSaved={onSaved}
                    />
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : (
        <p>{loadMessage(proposals)}</p>
      )}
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
  onSaved: () => void;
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

  return (
    <form
      className="catalog-form"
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
            onSaved();
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>{legend}</legend>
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
          <p>
            Vendedor:{" "}
            {sellers.find((party) => party.partyId === lockedSellerId)?.displayName ?? "Tu usuario"}
          </p>
        )}
        <label>
          Descripción
          <input value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={saleDate}
            onChange={(event) => setSaleDate(event.target.value)}
          />
        </label>
        <label>
          Vencimiento
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label>
          Fecha de caja
          <input
            type="date"
            value={expectedCashDate}
            onChange={(event) => setExpectedCashDate(event.target.value)}
          />
        </label>
        <label>
          Moneda
          <input
            value={currency}
            maxLength={3}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
          />
        </label>
        <label>
          Neto
          <input value={net} inputMode="decimal" onChange={(event) => setNet(event.target.value)} />
        </label>
        {note === undefined ? null : <p className="catalog-note">{note}</p>}
        <button type="submit" disabled={pending}>
          {legend}
        </button>
        {message === undefined ? null : <p className="catalog-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function ResolutionButtons({
  proposal,
  confirmProposal,
  rejectProposal,
  onSaved,
}: {
  proposal: SaleProposalRow;
  confirmProposal: (input: ProposalResolutionInput) => Promise<SalesOutcome>;
  rejectProposal: (input: ProposalResolutionInput) => Promise<SalesOutcome>;
  onSaved: () => void;
}) {
  const [confirmCommand] = useState(newCommand);
  const [rejectCommand] = useState(newCommand);
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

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
        onSaved();
        return;
      }
      setMessage(outcomeMessage(outcome));
    });
  }

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(
            confirmCommand,
            confirmProposal,
            "Borrador confirmado. El IVA y la cuenta por cobrar se calculan ahora, sin emitir factura.",
          )
        }
      >
        Confirmar borrador
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(rejectCommand, rejectProposal, "Borrador rechazado. No se generó una venta.")
        }
      >
        Rechazar borrador
      </button>
      {message === undefined ? null : <p className="catalog-message">{message}</p>}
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
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label === "Cliente" ? "Elegí un cliente" : "Elegí un vendedor"}</option>
        {parties.map((party) => (
          <option key={party.partyId} value={party.partyId}>
            {party.displayName}
          </option>
        ))}
      </select>
    </label>
  );
}

function outcomeMessage(outcome: Exclude<SalesOutcome, "ok">): string {
  if (outcome === "invalid") {
    return "Revisá los datos.";
  }
  if (outcome === "conflict") {
    return "Esa clave ya se usó con otros datos.";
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
