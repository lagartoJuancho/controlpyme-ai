import { useEffect, useState } from "react";
import {
  Button,
  FormFooter,
  FormMessage,
  Notice,
  SectionHeader,
  TextInput,
} from "../components/ui/index.js";
import {
  loadCompanyProfile,
  loadWriteSession,
  updateCompanyProfile,
  type CompanyLoad,
  type CreateOutcome,
  type WriteSession,
} from "./load.js";

export function CompanyPanel({
  load = loadCompanyProfile,
  session = loadWriteSession,
  save = updateCompanyProfile,
}: {
  load?: () => Promise<CompanyLoad>;
  session?: () => Promise<WriteSession>;
  save?: (
    csrfToken: string,
    input: { idempotencyKey: string; legalName: string; taxId: string | null },
  ) => Promise<CreateOutcome>;
}) {
  const [loaded, setLoaded] = useState<CompanyLoad | undefined>();
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [legalName, setLegalName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([load(), session()]).then(([profile, write]) => {
      if (!active) {
        return;
      }
      setLoaded(profile);
      setCsrfToken(write.status === "ready" ? write.csrfToken : null);
      if (profile.status === "ok") {
        setLegalName(profile.data.legalName);
        setTaxId(profile.data.taxId ?? "");
      }
    });
    return () => {
      active = false;
    };
  }, [load, session]);

  if (loaded === undefined) {
    return <Notice>Cargando la empresa…</Notice>;
  }
  if (loaded.status === "forbidden") {
    return <Notice tone="danger">No tenés permiso para ver la empresa.</Notice>;
  }
  if (loaded.status === "missing") {
    return <Notice>No hay una empresa cargada en este espacio.</Notice>;
  }
  if (loaded.status === "error") {
    return <Notice tone="danger">No pudimos leer la empresa.</Notice>;
  }

  return (
    <section>
      <SectionHeader
        title="Empresa"
        description="El CUIT de la empresa define si un comprobante es una venta emitida o un gasto recibido."
      />
      <form
        className="form max-w-xl"
        onSubmit={(event) => {
          event.preventDefault();
          if (pending || csrfToken === null || legalName.trim() === "") {
            setMessage(csrfToken === null ? "No tenés permiso para guardar." : "Revisá los datos.");
            return;
          }
          setPending(true);
          setMessage(undefined);
          void save(csrfToken, {
            idempotencyKey,
            legalName: legalName.trim(),
            taxId: taxId.trim() === "" ? null : taxId.trim(),
          }).then((outcome) => {
            setPending(false);
            if (outcome === "ok") {
              setIdempotencyKey(crypto.randomUUID());
              setMessage("Guardado.");
              return;
            }
            setMessage(
              outcome === "invalid"
                ? "Revisá la razón social y el CUIT."
                : outcome === "conflict"
                  ? "Esa clave ya se usó con otros datos."
                  : outcome === "forbidden"
                    ? "No tenés permiso para guardar."
                    : "No se pudo guardar.",
            );
          });
        }}
      >
        <TextInput
          label="Razón social"
          name="legalName"
          value={legalName}
          onChange={(event) => setLegalName(event.target.value)}
        />
        <TextInput
          label="CUIT"
          name="taxId"
          value={taxId}
          inputMode="numeric"
          autoComplete="off"
          onChange={(event) => setTaxId(event.target.value)}
        />
        {message === undefined ? null : <FormMessage>{message}</FormMessage>}
        <FormFooter>
          <Button type="submit" disabled={pending || csrfToken === null}>
            Guardar
          </Button>
        </FormFooter>
      </form>
    </section>
  );
}
