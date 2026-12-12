/**
 * In-memory catalog and Telegram adapter for the conversational flow tests. The
 * catalog keeps conversations, sales and receipts in plain state, and it records
 * every command so a test can assert what the bot did and did not do.
 */
import type {
  CatalogRead,
  ChatContext,
  Conversation,
  ConversationStep,
  DocumentTriage,
} from "@controlpyme/persistence";
import type {
  InboundCallback,
  InboundMessage,
  MessagingChannelAdapter,
  OutboundMessage,
  OutboundPrompt,
} from "./intake.js";

export const WORKSPACE = "22222222-2222-4222-8222-222222222222";
export const ADMIN = "11111111-1111-4111-8111-111111111111";
export const SELLER_USER = "44444444-4444-4444-8444-444444444444";
export const ACCOUNTANT_USER = "55555555-5555-4555-8555-555555555555";
export const CHAT = "555";
export const OTHER_CHAT = "777";
export const NOW = new Date("2026-12-12T15:00:00.000Z");

export type FakeSale = {
  saleId: string;
  customerPartyId: string;
  customerName: string;
  customerTaxId: string | null;
  sellerPartyId: string;
  description: string;
  netAmountMinor: string;
  vatAmountMinor: string;
  totalAmountMinor: string;
  billingStatus: "pending_invoice" | "invoiced" | "no_invoice";
  collectionState: "pending" | "partial" | "collected" | "voided";
  status: "confirmed" | "voided";
  invoice: { invoiceType: string; pointOfSale: number; invoiceNumber: number } | null;
};

export type FakeState = {
  customers: Array<{ partyId: string; displayName: string; taxId: string | null }>;
  sellers: Array<{ partyId: string; displayName: string; userId: string | null }>;
  associations: Record<string, string>;
  sales: FakeSale[];
  documents: Record<string, DocumentTriage & { linkedSaleId: string | null }>;
  chats: Record<string, ChatContext & { externalChatId: string }>;
  conversations: Map<string, Conversation>;
  calls: Array<{ name: string; input: unknown }>;
  inbox: Map<string, string>;
  accounts: Array<{
    accountId: string;
    name: string;
    kind: "bank" | "cash" | "canje";
    currency: string;
    includedInCash: boolean;
    movesCash: boolean;
    status: "active" | "inactive";
  }>;
  partners: Array<{ partyId: string; displayName: string }>;
  suppliers: Array<{ partyId: string; displayName: string; taxId: string | null }>;
  recurring: Array<{
    templateId: string;
    name: string;
    category: string | null;
    defaultSupplierPartyId: string | null;
    defaultSupplierName: string | null;
    expectedAmountMinor: string | null;
    status: "loaded" | "missing";
    loadedAmountMinor: string;
    expenses: never[];
  }>;
  expenses: Array<Record<string, unknown> & { expenseId: string; paymentId: string | null }>;
  failPayment?: boolean;
  collections: Array<{
    collectionId: string;
    allocations: Array<{ saleId: string; amountMinor: string }>;
  }>;
};

export function emptyState(): FakeState {
  return {
    customers: [],
    sellers: [{ partyId: "seller-1", displayName: "Vendedora Uno", userId: null }],
    associations: {},
    sales: [],
    documents: {},
    chats: {
      [CHAT]: {
        workspaceId: WORKSPACE,
        userId: ADMIN,
        identityId: "id-admin",
        role: "ADMIN",
        externalChatId: CHAT,
      },
    },
    conversations: new Map(),
    calls: [],
    inbox: new Map(),
    accounts: [
      {
        accountId: "acc-bank",
        name: "Santander",
        kind: "bank",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
        status: "active",
      },
      {
        accountId: "acc-cash",
        name: "Caja",
        kind: "cash",
        currency: "ARS",
        includedInCash: true,
        movesCash: true,
        status: "active",
      },
    ],
    partners: [{ partyId: "partner-1", displayName: "Juan" }],
    suppliers: [{ partyId: "sup-epec", displayName: "EPEC", taxId: "30999999991" }],
    recurring: [],
    expenses: [],
    collections: [],
  };
}

const VAT = (net: bigint) => (net * 21n + 50n) / 100n;

