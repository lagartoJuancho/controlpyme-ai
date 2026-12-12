/**
 * Expense from Telegram (Bloque 2B, Flujo 4). A receipt marked "Es un gasto" or
 * a sentence like "Pagamos $85.000 de EPEC luz" is taken as already paid. The
 * bot asks only what is missing, then who paid it: a company account (the
 * expense and its payment are recorded) or a partner (the expense is recorded
 * with paid_by_partner_id and adds to the debt with partners, cash untouched).
 * A pending fixed expense of the month is offered as a match.
 */
import type { CatalogParty, Conversation, ExtractedDocumentFields } from "@controlpyme/persistence";
import { encodeCallback, type DecodedCallback } from "./callbacks.js";
import { formatArs, todayInBuenosAires } from "./format.js";
import {
  closePrompt,
  column,
  commandIds,
  SALE_TTL_MS,
  sendPrompt,
  uuidFrom,
  type FlowContext,
} from "./flow-context.js";
import type { InlineButton } from "./channel-adapter.js";
import { EXPENSE_ROLES, canCreateExpense } from "./permissions.js";
import { nameScore, normalizeName, parseArsAmount, pickAmount } from "./sale-text.js";
import type { CaptionHints } from "./caption.js";

type Source = { readonly kind: "account" | "partner"; readonly id: string; readonly label: string };
type FixedOption = { readonly templateId: string; readonly label: string };

export type ExpenseDraft = {
  amountMinor: string | null;
  description: string | null;
  supplierName: string | null;
  supplierTaxId: string | null;
  expenseDate: string;
  invoiceKind: "A" | "C";
  netAmountMinor: string | null;
  vatAmountMinor: string | null;
  sources: Source[];
  source: Source | null;
  fixedOptions: FixedOption[];
  expenseId: string | null;
  paymentId: string | null;
  costType: "fixed" | "variable";
  recurringTemplateName: string | null;
};

const EXPENSE_VERB =
  /(?<![\p{L}\d])(pagu[eé]|pagamos|pago de|gast[eé]|gastamos|gasto|gastos|compr[eé]|compramos|abonamos|abon[eé])(?![\p{L}\d])/iu;
const GONE = "Esa opción ya no está disponible.";

export function isExpenseText(text: string): boolean {
  return EXPENSE_VERB.test(text);
}

/** "Pagamos $85.000 de EPEC luz" -> 8500000 and "EPEC luz". */
export function parseExpenseText(text: string): {
  amountMinor: bigint | null;
  description: string | null;
} {
  const amount = pickAmount(text);
  let rest = amount === null ? text : text.slice(0, amount.start) + " " + text.slice(amount.end);
  rest = rest.replace(EXPENSE_VERB, " ");
  rest = rest
    .replace(/\s+/g, " ")
    .replace(/^[\s,.:;-]*(?:(?:de|del|en|a|al|por|para|el|la|los|las|un|una)\s+)*/i, "")
    .replace(/[\s,.;:-]+$/, "")
    .trim();
  return {
    amountMinor: amount?.minor ?? null,
    description: rest === "" ? null : rest.slice(0, 200),
  };
}

/** Starts an expense from text. */
export async function startExpenseText(ctx: FlowContext, text: string): Promise<void> {
  const parsed = parseExpenseText(text);
  const draft = baseDraft(ctx, {
    amountMinor: parsed.amountMinor?.toString() ?? null,
    description: parsed.description,
  });
  const conversation = await ctx.catalog.openConversation({
    workspaceId: ctx.sender.workspaceId,
    externalChatId: ctx.chatId,
    identityId: ctx.sender.identityId,
    flowType: "expense_entry",
    step: "awaiting_amount",
    draft: draft as unknown as Record<string, unknown>,
    expiresAt: new Date(ctx.now.getTime() + SALE_TTL_MS),
  });
  await advanceExpense(ctx, conversation, draft, null);
}

