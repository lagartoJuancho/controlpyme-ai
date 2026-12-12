/** Money and date text for Telegram replies. Amounts stay in minor units until here. */

/** "$450.000" or "$450.000,50" (es-AR). Accepts a bigint or its decimal string. */
export function formatArs(minor: bigint | string): string {
  const value = typeof minor === "bigint" ? minor : BigInt(minor);
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const pesos = absolute / 100n;
  const cents = absolute % 100n;
  const grouped = pesos.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const decimals = cents === 0n ? "" : `,${cents.toString().padStart(2, "0")}`;
  return `${negative ? "-" : ""}$${grouped}${decimals}`;
}

/** Today's date (YYYY-MM-DD) in Buenos Aires, the company's calendar. */
export function todayInBuenosAires(now: Date = new Date()): string {
  return now.toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" });
}

/** A UTC instant rendered as YYYY-MM-DD in Buenos Aires. */
export function dateInBuenosAires(value: Date): string {
  return todayInBuenosAires(value);
}

/** 2026-12-03 -> 03/12/2026. Leaves anything unexpected unchanged. */
export function formatDayMonthYear(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match === null ? iso : `${match[3]}/${match[2]}/${match[1]}`;
}

/** Voucher reference for a receipt: "A 0002-00001234". */
export function voucherLabel(
  type: string | null,
  pointOfSale: string | null,
  number: string | null,
): string {
  const pos = pointOfSale === null ? "" : pointOfSale.padStart(4, "0");
  const num = number === null ? "" : number.padStart(8, "0");
  const kind = type ?? "";
  if (pos === "" && num === "") {
    return kind === "" ? "Comprobante" : `Comprobante ${kind}`;
  }
  return `${kind === "" ? "" : `${kind} `}${pos}-${num}`.trim();
}