export function createFakeCatalog(state: FakeState): CatalogRead {
  const record = (name: string, input: unknown) => {
    state.calls.push({ name, input });
  };
  const sale = (saleId: string) => {
    const found = state.sales.find((item) => item.saleId === saleId);
    if (found === undefined) {
      throw new Error("sale not found");
    }
    return found;
  };
  const saleResult = (item: FakeSale) => ({
    saleId: item.saleId,
    customerPartyId: item.customerPartyId,
    sellerPartyId: item.sellerPartyId,
    description: item.description,
    netAmountMinor: item.netAmountMinor,
    vatAmountMinor: item.vatAmountMinor,
    totalAmountMinor: item.totalAmountMinor,
    billingStatus: item.billingStatus,
    invoiceType: item.invoice?.invoiceType ?? null,
    invoicePointOfSale: item.invoice?.pointOfSale ?? null,
    invoiceNumber: item.invoice?.invoiceNumber ?? null,
    invoiceCae: null,
    collectionState: item.collectionState,
    receivableOpenAmountMinor: item.collectionState === "voided" ? "0" : item.totalAmountMinor,
    commissionGenerated: false,
    commissionAmountMinor: "0",
    currency: "ARS",
  });
  const ok = <T>(result: T) => ({ replayed: false, commandId: "c", result });
  const conversationOf = (row: Conversation): Conversation => ({ ...row });
  const catalog = {
    readChatContext: async (externalUserId: string) => {
      const chat = state.chats[externalUserId];
      return chat === undefined
        ? null
        : {
            workspaceId: chat.workspaceId,
            userId: chat.userId,
            identityId: chat.identityId,
            role: chat.role,
          };
    },
    readUserChat: async ({ userId }: { userId: string }) => {
      const chat = Object.values(state.chats).find((item) => item.userId === userId);
      return chat === undefined
        ? null
        : { externalChatId: chat.externalChatId, identityId: chat.identityId, role: chat.role };
    },
    messagingUpdateOutcome: async (_channel: string, id: string) => state.inbox.get(id) ?? null,
    rememberMessagingUpdate: async (input: { externalUpdateId: string; outcome: string }) => {
      const previous = state.inbox.get(input.externalUpdateId);
      if (previous !== undefined) {
        return previous;
      }
      state.inbox.set(input.externalUpdateId, input.outcome);
      return input.outcome;
    },
    cancelActiveConversation: async ({ externalChatId }: { externalChatId: string }) => {
      for (const row of state.conversations.values()) {
        if (
          row.externalChatId === externalChatId &&
          row.step !== "completed" &&
          row.step !== "cancelled"
        ) {
          state.conversations.set(row.id, { ...row, step: "cancelled" });
        }
      }
    },
    readActiveConversation: async ({
      externalChatId,
      now = NOW,
    }: {
      externalChatId: string;
      now?: Date;
    }) => {
      for (const row of state.conversations.values()) {
        if (
          row.externalChatId === externalChatId &&
          row.step !== "completed" &&
          row.step !== "cancelled"
        ) {
          if (row.expiresAt.getTime() <= now.getTime()) {
            state.conversations.set(row.id, { ...row, step: "cancelled" });
            return null;
          }
          return conversationOf(row);
        }
      }
      return null;
    },
    readConversation: async ({ id }: { id: string }) => {
      const row = state.conversations.get(id);
      return row === undefined ? null : conversationOf(row);
    },
    openConversation: async (input: {
      workspaceId: string;
      externalChatId: string;
      identityId: string;
      flowType: Conversation["flowType"];
      step: ConversationStep;
      draft: Record<string, unknown>;
      documentId?: string;
      expiresAt: Date;
    }) => {
      record("openConversation", input);
      for (const row of state.conversations.values()) {
        if (
          row.externalChatId === input.externalChatId &&
          row.step !== "completed" &&
          row.step !== "cancelled"
        ) {
          state.conversations.set(row.id, { ...row, step: "cancelled" });
        }
      }
      const user =
        Object.values(state.chats).find((chat) => chat.identityId === input.identityId)?.userId ??
        ADMIN;
      const row: Conversation = {
        id: `00000000-0000-4000-8000-${String(state.conversations.size + 1).padStart(12, "0")}`,
        workspaceId: input.workspaceId,
        externalChatId: input.externalChatId,
        messagingIdentityId: input.identityId,
        userId: user,
        flowType: input.flowType,
        step: input.step,
        draft: input.draft,
        documentId: input.documentId ?? null,
        createdEntityType: null,
        createdEntityId: null,
        telegramMessageId: null,
        expiresAt: input.expiresAt,
      };
      state.conversations.set(row.id, row);
      return conversationOf(row);
    },
    saveConversation: async (input: {
      workspaceId: string;
      id: string;
      patch: {
        step?: ConversationStep;
        draft?: Record<string, unknown>;
        expiresAt?: Date;
        telegramMessageId?: number;
        createdEntity?: { type: "sale" | "expense" | "collection"; id: string };
      };
    }) => {
      const row = state.conversations.get(input.id);
      if (row === undefined) {
        throw new Error("conversation not found");
      }
      const next: Conversation = {
        ...row,
        ...(input.patch.step === undefined ? {} : { step: input.patch.step }),
        ...(input.patch.draft === undefined ? {} : { draft: input.patch.draft }),
        ...(input.patch.expiresAt === undefined ? {} : { expiresAt: input.patch.expiresAt }),
        ...(input.patch.telegramMessageId === undefined
          ? {}
          : { telegramMessageId: input.patch.telegramMessageId }),
        ...(input.patch.createdEntity === undefined
          ? {}
          : {
              createdEntityType: input.patch.createdEntity.type,
              createdEntityId: input.patch.createdEntity.id,
            }),
      };
      state.conversations.set(row.id, next);
      return conversationOf(next);
    },
    listCustomers: async () =>
      state.customers.map((customer) => ({ ...customer, status: "active" as const })),
    listSellers: async () =>
      state.sellers.map((seller) => ({
        ...seller,
        status: "active" as const,
        commissionRate: "0",
        userId: seller.userId,
      })),
    resolveSeller: async (_workspaceId: string, userId: string) => {
      const sellerId = state.associations[userId];
      return sellerId === undefined
        ? { outcome: "absent" as const }
        : { outcome: "resolved" as const, sellerId };
    },
    registerParty: async (input: {
      partyId: string;
      displayName: string;
      taxId?: string;
      supplier?: boolean;
    }) => {
      record("registerParty", input);
      (input.supplier === true ? state.suppliers : state.customers).push({
        partyId: input.partyId,
        displayName: input.displayName,
        taxId: input.taxId ?? null,
      });
      return ok({
        partyId: input.partyId,
        displayName: input.displayName,
        taxId: input.taxId ?? null,
      });
    },
    confirmSale: async (input: {
      saleId: string;
      customerPartyId: string;
      sellerPartyId: string;
      netAmountMinor: string;
      billingStatus: "pending_invoice" | "invoiced" | "no_invoice";
      invoice?: { invoiceType: string; pointOfSale: number; invoiceNumber: number };
      description: string;
    }) => {
      record("confirmSale", input);
      const customer = state.customers.find((item) => item.partyId === input.customerPartyId);
      const net = BigInt(input.netAmountMinor);
      const vat = input.billingStatus === "no_invoice" ? 0n : VAT(net);
      const created: FakeSale = {
        saleId: input.saleId,
        customerPartyId: input.customerPartyId,
        customerName: customer?.displayName ?? "Cliente",
        customerTaxId: customer?.taxId ?? null,
        sellerPartyId: input.sellerPartyId,
        description: input.description,
        netAmountMinor: net.toString(),
        vatAmountMinor: vat.toString(),
        totalAmountMinor: (net + vat).toString(),
        billingStatus: input.billingStatus,
        collectionState: "pending",
        status: "confirmed",
        invoice: input.invoice ?? null,
      };
      state.sales.push(created);
      return ok(saleResult(created));
    },
    readConfirmedSale: async (_workspaceId: string, saleId: string) => saleResult(sale(saleId)),
    voidConfirmedSale: async (input: { saleId: string }) => {
      record("voidConfirmedSale", input);
      const found = sale(input.saleId);
      if (found.collectionState !== "pending") {
        throw new Error("La venta ya tiene cobros.");
      }
      found.status = "voided";
      found.collectionState = "voided";
      return ok({ sale: saleResult(found) });
    },
    changeSaleBillingStatus: async (input: {
      saleId: string;
      billingStatus: "pending_invoice" | "no_invoice";
    }) => {
      record("changeSaleBillingStatus", input);
      const found = sale(input.saleId);
      const net = BigInt(found.netAmountMinor);
      found.billingStatus = input.billingStatus;
      found.vatAmountMinor = (input.billingStatus === "no_invoice" ? 0n : VAT(net)).toString();
      found.totalAmountMinor = (net + BigInt(found.vatAmountMinor)).toString();
      return ok(saleResult(found));
    },
    listPendingInvoiceSales: async () =>
      state.sales
        .filter((item) => item.status === "confirmed" && item.billingStatus === "pending_invoice")
        .map((item) => ({
          saleId: item.saleId,
          customerPartyId: item.customerPartyId,
          customerName: item.customerName,
          customerTaxId: item.customerTaxId,
          sellerPartyId: item.sellerPartyId,
          description: item.description,
          saleDate: "2026-12-12",
          netAmountMinor: item.netAmountMinor,
          totalAmountMinor: item.totalAmountMinor,
        })),
    invoiceConfirmedSale: async (input: {
      saleId: string;
      invoice: { invoiceType: string; pointOfSale: number; invoiceNumber: number };
    }) => {
      record("invoiceConfirmedSale", input);
      const found = sale(input.saleId);
      if (found.billingStatus !== "pending_invoice") {
        throw new Error("La venta ya está facturada.");
      }
      found.billingStatus = "invoiced";
      found.invoice = input.invoice;
      return ok(saleResult(found));
    },
    revertSaleInvoice: async (input: { saleId: string }) => {
      record("revertSaleInvoice", input);
      const found = sale(input.saleId);
      if (found.collectionState !== "pending") {
        throw new Error("La venta ya tiene cobros y su factura no se puede deshacer.");
      }
      found.billingStatus = "pending_invoice";
      found.invoice = null;
      return ok(saleResult(found));
    },
    readDocumentTriage: async (_workspaceId: string, documentId: string) => {
      const doc = state.documents[documentId];
      return doc === undefined ? null : { ...doc };
    },
    setDocumentDirection: async (input: {
      documentId: string;
      direction: "issued" | "received";
    }) => {
      record("setDocumentDirection", input);
      const doc = state.documents[input.documentId];
      if (doc === undefined) {
        throw new Error("document not found");
      }
      state.documents[input.documentId] = {
        ...doc,
        fields: doc.fields === null ? null : { ...doc.fields, direction: input.direction },
      };
      return ok({
        documentId: input.documentId,
        direction: input.direction,
        financialMovementCreated: false as const,
      });
    },
    linkDocumentReview: async (input: {
      reviewItemId: string;
      subject: { type: "sale"; id: string };
      documentId?: string;
    }) => {
      record("linkDocumentReview", input);
      const doc = Object.values(state.documents).find(
        (item) => item.reviewItemId === input.reviewItemId,
      );
      if (doc === undefined) {
        throw new Error("review item is no longer pending");
      }
      Object.assign(doc, {
        reviewStatus: "linked",
        linkStatus: "linked",
        linkedSaleId: input.subject.id,
      });
      return ok({
        reviewItemId: input.reviewItemId,
        documentId: doc.documentId,
        status: "linked" as const,
      });
    },
    unlinkDocumentFromSale: async (input: { documentId: string; saleId: string }) => {
      record("unlinkDocumentFromSale", input);
      const doc = state.documents[input.documentId];
      if (doc === undefined || doc.linkedSaleId !== input.saleId) {
        throw new Error("el comprobante no está vinculado a esa venta");
      }
      Object.assign(doc, { linkStatus: "unlinked", reviewStatus: "pending", linkedSaleId: null });
      return ok({
        documentId: doc.documentId,
        reviewItemId: doc.reviewItemId ?? "",
        status: "pending" as const,
        financialMovementCreated: false as const,
      });
    },
    listAccounts: async () => state.accounts.map((account) => ({ ...account })),
    listPartners: async () =>
      state.partners.map((partner) => ({ ...partner, taxId: null, status: "active" as const })),
    listSuppliers: async () =>
      state.suppliers.map((supplier) => ({ ...supplier, status: "active" as const })),
    readMonthlyRecurringExpenses: async (
      _workspaceId: string,
      range: { year: number; month: number },
    ) => ({
      year: range.year,
      month: range.month,
      rows: state.recurring.map((row) => ({ ...row })),
    }),
    confirmExpense: async (input: Record<string, unknown> & { expenseId: string }) => {
      record("confirmExpense", input);
      state.expenses.push({ ...input, paymentId: null });
      return ok({ expenseId: input.expenseId });
    },
    recordPayment: async (input: {
      paymentId: string;
      financialAccountId: string;
      allocations: Array<{ expenseId: string }>;
    }) => {
      record("recordPayment", input);
      if (state.failPayment) {
        throw new Error("payment failed");
      }
      for (const allocation of input.allocations) {
        const found = state.expenses.find((item) => item.expenseId === allocation.expenseId);
        if (found !== undefined) {
          found.paymentId = input.paymentId;
        }
      }
      return ok({ paymentId: input.paymentId });
    },
    voidChatExpense: async (input: { expenseId: string; paymentId?: string }) => {
      record("voidChatExpense", input);
      const index = state.expenses.findIndex((item) => item.expenseId === input.expenseId);
      if (index === -1) {
        throw new Error("El gasto ya no existe.");
      }
      state.expenses.splice(index, 1);
      return ok({ expenseId: input.expenseId, paymentId: input.paymentId ?? null, removed: true });
    },
    markExpenseFixed: async (input: { expenseId: string; recurringTemplateId?: string }) => {
      record("markExpenseFixed", input);
      const found = state.expenses.find((item) => item.expenseId === input.expenseId);
      if (found === undefined) {
        throw new Error("El gasto ya no existe.");
      }
      found.costType = "fixed";
      found.recurringTemplateId = input.recurringTemplateId ?? null;
      return ok({ expenseId: input.expenseId, costType: "fixed", recurringTemplateId: null });
    },
    listConfirmedSales: async () =>
      state.sales.filter((item) => item.status === "confirmed").map((item) => saleResult(item)),
    recordCollection: async (input: {
      collectionId: string;
      allocations: Array<{ saleId: string; amountMinor: string }>;
    }) => {
      record("recordCollection", input);
      for (const allocation of input.allocations) {
        const found = sale(allocation.saleId);
        found.collectionState =
          BigInt(allocation.amountMinor) >= BigInt(found.totalAmountMinor)
            ? "collected"
            : "partial";
      }
      state.collections.push({ ...input });
      return ok({ collectionId: input.collectionId });
    },
    voidChatCollection: async (input: { collectionId: string }) => {
      record("voidChatCollection", input);
      const index = state.collections.findIndex((item) => item.collectionId === input.collectionId);
      if (index === -1) {
        throw new Error("El cobro ya no existe.");
      }
      const [removed] = state.collections.splice(index, 1);
      for (const allocation of removed?.allocations ?? []) {
        sale(allocation.saleId).collectionState = "pending";
      }
      return ok({ collectionId: input.collectionId, removed: true });
    },
    close: async () => undefined,
  };
  return catalog as unknown as CatalogRead;
}

