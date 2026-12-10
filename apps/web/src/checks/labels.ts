import type { CheckStatus, WithholdingKind } from "./types.js";

export const CHECK_STATUS_LABEL: Record<CheckStatus, string> = {
  in_portfolio: "En cartera",
  deposited: "Depositado",
  cleared: "Acreditado",
  bounced: "Rechazado",
};

export const CHECK_STATUS_TONE = {
  in_portfolio: "warning",
  deposited: "info",
  cleared: "success",
  bounced: "danger",
} as const satisfies Record<CheckStatus, string>;

export const WITHHOLDING_LABEL: Record<NonNullable<WithholdingKind>, string> = {
  iibb: "IIBB",
  ganancias: "Ganancias",
  suss: "SUSS",
  iva: "IVA",
  otra: "Otra",
};