/** Starts an expense from a receipt the user classified as an expense. */
export async function startExpenseFromReceipt(
  ctx: FlowContext,
  documentId: string,
  fields: ExtractedDocumentFields | null,
  messageId: number | null,
  hints?: CaptionHints,
): Promise<void> {
  const total = digits(fields?.totalAmountMinor ?? null);
  const transfer = fields?.paymentKind === "bank_transfer";
  const payee = transfer ? (fields.recipientName ?? null) : (fields?.issuerName ?? null);
  const net = digits(fields?.netAmountMinor ?? null);
  const vat = digits(fields?.vatAmountMinor ?? null);
  const invoiceA = fields?.voucherType === "A" && net !== null && vat !== null;
  const draft = baseDraft(ctx, {
    amountMinor:
      invoiceA && net !== null && vat !== null
        ? (BigInt(net) + BigInt(vat)).toString()
        : (total ?? hints?.amountMinor ?? null),
    description: hints?.counterparty ?? payee ?? fields?.concept ?? null,
  });
  draft.supplierName = payee;
  draft.supplierTaxId = fields?.issuerCuit ?? null;
  draft.expenseDate = fields?.issueDate ?? draft.expenseDate;
  if (invoiceA) {
    draft.invoiceKind = "A";
    draft.netAmountMinor = net;
    draft.vatAmountMinor = vat;
  }
  const conversation = await ctx.catalog.openConversation({
    workspaceId: ctx.sender.workspaceId,
    externalChatId: ctx.chatId,
    identityId: ctx.sender.identityId,
    flowType: "expense_entry",
    step: "awaiting_amount",
    draft: draft as unknown as Record<string, unknown>,
    documentId,
    expiresAt: new Date(ctx.now.getTime() + SALE_TTL_MS),
  });
  await advanceExpense(ctx, conversation, draft, messageId);
}

/** A typed answer while an expense is open (amount or description). */
export async function answerExpenseText(
  ctx: FlowContext,
  conversation: Conversation,
  text: string,
): Promise<void> {
  const draft = readExpenseDraft(conversation);
  if (conversation.step === "awaiting_amount") {
    const amount = parseArsAmount(text) ?? parseExpenseText(text).amountMinor;
    if (amount === null || amount <= 0n) {
      await ctx.adapter.reply(ctx.chatId, {
        text: "No entendí el monto. Escribilo así: 85000 o $85.000.",
      });
      return;
    }
    draft.amountMinor = amount.toString();
    draft.invoiceKind = "C";
    draft.netAmountMinor = null;
    draft.vatAmountMinor = null;
  } else if (conversation.step === "awaiting_description") {
    const value = text.trim().slice(0, 200);
    if (value === "") {
      return;
    }
    draft.description = value;
  } else {
    await ctx.adapter.reply(ctx.chatId, {
      text: "Elegí una de las opciones de arriba, o escribí cancelar.",
    });
    return;
  }
  await advanceExpense(ctx, conversation, draft, null);
}

/** Asks the next missing thing, or who paid. */
async function advanceExpense(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
  messageId: number | null,
): Promise<void> {
  if (draft.amountMinor === null) {
    const saved = await save(ctx, conversation, "awaiting_amount", draft);
    await ask(ctx, saved, messageId, { text: "¿Cuánto se pagó? Escribí el monto." });
    return;
  }
  if (draft.description === null) {
    const saved = await save(ctx, conversation, "awaiting_description", draft);
    await ask(ctx, saved, messageId, { text: "¿Qué se pagó? Escribí el proveedor o el concepto." });
    return;
  }
  const accounts = (await ctx.catalog.listAccounts(ctx.sender.workspaceId)).filter(
    (account) =>
      account.status === "active" &&
      account.movesCash &&
      account.currency === "ARS" &&
      (account.kind === "bank" || account.kind === "cash"),
  );
  const partners = (await ctx.catalog.listPartners(ctx.sender.workspaceId)).filter(
    (partner) => partner.status === "active",
  );
  draft.sources = [
    ...accounts.slice(0, 8).map((account) => ({
      kind: "account" as const,
      id: account.accountId,
      label: account.name,
    })),
    ...partners.slice(0, 6).map((partner) => ({
      kind: "partner" as const,
      id: partner.partyId,
      label: `Socio: ${partner.displayName}`,
    })),
  ];
  const saved = await save(ctx, conversation, "awaiting_payment_source", draft);
  if (draft.sources.length === 0) {
    await ask(ctx, saved, messageId, {
      text: "No hay cuentas ni socios activos para registrar el pago. Cargalos desde la web.",
    });
    return;
  }
  await ask(ctx, saved, messageId, {
    text: `${expenseLine(draft)}\n¿Quién o desde dónde se pagó?`,
    buttons: column(
      draft.sources.map((source, index) => ({
        text: source.label,
        callbackData: encodeCallback("pa", saved.id, index),
      })),
    ),
  });
}

