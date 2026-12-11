import { Copy, Unlink } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, Button, Notice, SectionHeader } from "../components/ui/index.js";

export type TelegramStatus = {
  configured: boolean;
  botUsername: string | null;
  linked: boolean;
  externalUsername: string | null;
  linkedAt: string | null;
};

export type TelegramCode = {
  code: string;
  expiresAt: string;
  botUsername: string | null;
};

type Load = "loading" | "forbidden" | "error" | TelegramStatus;

export function TelegramPanel({
  loadStatus = defaultStatus,
  createCode = defaultCode,
  unlink = defaultUnlink,
}: {
  loadStatus?: () => Promise<Load>;
  createCode?: (csrfToken: string) => Promise<TelegramCode | "forbidden" | "error">;
  unlink?: (csrfToken: string) => Promise<"ok" | "forbidden" | "error">;
}) {
  const [csrfToken, setCsrfToken] = useState("");
  const [status, setStatus] = useState<Load>("loading");
  const [code, setCode] = useState<TelegramCode | null>(null);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState("");

  async function reload() {
    const next = await loadStatus();
    setStatus(next);
  }

  useEffect(() => {
    void reload();
    void fetch("/auth/me")
      .then((response) => response.json())
      .then((body: { csrfToken?: unknown }) => {
        if (typeof body.csrfToken === "string") {
          setCsrfToken(body.csrfToken);
        }
      })
      .catch(() => undefined);
  }, []);

  const ready = typeof status === "object" ? status : null;
  const username = ready === null ? null : (ready.botUsername ?? code?.botUsername ?? null);
  const command = code === null ? "" : `/start ${code.code}`;
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-xs">
      <SectionHeader
        title="Telegram"
        description="Mandá fotos o PDF de comprobantes por chat privado. Nada se confirma solo."
      />
      {status === "loading" ? (
        <p className="mt-4 text-body-sm text-ink-3">Cargando Telegram…</p>
      ) : null}
      {status === "forbidden" ? (
        <div className="mt-4">
          <Notice tone="warning">Con este rol no podés vincular Telegram.</Notice>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="mt-4">
          <Notice tone="danger">No pudimos leer el estado de Telegram.</Notice>
        </div>
      ) : null}
      {ready === null ? null : (
        <>
          {ready.configured ? null : (
            <div className="mt-4">
              <Notice>El bot de Telegram no está configurado en este servidor.</Notice>
            </div>
          )}
          {ready.linked ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Badge tone="success">
                Vinculado{ready.externalUsername === null ? "" : ` @${ready.externalUsername}`}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                icon={Unlink}
                onClick={() => {
                  void unlink(csrfToken).then((outcome) => {
                    if (outcome === "ok") {
                      setCode(null);
                      setMessage("Desvinculamos este Telegram.");
                      void reload();
                      return;
                    }
                    setMessage(
                      outcome === "forbidden"
                        ? "No tenés permiso para esa operación."
                        : "No pudimos desvincular.",
                    );
                  });
                }}
              >
                Desvincular
              </Button>
            </div>
          ) : (
            <div className="mt-4">
              <Button
                onClick={() => {
                  void createCode(csrfToken).then((outcome) => {
                    if (outcome === "forbidden" || outcome === "error") {
                      setMessage(
                        outcome === "forbidden"
                          ? "No tenés permiso para esa operación."
                          : "No pudimos generar el código.",
                      );
                      return;
                    }
                    setCode(outcome);
                    setMessage("");
                  });
                }}
              >
                Vincular mi Telegram
              </Button>
            </div>
          )}
          {code === null ? null : (
            <ol className="mt-4 grid list-decimal gap-2 pl-5 text-body-sm text-ink-2">
              <li>
                Abrí el chat privado
                {username === null ? " con el bot" : ` con @${username}`}.
              </li>
              <li>
                Enviá <span className="font-semibold text-ink">{command}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Copy}
                  onClick={() => {
                    void navigator.clipboard.writeText(command).then(() => setCopied(command));
                  }}
                >
                  {copied === command ? "Copiado" : "Copiar"}
                </Button>
              </li>
              <li>Cuando confirme, mandá el comprobante como archivo.</li>
            </ol>
          )}
          {message === "" ? null : <p className="mt-3 text-body-sm text-ink-2">{message}</p>}
        </>
      )}
    </section>
  );
}

async function defaultStatus(): Promise<Load> {
  try {
    const response = await fetch("/messaging/telegram/status", { credentials: "same-origin" });
    if (response.status === 403) {
      return "forbidden";
    }
    if (!response.ok) {
      return "error";
    }
    return (await response.json()) as TelegramStatus;
  } catch {
    return "error";
  }
}

async function defaultCode(csrfToken: string): Promise<TelegramCode | "forbidden" | "error"> {
  try {
    const response = await fetch("/messaging/telegram/link-code", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
      body: "{}",
    });
    if (response.status === 403) {
      return "forbidden";
    }
    if (!response.ok) {
      return "error";
    }
    return (await response.json()) as TelegramCode;
  } catch {
    return "error";
  }
}

async function defaultUnlink(csrfToken: string): Promise<"ok" | "forbidden" | "error"> {
  try {
    const response = await fetch("/messaging/telegram/link", {
      method: "DELETE",
      credentials: "same-origin",
      headers: { "x-csrf-token": csrfToken },
    });
    if (response.status === 403) {
      return "forbidden";
    }
    return response.ok ? "ok" : "error";
  } catch {
    return "error";
  }
}
