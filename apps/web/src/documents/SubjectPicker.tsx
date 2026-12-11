import { useEffect, useState } from "react";
import { Select, TextInput } from "../components/ui/index.js";
import type { SubjectOption } from "./subjects.js";
import type { DocumentSubjectType } from "./types.js";

const MANUAL = "manual";

/** Picks an existing operation by name. The identifier is only typed when it is not listed. */
export function SubjectPicker({
  type,
  value,
  onChange,
  loadOptions,
}: {
  type: DocumentSubjectType;
  value: string;
  onChange: (value: string) => void;
  loadOptions: (type: DocumentSubjectType) => Promise<SubjectOption[]>;
}) {
  const [loaded, setLoaded] = useState<{ type: DocumentSubjectType; options: SubjectOption[] }>();
  const [manual, setManual] = useState(false);

  useEffect(() => {
    let active = true;
    setManual(false);
    void loadOptions(type).then((options) => {
      if (active) {
        setLoaded({ type, options });
      }
    });
    return () => {
      active = false;
    };
  }, [type, loadOptions]);

  const options = loaded?.type === type ? loaded.options : [];

  return (
    <>
      {options.length > 0 ? (
        <Select
          label="Elegir operación"
          placeholder="Elegí una operación"
          value={manual ? MANUAL : value}
          searchable={options.length > 5}
          searchPlaceholder="Buscar por fecha, nombre o importe…"
          options={[
            ...options.map((option) => splitOption(option)),
            {
              value: MANUAL,
              label: "No está en la lista",
              description: "Escribir el identificador",
            },
          ]}
          onChange={(next) => {
            setManual(next === MANUAL);
            onChange(next === MANUAL ? "" : next);
          }}
        />
      ) : null}
      {options.length === 0 || manual ? (
        <TextInput
          label="Identificador"
          value={value}
          placeholder="Identificador de la operación"
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
    </>
  );
}

/** "09/12/2026 · Mesada · $ 1.210,00" reads better as a title with the date and amount below. */
function splitOption(option: SubjectOption): {
  value: string;
  label: string;
  description?: string;
} {
  const parts = option.label.split(" · ");
  if (parts.length < 3) {
    return { value: option.id, label: option.label };
  }
  const [date, ...rest] = parts;
  const amount = rest.pop();
  return {
    value: option.id,
    label: rest.join(" · "),
    description: `${date ?? ""} · ${amount ?? ""}`,
  };
}