/** A button of an expense conversation. Returns a notice, or null when applied. */
export async function handleExpenseCallback(
  ctx: FlowContext,
  conversation: Conversation,
  decoded: DecodedCallback,
  messageId: number | null,
  reopenAsSale?: (ctx: FlowContext, documentId: string) => Promise<string | null>,
): Promise<string | null> {
  if (!canCreateExpense(ctx.sender.role) || conversation.userId !== ctx.sender.userId) {
    return "No tenés permiso para cargar gastos desde Telegram.";
  }
  const draft = readExpenseDraft(conversation);
  switch (decoded.code) {
    case "pa": {
      const source = draft.sources[decoded.index ?? -1];
      if (conversation.step !== "awaiting_payment_source" || source === undefined) {
        return GONE;
      }
      draft.source = source;
      draft.fixedOptions = await fixedOptions(ctx, draft);
      if (draft.fixedOptions.length === 0) {
        return createExpense(ctx, conversation, draft, messageId, null);
      }
      const saved = await save(ctx, conversation, "awaiting_payment_source", draft);
      const buttons: InlineButton[] = draft.fixedOptions.map((option, index) => ({
        text: `Fijo: ${option.label}`,
        callbackData: encodeCallback("fx", saved.id, index),
      }));
      buttons.push({ text: "Es variable", callbackData: encodeCallback("fv", saved.id) });
      await ask(ctx, saved, messageId, {
        text: `${expenseLine(draft)}\nParece un gasto fijo esperado del mes. ¿Lo vinculo?`,
        buttons: column(buttons),
      });
      return null;
    }
    case "fx": {
      const option = draft.fixedOptions[decoded.index ?? -1];
      if (
        conversation.step !== "awaiting_payment_source" ||
        draft.source === null ||
        option === undefined
      ) {
        return GONE;
      }
      return createExpense(ctx, conversation, draft, messageId, option);
    }
    case "fv":
      if (conversation.step !== "awaiting_payment_source" || draft.source === null) {
        return GONE;
      }
      return createExpense(ctx, conversation, draft, messageId, null);
    case "xa":
      return voidFromChat(ctx, conversation, draft, messageId);
    case "xv":
      return switchToSale(ctx, conversation, draft, messageId, reopenAsSale);
    case "xf":
      return markFixed(ctx, conversation, draft, messageId);
    default:
      return GONE;
  }
}

