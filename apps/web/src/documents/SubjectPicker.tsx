import { useEffect, useState } from "react";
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
        <label>
          Elegir operación
          <select
            value={manual ? MANUAL : value}
            onChange={(event) => {
              const next = event.target.value;
              setManual(next === MANUAL);
              onChange(next === MANUAL ? "" : next);
            }}
          >
            <option value="">Elegí una operación</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
            <option value={MANUAL}>No está en la lista</option>
          </select>
        </label>
      ) : null}
      {options.length === 0 || manual ? (
        <label>
          Identificador
          <input value={value} onChange={(event) => onChange(event.target.value)} />
        </label>
      ) : null}
    </>
  );
}
