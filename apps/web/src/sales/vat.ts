import { formatArsMinor } from "../money/format-ars.js";

/** Preview only: the server computes and stores the VAT when the sale is confirmed. */
export function saleBreakdown(netMinor: string): { label: string; value: string }[] {
  const net = BigInt(netMinor);
  const vat = (net * 21n + 50n) / 100n;
  return [
    { label: "Neto", value: formatArsMinor(net.toString()) },
    { label: "+ IVA 21 %", value: formatArsMinor(vat.toString()) },
    { label: "= Total", value: formatArsMinor((net + vat).toString()) },
  ];
}

/** A sale without invoice carries no VAT: the total is the net. */
export function informalSaleBreakdown(netMinor: string): { label: string; value: string }[] {
  const net = BigInt(netMinor);
  return [
    { label: "Neto", value: formatArsMinor(net.toString()) },
    { label: "+ IVA", value: formatArsMinor("0") },
    { label: "= Total", value: formatArsMinor(net.toString()) },
  ];
}