async function createExpense(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
  messageId: number | null,
  fixed: FixedOption | null,
): Promise<string | null> {
  const source = draft.source;
  if (source === null || draft.amountMinor === null || draft.description === null) {
    return GONE;
  }
  let supplierPartyId: string;
  try {
    supplierPartyId = await supplierFor(ctx, conversation, draft);
  } catch {
    return "No pude registrar el proveedor. Cargá el gasto desde la web.";
  }
  const expenseId = uuidFrom(`${conversation.id}:expense`);
  const ids = commandIds(`${conversation.id}:expense`);
  const amounts =
    draft.invoiceKind === "A" && draft.netAmountMinor !== null && draft.vatAmountMinor !== null
      ? {
          invoiceKind: "A" as const,
          netAmountMinor: draft.netAmountMinor,
          vatAmountMinor: draft.vatAmountMinor,
        }
      : { invoiceKind: "C" as const, totalAmountMinor: draft.amountMinor };
  try {
    await ctx.catalog.confirmExpense({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram:${conversation.id}:expense`,
      ...ids,
      expenseId,
      supplierPartyId,
      description: draft.description,
      expenseDate: draft.expenseDate,
      dueDate: draft.expenseDate,
      expectedPaymentDate: draft.expenseDate,
      currency: "ARS",
      ...amounts,
      costType: fixed === null ? "variable" : "fixed",
      ...(fixed === null ? {} : { recurringTemplateId: fixed.templateId }),
      ...(source.kind === "partner" ? { paidByPartnerPartyId: source.id } : {}),
      allowedRoles: EXPENSE_ROLES,
    });
  } catch {
    return "No pude guardar el gasto. Cargalo desde la web.";
  }
  let paymentId: string | null = null;
  if (source.kind === "account") {
    paymentId = uuidFrom(`${conversation.id}:payment`);
    try {
      await ctx.catalog.recordPayment({
        workspaceId: ctx.sender.workspaceId,
        actorId: ctx.sender.userId,
        idempotencyKey: `telegram:${conversation.id}:payment`,
        ...commandIds(`${conversation.id}:payment`),
        paymentId,
        supplierPartyId,
        financialAccountId: source.id,
        amountMinor: draft.amountMinor,
        paymentDate: draft.expenseDate,
        currency: "ARS",
        note: "Pagado (Telegram)",
        allocations: [{ expenseId, amountMinor: draft.amountMinor }],
        allowedRoles: EXPENSE_ROLES,
      });
    } catch {
      await ctx.catalog
        .voidChatExpense({
          workspaceId: ctx.sender.workspaceId,
          actorId: ctx.sender.userId,
          idempotencyKey: `telegram:${conversation.id}:expense-cleanup`,
          ...commandIds(`${conversation.id}:expense-cleanup`),
          expenseId,
          allowedRoles: EXPENSE_ROLES,
        })
        .catch(() => undefined);
      return "No pude registrar el pago desde esa cuenta. No quedó nada cargado.";
    }
  }
  const next: ExpenseDraft = {
    ...draft,
    expenseId,
    paymentId,
    costType: fixed === null ? "variable" : "fixed",
    recurringTemplateName: fixed?.label ?? null,
  };
  const done = await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: {
      step: "completed",
      draft: next as unknown as Record<string, unknown>,
      createdEntity: { type: "expense", id: expenseId },
    },
  });
  await showCompleted(ctx, done, next, messageId, "✓ Gasto registrado");
  return null;
}

async function showCompleted(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
  messageId: number | null,
  title: string,
): Promise<void> {
  const buttons: InlineButton[] = [
    { text: "Anular", callbackData: encodeCallback("xa", conversation.id) },
    { text: "Es una venta", callbackData: encodeCallback("xv", conversation.id) },
  ];
  if (draft.costType === "variable") {
    buttons.push({ text: "Marcar como fijo", callbackData: encodeCallback("xf", conversation.id) });
  }
  await ask(ctx, conversation, messageId, {
    text: `${title}\n${expenseSummary(draft)}`,
    buttons: column(buttons),
  });
}

export function expenseSummary(draft: ExpenseDraft): string {
  const paid =
    draft.source === null
      ? ""
      : draft.source.kind === "partner"
        ? `Pagó ${draft.source.label.replace(/^Socio: /, "el socio ")} (suma a deuda con socios)`
        : `Pagado desde ${draft.source.label}`;
  const kind =
    draft.costType === "fixed"
      ? `Fijo${draft.recurringTemplateName === null ? "" : ` (${draft.recurringTemplateName})`}`
      : "Variable";
  return [expenseLine(draft), paid, kind].filter((line) => line !== "").join("\n");
}

function expenseLine(draft: ExpenseDraft): string {
  const amount = draft.amountMinor === null ? "monto a confirmar" : formatArs(draft.amountMinor);
  return `Gasto: ${amount} · ${draft.description ?? "sin descripción"}`;
}

async function voidFromChat(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
  messageId: number | null,
): Promise<string | null> {
  const notice = await voidExpense(ctx, conversation, draft);
  if (notice !== null) {
    return notice;
  }
  await closePrompt(ctx, messageId, "✗ Gasto anulado. No quedó nada cargado.");
  if (messageId === null) {
    await ctx.adapter.reply(ctx.chatId, { text: "✗ Gasto anulado. No quedó nada cargado." });
  }
  return null;
}

async function voidExpense(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
): Promise<string | null> {
  if (
    conversation.step !== "completed" ||
    conversation.createdEntityType !== "expense" ||
    conversation.createdEntityId === null ||
    draft.expenseId !== conversation.createdEntityId
  ) {
    return GONE;
  }
  try {
    await ctx.catalog.voidChatExpense({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:void-expense`,
      ...commandIds(`${ctx.updateKey}:void-expense`),
      expenseId: conversation.createdEntityId,
      ...(draft.paymentId === null ? {} : { paymentId: draft.paymentId }),
      allowedRoles: EXPENSE_ROLES,
    });
  } catch (error) {
    return error instanceof Error && /web/.test(error.message)
      ? error.message
      : "No pude anular el gasto. Revisalo en la web.";
  }
  await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: { step: "cancelled" },
  });
  return null;
}