export type FakeAdapter = MessagingChannelAdapter & {
  readonly sent: Array<{
    kind: "reply" | "prompt" | "edit" | "answer";
    text?: string;
    buttons?: OutboundPrompt["buttons"];
    id?: number | string;
    answer?: string;
  }>;
  readonly replies: OutboundMessage[];
  readonly prompts: Array<{ id: number; text: string; buttons: OutboundPrompt["buttons"] }>;
};

export function createFakeAdapter(): FakeAdapter {
  const sent: FakeAdapter["sent"] = [];
  const prompts: FakeAdapter["prompts"] = [];
  const replies: OutboundMessage[] = [];
  let next = 100;
  return {
    channel: "telegram",
    sent,
    replies,
    prompts,
    async reply(_target: string, message: OutboundMessage) {
      replies.push(message);
      sent.push({ kind: "reply", text: message.text });
    },
    async prompt(_target: string, message: OutboundPrompt) {
      next += 1;
      prompts.push({ id: next, text: message.text, buttons: message.buttons });
      sent.push({ kind: "prompt", id: next, text: message.text, buttons: message.buttons });
      return next;
    },
    async edit(_target: string, messageId: number, message: OutboundPrompt) {
      sent.push({ kind: "edit", id: messageId, text: message.text, buttons: message.buttons });
    },
    async answerCallback(id: string, text?: string) {
      sent.push({ kind: "answer", id, answer: text });
    },
  };
}

