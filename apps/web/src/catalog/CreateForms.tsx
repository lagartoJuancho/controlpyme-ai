import { useState } from "react";
import { Button, CurrencyField } from "../components/ui/index.js";
import type { CreateOutcome } from "./load.js";

type PartyRole = "customer" | "seller" | "supplier";

interface PartyCreateFormProps {
  legend: string;
  submitLabel: string;
  role: PartyRole;
  submit: (input: {
    partyId: string;
    idempotencyKey: string;
    displayName: string;
    taxId?: string;
    customer: boolean;
    seller: boolean;
    supplier: boolean;
  }) => Promise<CreateOutcome>;
  onSaved: (message: string) => void;
}

export function PartyCreateForm({
  legend,
  submitLabel,
  role,
  submit,
  onSaved,
}: PartyCreateFormProps) {
  const [displayName, setDisplayName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const currentSignature = `${displayName}\n${taxId}`;
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || displayName.trim() === "") {
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          partyId: command.partyId,
          idempotencyKey: command.idempotencyKey,
          displayName: displayName.trim(),
          ...(taxId.trim() === "" ? {} : { taxId: taxId.trim() }),
          customer: role === "customer",
          seller: role === "seller",
          supplier: role === "supplier",
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setDisplayName("");
            setTaxId("");
            setMessage("Guardado. Si lo reenviás igual, no se duplica.");
            onSaved("Guardado.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>{legend}</legend>
        <label>
          Nombre
          <input
            name="displayName"
            value={displayName}
            maxLength={200}
            required
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </label>
        <label>
          Identificación fiscal
          <input
            name="taxId"
            value={taxId}
            maxLength={200}
            onChange={(event) => setTaxId(event.target.value)}
          />
        </label>
        <Button type="submit" disabled={pending} className="justify-self-start">
          {submitLabel}
        </Button>
        {message === undefined ? null : <p className="form-message">{message}</p>}
      </fieldset>
    </form>
  );
}

interface AccountCreateFormProps {
  submit: (input: {
    accountId: string;
    idempotencyKey: string;
    name: string;
    kind: "bank" | "cash" | "canje";
    currency: string;
    includedInCash: boolean;
  }) => Promise<CreateOutcome>;
  onSaved: (message: string) => void;
}

export function AccountCreateForm({ submit, onSaved }: AccountCreateFormProps) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"bank" | "cash" | "canje">("cash");
  const [currency, setCurrency] = useState("ARS");
  const [includedInCash, setIncludedInCash] = useState(true);
  const [command, setCommand] = useState(newCommand);
  const [signature, setSignature] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const included = kind === "canje" ? false : includedInCash;
  const currentSignature = `${name}\n${kind}\n${currency}\n${included}`;
  if (currentSignature !== signature) {
    setSignature(currentSignature);
    setCommand(newCommand());
  }

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || name.trim() === "" || !/^[A-Z]{3}$/.test(currency.trim())) {
          setMessage("Revisá los datos.");
          return;
        }
        setPending(true);
        setMessage(undefined);
        void submit({
          accountId: command.partyId,
          idempotencyKey: command.idempotencyKey,
          name: name.trim(),
          kind,
          currency: currency.trim(),
          includedInCash: included,
        }).then((outcome) => {
          setPending(false);
          if (outcome === "ok") {
            setName("");
            setMessage("Cuenta guardada. Si la reenviás igual, no se duplica.");
            onSaved("Cuenta guardada.");
            return;
          }
          setMessage(outcomeMessage(outcome));
        });
      }}
    >
      <fieldset>
        <legend>Nueva cuenta</legend>
        <label>
          Nombre
          <input
            name="name"
            value={name}
            maxLength={200}
            required
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Tipo
          <select
            name="kind"
            value={kind}
            onChange={(event) => {
              const next = event.target.value;
              if (next === "bank" || next === "cash" || next === "canje") {
                setKind(next);
                if (next === "canje") {
                  setIncludedInCash(false);
                }
              }
            }}
          >
            <option value="cash">Efectivo</option>
            <option value="bank">Banco</option>
            <option value="canje">Canje</option>
          </select>
        </label>
        <CurrencyField value={currency} onChange={setCurrency} />
        <label className="check">
          <input
            name="includedInCash"
            type="checkbox"
            checked={included}
            disabled={kind === "canje"}
            onChange={(event) => setIncludedInCash(event.target.checked)}
          />
          Entra en la caja consolidada
        </label>
        {kind === "canje" ? (
          <p className="hint">El canje no mueve caja y queda afuera del total.</p>
        ) : null}
        <Button type="submit" disabled={pending} className="justify-self-start">
          Guardar cuenta
        </Button>
        {message === undefined ? null : <p className="form-message">{message}</p>}
      </fieldset>
    </form>
  );
}

function newCommand(): { partyId: string; idempotencyKey: string } {
  return { partyId: crypto.randomUUID(), idempotencyKey: crypto.randomUUID() };
}

function outcomeMessage(outcome: Exclude<CreateOutcome, "ok">): string {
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