/** "Es una venta": the expense is removed; a receipt goes back to the sale match. */
async function switchToSale(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
  messageId: number | null,
  reopenAsSale?: (ctx: FlowContext, documentId: string) => Promise<string | null>,
): Promise<string | null> {
  const notice = await voidExpense(ctx, conversation, draft);
  if (notice !== null) {
    return notice;
  }
  const documentId = conversation.documentId;
  if (documentId === null || reopenAsSale === undefined) {
    await closePrompt(ctx, messageId, "✗ Gasto anulado.");
    await ctx.adapter.reply(ctx.chatId, {
      text: "Anulé el gasto. Escribime la venta, por ejemplo: Vendí a Clínica Modelo 3 meses de pantalla por $450.000, con factura.",
    });
    return null;
  }
  await closePrompt(ctx, messageId, "✗ Gasto anulado. Lo reviso como venta.");
  return reopenAsSale === undefined ? null : reopenAsSale(ctx, documentId);
}

async function markFixed(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
  messageId: number | null,
): Promise<string | null> {
  if (conversation.step !== "completed" || draft.expenseId === null || draft.costType === "fixed") {
    return GONE;
  }
  const option = (await fixedOptions(ctx, draft))[0];
  try {
    await ctx.catalog.markExpenseFixed({
      workspaceId: ctx.sender.workspaceId,
      actorId: ctx.sender.userId,
      idempotencyKey: `telegram-callback:${ctx.updateKey}:mark-fixed`,
      ...commandIds(`${ctx.updateKey}:mark-fixed`),
      expenseId: draft.expenseId,
      ...(option === undefined ? {} : { recurringTemplateId: option.templateId }),
      allowedRoles: EXPENSE_ROLES,
    });
  } catch {
    return "No pude marcarlo como fijo. Revisalo en la web.";
  }
  const next: ExpenseDraft = {
    ...draft,
    costType: "fixed",
    recurringTemplateName: option?.label ?? null,
  };
  const saved = await ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: { draft: next as unknown as Record<string, unknown> },
  });
  await showCompleted(ctx, saved, next, messageId, "✓ Gasto marcado como fijo");
  return null;
}

/** Fixed expenses of the month still missing that look like this one (name or amount). */
async function fixedOptions(ctx: FlowContext, draft: ExpenseDraft): Promise<FixedOption[]> {
  const [year, month] = draft.expenseDate.split("-").map(Number);
  if (year === undefined || month === undefined) {
    return [];
  }
  let monthly;
  try {
    monthly = await ctx.catalog.readMonthlyRecurringExpenses(ctx.sender.workspaceId, {
      year,
      month,
    });
  } catch {
    return [];
  }
  const wanted = normalizeName(`${draft.description ?? ""} ${draft.supplierName ?? ""}`);
  const amount = draft.amountMinor === null ? null : BigInt(draft.amountMinor);
  return monthly.rows
    .filter((row) => row.status === "missing")
    .filter((row) => {
      const names = [row.name, row.defaultSupplierName ?? ""].map(normalizeName);
      const byName = names.some(
        (name) => name !== "" && (wanted.includes(name) || nameScore(wanted, name) >= 0.7),
      );
      const byAmount =
        amount !== null &&
        row.expectedAmountMinor !== null &&
        near(amount, BigInt(row.expectedAmountMinor));
      return byName || byAmount;
    })
    .slice(0, 4)
    .map((row) => ({ templateId: row.templateId, label: row.name }));
}

