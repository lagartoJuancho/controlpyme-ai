import { describe, expect, it } from "vitest";
import {
  amountFrom,
  normalizeName,
  parseArsAmount,
  parseSaleText,
  rankNameMatches,
} from "./sale-text.js";

describe("ARS amounts in minor units", () => {
  it.each([
    ["$450.000", 45_000_000n],
    ["450000", 45_000_000n],
    ["450.000,50", 45_000_050n],
    ["$180k", 18_000_000n],
    ["180 mil", 18_000_000n],
    ["1,5 M", 150_000_000n],
    ["1.5 millones", 150_000_000n],
    ["1,5 millones", 150_000_000n],
    ["250000", 25_000_000n],
    ["1.500", 150_000n],
    ["450,5", 45_050n],
    ["12.345.678", 1_234_567_800n],
  ])("reads %s as %s centavos", (text, expected) => {
    expect(parseArsAmount(text)).toBe(expected);
  });

  it("rejects text that is not an amount", () => {
    expect(parseArsAmount("hola")).toBeNull();
    expect(parseArsAmount("")).toBeNull();
    expect(parseArsAmount("450 pesos y algo")).toBeNull();
  });

  it("never loses cents to floating point on large values", () => {
    expect(amountFrom("999999999", null)).toBe(99_999_999_900n);
    expect(amountFrom("0,01", null)).toBe(1n);
    expect(amountFrom("0,10", "k")).toBe(10_000n);
  });
});

describe("sale sentences", () => {
  it("reads a full sentence with a $ amount, a client, a description and billing", () => {
    expect(
      parseSaleText("Vendí a Clínica Modelo 3 meses de pantalla por $450.000, con factura"),
    ).toEqual({
      intent: true,
      customerName: "Clínica Modelo",
      description: "3 meses de pantalla",
      amountMinor: 45_000_000n,
      billingStatus: "pending_invoice",
    });
  });

  it("reads a closing phrase with a k amount and no invoice", () => {
    const parsed = parseSaleText("cerré con Café Central $180k sin factura");
    expect(parsed.intent).toBe(true);
    expect(parsed.customerName).toBe("Café Central");
    expect(parsed.amountMinor).toBe(18_000_000n);
    expect(parsed.billingStatus).toBe("no_invoice");
    expect(parsed.description).toBeNull();
  });

  it("reads a bare sale with only a client and a number", () => {
    expect(parseSaleText("venta a Panadería Sol 250000")).toEqual({
      intent: true,
      customerName: "Panadería Sol",
      description: null,
      amountMinor: 25_000_000n,
      billingStatus: null,
    });
  });

  it.each([
    ["vendimos a Juan Pérez 300k a facturar", "pending_invoice"],
    ["cerramos con Taller Norte $90.000 con factura A", "pending_invoice"],
    ["facturé a Estudio Sur 1,2 M facturada", "pending_invoice"],
    ["vendí a Kiosco en negro 15 mil", "no_invoice"],
    ["cerré con Bar Oeste 40k informal", "no_invoice"],
    ["vendí a Ferretería Centro 120000", null],
  ] as const)("reads billing from %s", (text, billing) => {
    expect(parseSaleText(text).billingStatus).toBe(billing);
  });

  it("treats a sale verb without a number as an intent that still needs an amount", () => {
    const parsed = parseSaleText("vendí a Clínica Modelo");
    expect(parsed).toMatchObject({
      intent: true,
      customerName: "Clínica Modelo",
      amountMinor: null,
    });
  });

  it("does not mistake a quantity in the description for the amount", () => {
    const parsed = parseSaleText("vendí a Clínica Modelo 3 meses de pantalla por $450.000");
    expect(parsed.amountMinor).toBe(45_000_000n);
    expect(parsed.description).toBe("3 meses de pantalla");
  });

  it("does not treat small numbers followed by unit words as an amount", () => {
    expect(parseSaleText("vendí a Gimnasio Norte 12 meses").amountMinor).toBeNull();
  });

  it("says no intent for text that is not a sale", () => {
    expect(parseSaleText("hola, ¿cómo andás?")).toMatchObject({
      intent: false,
      customerName: null,
      amountMinor: null,
    });
  });

  it("keeps the client name in its original spelling", () => {
    expect(parseSaleText("Vendí a Él Ñandú S.A. por $1.000").customerName).toBe("Él Ñandú S.A");
  });
});

describe("name comparison", () => {
  it("drops accents, case, punctuation and legal suffixes", () => {
    expect(normalizeName("Clínica Modelo S.R.L.")).toBe("clinica modelo");
    expect(normalizeName("PANADERÍA SOL SA")).toBe("panaderia sol");
    expect(normalizeName("  Café  Central ")).toBe("cafe central");
  });

  it("ranks an exact name first, then close ones, and drops unrelated names", () => {
    const customers = [
      { id: "1", name: "Clínica Modelo SRL" },
      { id: "2", name: "Clínica Modelo Norte" },
      { id: "3", name: "Panadería Sol" },
      { id: "4", name: "Clinica Modelo" },
    ];
    const ranked = rankNameMatches("clinica modelo", customers).map((item) => item.id);
    expect([...ranked.slice(0, 2)].sort()).toEqual(["1", "4"]);
    expect(ranked[2]).toBe("2");
    expect(rankNameMatches("Taller Norte", customers)).toEqual([]);
  });

  it("tolerates a one-letter typo in a long name", () => {
    const customers = [{ id: "9", name: "Panaderia Solar" }];
    expect(rankNameMatches("Panadería Solr", customers).map((item) => item.id)).toEqual(["9"]);
  });
});