/** Buttons of the last prompt, flattened to their callback data and labels. */
export function lastButtons(adapter: FakeAdapter): Array<{ text: string; data: string }> {
  const last = [...adapter.sent]
    .reverse()
    .find((item) => item.buttons !== undefined && item.buttons.length > 0);
  return (last?.buttons ?? [])
    .flat()
    .map((button) => ({ text: button.text, data: button.callbackData }));
}

export function textMessage(text: string, updateId: string, chatId = CHAT): InboundMessage {
  return {
    channel: "telegram",
    externalUpdateId: updateId,
    externalMessageId: `m${updateId}`,
    senderExternalId: chatId,
    chatType: "private",
    text,
    attachments: [],
    sentAt: NOW.toISOString(),
  };
}

export function tap(
  data: string,
  updateId: string,
  messageId = 100,
  chatId = CHAT,
): InboundCallback {
  return {
    channel: "telegram",
    externalCallbackId: `cb${updateId}`,
    externalUpdateId: updateId,
    senderExternalId: chatId,
    chatExternalId: chatId,
    chatType: "private",
    messageId,
    data,
  };
}

export function docTriage(
  overrides: Partial<DocumentTriage & { linkedSaleId: string | null }> & { documentId: string },
): DocumentTriage & { linkedSaleId: string | null } {
  return {
    channel: "telegram",
    channelCaption: null,
    actorUserId: ADMIN,
    processingStatus: "processed",
    linkStatus: "unlinked",
    reviewItemId: `review-${overrides.documentId}`,
    reviewStatus: "pending",
    linkedSaleId: null,
    extractionStatus: "succeeded",
    fields: null,
    ...overrides,
  };
}