async function supplierFor(
  ctx: FlowContext,
  conversation: Conversation,
  draft: ExpenseDraft,
): Promise<string> {
  const suppliers: CatalogParty[] = (
    await ctx.catalog.listSuppliers(ctx.sender.workspaceId)
  ).filter((supplier) => supplier.status === "active");
  const cuit = (draft.supplierTaxId ?? "").replace(/\D/g, "");
  const byCuit =
    cuit === "" ? undefined : suppliers.find((s) => (s.taxId ?? "").replace(/\D/g, "") === cuit);
  if (byCuit !== undefined) {
    return byCuit.partyId;
  }
  const wanted = normalizeName(draft.supplierName ?? draft.description ?? "");
  const byName = suppliers
    .map((supplier) => ({ supplier, name: normalizeName(supplier.displayName) }))
    .filter(
      ({ name }) =>
        name !== "" &&
        (name === wanted || (name.length >= 3 && ` ${wanted} `.includes(` ${name} `))),
    )
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (byName !== undefined) {
    return byName.supplier.partyId;
  }
  const displayName = (draft.supplierName ?? draft.description ?? "Proveedor").slice(0, 120);
  const party = await ctx.catalog.registerParty({
    workspaceId: ctx.sender.workspaceId,
    actorId: ctx.sender.userId,
    idempotencyKey: `telegram:${conversation.id}:supplier`,
    ...commandIds(`${conversation.id}:supplier`),
    partyId: uuidFrom(`${conversation.id}:supplier`),
    displayName,
    ...(cuit.length === 11 ? { taxId: cuit } : {}),
    customer: false,
    seller: false,
    supplier: true,
  });
  return party.result.partyId;
}

function baseDraft(
  ctx: FlowContext,
  values: { amountMinor: string | null; description: string | null },
): ExpenseDraft {
  return {
    amountMinor: values.amountMinor,
    description: values.description,
    supplierName: null,
    supplierTaxId: null,
    expenseDate: todayInBuenosAires(ctx.now),
    invoiceKind: "C",
    netAmountMinor: null,
    vatAmountMinor: null,
    sources: [],
    source: null,
    fixedOptions: [],
    expenseId: null,
    paymentId: null,
    costType: "variable",
    recurringTemplateName: null,
  };
}

export function readExpenseDraft(conversation: Conversation): ExpenseDraft {
  const raw = conversation.draft as Partial<ExpenseDraft>;
  return {
    amountMinor: typeof raw.amountMinor === "string" ? raw.amountMinor : null,
    description: typeof raw.description === "string" ? raw.description : null,
    supplierName: typeof raw.supplierName === "string" ? raw.supplierName : null,
    supplierTaxId: typeof raw.supplierTaxId === "string" ? raw.supplierTaxId : null,
    expenseDate: typeof raw.expenseDate === "string" ? raw.expenseDate : "1970-01-01",
    invoiceKind: raw.invoiceKind === "A" ? "A" : "C",
    netAmountMinor: typeof raw.netAmountMinor === "string" ? raw.netAmountMinor : null,
    vatAmountMinor: typeof raw.vatAmountMinor === "string" ? raw.vatAmountMinor : null,
    sources: Array.isArray(raw.sources) ? raw.sources : [],
    source: raw.source ?? null,
    fixedOptions: Array.isArray(raw.fixedOptions) ? raw.fixedOptions : [],
    expenseId: raw.expenseId ?? null,
    paymentId: raw.paymentId ?? null,
    costType: raw.costType === "fixed" ? "fixed" : "variable",
    recurringTemplateName: raw.recurringTemplateName ?? null,
  };
}

async function save(
  ctx: FlowContext,
  conversation: Conversation,
  step: "awaiting_amount" | "awaiting_description" | "awaiting_payment_source",
  draft: ExpenseDraft,
): Promise<Conversation> {
  return ctx.catalog.saveConversation({
    workspaceId: conversation.workspaceId,
    id: conversation.id,
    patch: { step, draft: draft as unknown as Record<string, unknown> },
  });
}

async function ask(
  ctx: FlowContext,
  conversation: Conversation,
  messageId: number | null,
  prompt: { text: string; buttons?: InlineButton[][] },
): Promise<void> {
  if (messageId !== null) {
    try {
      await ctx.adapter.edit(ctx.chatId, messageId, {
        text: prompt.text,
        buttons: prompt.buttons ?? [],
      });
      return;
    } catch {
      // Fall back to a new message.
    }
  }
  await sendPrompt(ctx, conversation, { text: prompt.text, buttons: prompt.buttons ?? [] });
}

function digits(value: string | null): string | null {
  return value !== null && /^\d+$/.test(value) ? value : null;
}

function near(a: bigint, b: bigint): boolean {
  const diff = a > b ? a - b : b - a;
  const tolerance = b / 10n > 100n ? b / 10n : 100n;
  return diff <= tolerance;
}
