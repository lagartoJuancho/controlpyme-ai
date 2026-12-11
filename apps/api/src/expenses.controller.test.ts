import { afterEach, describe, expect, it } from "vitest";
import { FakeWorkOSClient } from "@controlpyme/access";
import { parseRuntimeConfig } from "@controlpyme/config";
import { startObservability, type ObservabilityRuntime } from "@controlpyme/observability";
import {
  ExpenseRuleError,
  IdempotencyConflictError,
  PaymentError,
  createInMemoryPreTenantAccess,
  type CatalogRead,
  type ConfirmedExpense,
  type ExpenseConfirmation,
  type InMemoryPreTenantAccess,
  type RecurringExpenseTemplate,
} from "@controlpyme/persistence";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { createApiApp } from "./server.js";
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER,
  OAUTH_STATE_COOKIE,
  PKCE_COOKIE,
} from "./auth.controller.js";
import { CSRF_FORBIDDEN } from "./csrf.guard.js";
import { CATALOG_FORBIDDEN } from "./role.guard.js";
import { SESSION_COOKIE_NAME } from "./session.guard.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const SUPPLIER = "55555555-5555-4555-8555-555555555555";
const EXPENSE = "88888888-8888-4888-8888-888888888888";
const ACCOUNT = "66666666-6666-4666-8666-666666666666";
const CANJE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const COMMAND = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PAYABLE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PAYMENT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const MOVEMENT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const TEMPLATE = "12121212-1212-4121-8121-121212121212";
const PAYABLE_EXPENSE = "13131313-1313-4131-8131-131313131313";

let app: NestFastifyApplication | undefined;
let observability: ObservabilityRuntime | undefined;

describe("expense HTTP", () => {
  it("does not list every expense payment to a seller", async () => {
    const seller = await boot("SELLER", catalog());
    const response = await seller.http.inject({
      method: "GET",
      url: "/expenses/payments",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${seller.session}` },
    });
    expect(response.statusCode).toBe(403);
  });

  afterEach(async () => {
    if (app !== undefined) {
      await app.close();
      app = undefined;
    }
    if (observability !== undefined) {
      await observability.shutdown();
      observability = undefined;
    }
  });

  it("lets an operator confirm invoice A and keeps the entered VAT as a fiscal credit", async () => {
    const seen: ExpenseConfirmation[] = [];
    const operator = await boot("OPERATOR", catalog({ confirmExpense: recordExpense(seen) }));
    const headers = writeHeaders(operator);
    const body = expenseA();
    const created = await operator.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...headers, "idempotency-key": "expense-a" },
      payload: body,
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      replayed: false,
      expense: {
        invoiceKind: "A",
        vatComputable: true,
        netAmountMinor: "100000",
        vatAmountMinor: "21000",
        totalAmountMinor: "121000",
        economicAmountMinor: "100000",
        payableOpenAmountMinor: "121000",
        cashMoved: false,
      },
    });
    expect(seen[0]).toMatchObject({
      workspaceId: WORKSPACE,
      actorId: USER,
      supplierPartyId: SUPPLIER,
      invoiceKind: "A",
    });
    expect(seen[0]?.totalAmountMinor).toBeUndefined();

    const replayed = await operator.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...headers, "idempotency-key": "expense-a" },
      payload: body,
    });
    expect(replayed.json()).toMatchObject({ replayed: true });
    expect(seen).toHaveLength(1);

    const conflict = await operator.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...headers, "idempotency-key": "expense-a" },
      payload: { ...body, vatAmountMinor: "0" },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ error: "Esa clave ya se usó con otros datos." });
    expect(JSON.stringify(conflict.json())).not.toMatch(/fingerprint|idempotency key was/i);

    const missingKey = await operator.http.inject({
      method: "POST",
      url: "/expenses",
      headers: writeHeaders(operator),
      payload: body,
    });
    expect(missingKey.statusCode).toBe(400);
    expect(missingKey.json()).toEqual({ error: "La clave de idempotencia no es válida." });

    const missing = await operator.http.inject({
      method: "POST",
      url: "/expenses",
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${operator.session}`,
        "idempotency-key": "expense-b",
      },
      payload: body,
    });
    expect(missing.statusCode).toBe(403);
    expect(missing.json()).toEqual(CSRF_FORBIDDEN);

    const seller = await boot("SELLER", catalog());
    const denied = await seller.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...writeHeaders(seller), "idempotency-key": "expense-c" },
      payload: body,
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual(CATALOG_FORBIDDEN);

    const owner = await boot("OWNER", catalog());
    const ownerDenied = await owner.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...writeHeaders(owner), "idempotency-key": "expense-owner" },
      payload: body,
    });
    expect(ownerDenied.statusCode).toBe(403);
    expect(ownerDenied.json()).toEqual(CATALOG_FORBIDDEN);
  });

  it("treats invoice C as the whole expense and pays it from a money account", async () => {
    const admin = await boot(
      "ADMIN",
      catalog({
        listConfirmedExpenses: async () => [
          confirmedExpense({ invoiceKind: "C", vatComputable: false, vatAmountMinor: "0" }),
        ],
        confirmExpense: async (input) => ({
          replayed: false,
          commandId: COMMAND,
          result: confirmedExpense({
            invoiceKind: "C",
            vatComputable: false,
            netAmountMinor: input.totalAmountMinor ?? "0",
            vatAmountMinor: "0",
            totalAmountMinor: input.totalAmountMinor ?? "0",
            economicAmountMinor: input.totalAmountMinor ?? "0",
            payableOpenAmountMinor: input.totalAmountMinor ?? "0",
          }),
        }),
        recordPayment: async (input) => {
          if (input.financialAccountId === CANJE) {
            throw new PaymentError("canje is not a payment and does not move cash");
          }
          return {
            replayed: false,
            commandId: COMMAND,
            result: {
              paymentId: input.paymentId,
              supplierPartyId: input.supplierPartyId,
              financialAccountId: input.financialAccountId,
              accountKind: "cash" as const,
              currency: input.currency,
              amountMinor: input.amountMinor,
              allocatedAmountMinor: "50000",
              unallocatedAmountMinor: "71000",
              paymentDate: input.paymentDate,
              note: null,
              cashMoved: true as const,
              cashMovementId: MOVEMENT,
              allocations: input.allocations.map((allocation) => ({
                expenseId: allocation.expenseId,
                amountMinor: allocation.amountMinor,
                payableOpenAmountMinor: "71000",
                paymentState: "partial" as const,
              })),
            },
          };
        },
      }),
    );
    const list = await admin.http.inject({
      method: "GET",
      url: "/expenses",
      headers: { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([
      expect.objectContaining({
        expenseId: EXPENSE,
        invoiceKind: "C",
        vatComputable: false,
        payableOpenAmountMinor: "121000",
      }),
    ]);

    const created = await admin.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...writeHeaders(admin), "idempotency-key": "expense-c" },
      payload: expenseC(),
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      expense: {
        invoiceKind: "C",
        vatComputable: false,
        netAmountMinor: "80000",
        vatAmountMinor: "0",
        economicAmountMinor: "80000",
        cashMoved: false,
      },
    });

    const paid = await admin.http.inject({
      method: "POST",
      url: "/expenses/payments",
      headers: { ...writeHeaders(admin), "idempotency-key": "pay-1" },
      payload: paymentBody(),
    });
    expect(paid.statusCode).toBe(200);
    expect(paid.json()).toMatchObject({
      payment: { accountKind: "cash", cashMoved: true, unallocatedAmountMinor: "71000" },
    });

    const canje = await admin.http.inject({
      method: "POST",
      url: "/expenses/payments",
      headers: { ...writeHeaders(admin), "idempotency-key": "pay-canje" },
      payload: { ...paymentBody(), financialAccountId: CANJE },
    });
    expect(canje.statusCode).toBe(422);
    expect(canje.json()).toEqual({ error: "No se pudo guardar." });
    expect(JSON.stringify(canje.json())).not.toMatch(/canje/);

    const seller = await boot("SELLER", catalog());
    const denied = await seller.http.inject({
      method: "POST",
      url: "/expenses/payments",
      headers: { ...writeHeaders(seller), "idempotency-key": "pay-seller" },
      payload: paymentBody(),
    });
    expect(denied.statusCode).toBe(403);
  });
});

describe("fixed expense HTTP", () => {
  afterEach(async () => {
    if (app !== undefined) {
      await app.close();
      app = undefined;
    }
    if (observability !== undefined) {
      await observability.shutdown();
      observability = undefined;
    }
  });

  it("records an expense a partner paid: the partner passes through and no payable is returned", async () => {
    const seen: ExpenseConfirmation[] = [];
    const payer = "77777777-7777-4777-8777-777777777777";
    const operator = await boot(
      "OPERATOR",
      catalog({
        confirmExpense: async (input) => {
          seen.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: confirmedExpense({
              paymentState: "paid_by_partner",
              payableId: null,
              payableOpenAmountMinor: "0",
              paidByPartnerId: payer,
              paidByPartnerName: "Socio Norte",
            }),
          };
        },
      }),
    );
    const created = await operator.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...writeHeaders(operator), "idempotency-key": "expense-partner" },
      payload: { ...expenseA(), paidByPartnerPartyId: payer },
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      expense: {
        paymentState: "paid_by_partner",
        payableId: null,
        payableOpenAmountMinor: "0",
        paidByPartnerName: "Socio Norte",
        cashMoved: false,
      },
    });
    expect(seen[0]?.paidByPartnerPartyId).toBe(payer);
  });

  it("filters expenses by cost type and rejects an unknown filter", async () => {
    const admin = await boot(
      "ADMIN",
      catalog({
        listConfirmedExpenses: async () => [
          confirmedExpense({
            expenseId: EXPENSE,
            costType: "fixed",
            recurringTemplateId: TEMPLATE,
          }),
          confirmedExpense({ expenseId: PAYABLE_EXPENSE, costType: "variable" }),
        ],
      }),
    );
    const headers = { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` };
    const fixed = await admin.http.inject({
      method: "GET",
      url: "/expenses?costType=fixed",
      headers,
    });
    expect(fixed.json().map((item: { expenseId: string }) => item.expenseId)).toEqual([EXPENSE]);
    const unknown = await admin.http.inject({
      method: "GET",
      url: "/expenses?costType=monthly",
      headers,
    });
    expect(unknown.statusCode).toBe(400);
  });

  it("confirms a fixed expense that names its template and maps a rule violation to 422", async () => {
    const seen: ExpenseConfirmation[] = [];
    const operator = await boot(
      "OPERATOR",
      catalog({
        confirmExpense: async (input) => {
          seen.push(input);
          return {
            replayed: false,
            commandId: COMMAND,
            result: confirmedExpense({
              costType: input.costType ?? "variable",
              recurringTemplateId: input.recurringTemplateId ?? null,
            }),
          };
        },
      }),
    );
    const headers = { ...writeHeaders(operator), "idempotency-key": "fixed-1" };
    const created = await operator.http.inject({
      method: "POST",
      url: "/expenses",
      headers,
      payload: { ...expenseC(), costType: "fixed", recurringTemplateId: TEMPLATE },
    });
    expect(created.statusCode).toBe(200);
    expect(created.json()).toMatchObject({
      expense: { costType: "fixed", recurringTemplateId: TEMPLATE },
    });
    expect(seen[0]).toMatchObject({ costType: "fixed", recurringTemplateId: TEMPLATE });

    const inactive = await boot(
      "OPERATOR",
      catalog({
        confirmExpense: async () => {
          throw new ExpenseRuleError("La plantilla de gasto fijo no existe o está inactiva.");
        },
      }),
    );
    const rejected = await inactive.http.inject({
      method: "POST",
      url: "/expenses",
      headers: { ...writeHeaders(inactive), "idempotency-key": "fixed-2" },
      payload: { ...expenseC(), costType: "fixed", recurringTemplateId: TEMPLATE },
    });
    expect(rejected.statusCode).toBe(422);
    expect(rejected.json()).toEqual({
      error: "La plantilla de gasto fijo no existe o está inactiva.",
    });
  });

  it("lists templates and the monthly view, and validates the month", async () => {
    const admin = await boot(
      "ADMIN",
      catalog({
        listRecurringExpenseTemplates: async () => [template()],
        readMonthlyRecurringExpenses: async (_workspace, range) => ({
          year: range.year,
          month: range.month,
          rows: [
            {
              ...template(),
              status: "missing",
              loadedAmountMinor: "0",
              expenses: [],
            },
          ],
        }),
      }),
    );
    const headers = { cookie: `${SESSION_COOKIE_NAME}=${admin.session}` };
    const list = await admin.http.inject({
      method: "GET",
      url: "/expenses/fixed-templates",
      headers,
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([template()]);

    const monthly = await admin.http.inject({
      method: "GET",
      url: "/expenses/fixed-templates/monthly?year=2026&month=12",
      headers,
    });
    expect(monthly.statusCode).toBe(200);
    expect(monthly.json()).toMatchObject({
      year: 2026,
      month: 12,
      rows: [{ templateId: TEMPLATE, status: "missing", loadedAmountMinor: "0" }],
    });
    const missingMonth = await admin.http.inject({
      method: "GET",
      url: "/expenses/fixed-templates/monthly?year=2026",
      headers,
    });
    expect(missingMonth.statusCode).toBe(400);
    const thirteenth = await admin.http.inject({
      method: "GET",
      url: "/expenses/fixed-templates/monthly?year=2026&month=13",
      headers,
    });
    expect(thirteenth.statusCode).toBe(400);
  });

  it("creates and updates templates with an idempotency key and a client template id", async () => {
    const created: RecurringExpenseTemplate[] = [];
    const admin = await boot(
      "ADMIN",
      catalog({
        createRecurringExpenseTemplate: async (input) => {
          const result = { ...template(), templateId: input.templateId, name: input.name };
          created.push(result);
          return { replayed: false, commandId: COMMAND, result };
        },
        updateRecurringExpenseTemplate: async (input) => ({
          replayed: false,
          commandId: COMMAND,
          result: { ...template(), templateId: input.templateId, active: input.active ?? true },
        }),
      }),
    );
    const headers = writeHeaders(admin);
    const body = { name: "Luz", category: "Servicios", expectedAmountMinor: "45000" };
    const create = await admin.http.inject({
      method: "POST",
      url: "/expenses/fixed-templates",
      headers: { ...headers, "idempotency-key": "template-create-1" },
      payload: { ...body, templateId: TEMPLATE },
    });
    expect(create.statusCode).toBe(200);
    expect(create.json()).toMatchObject({ template: { templateId: TEMPLATE, name: "Luz" } });
    expect(created[0]).toMatchObject({ templateId: TEMPLATE });

    const withoutId = await admin.http.inject({
      method: "POST",
      url: "/expenses/fixed-templates",
      headers: { ...headers, "idempotency-key": "template-create-2" },
      payload: body,
    });
    expect(withoutId.statusCode).toBe(400);

    const badAmount = await admin.http.inject({
      method: "POST",
      url: "/expenses/fixed-templates",
      headers: { ...headers, "idempotency-key": "template-create-3" },
      payload: { ...body, templateId: TEMPLATE, expectedAmountMinor: "-1" },
    });
    expect(badAmount.statusCode).toBe(400);

    const deactivate = await admin.http.inject({
      method: "PATCH",
      url: `/expenses/fixed-templates/${TEMPLATE}`,
      headers: { ...headers, "idempotency-key": "template-patch-1" },
      payload: { name: "Luz", active: false },
    });
    expect(deactivate.statusCode).toBe(200);
    expect(deactivate.json()).toMatchObject({ template: { active: false } });

    const badId = await admin.http.inject({
      method: "PATCH",
      url: "/expenses/fixed-templates/not-a-template",
      headers: { ...headers, "idempotency-key": "template-patch-2" },
      payload: { name: "Luz" },
    });
    expect(badId.statusCode).toBe(400);
  });

  it("does not let a seller create or change a template", async () => {
    const seller = await boot("SELLER", catalog());
    const denied = await seller.http.inject({
      method: "POST",
      url: "/expenses/fixed-templates",
      headers: { ...writeHeaders(seller), "idempotency-key": "template-seller" },
      payload: { name: "Luz", templateId: TEMPLATE },
    });
    expect(denied.statusCode).toBe(403);
  });
});

function template(overrides: Partial<RecurringExpenseTemplate> = {}): RecurringExpenseTemplate {
  return {
    templateId: TEMPLATE,
    name: "Alquiler oficina",
    category: "Alquiler",
    defaultSupplierPartyId: SUPPLIER,
    defaultSupplierName: "Inmobiliaria Sur",
    expectedAmountMinor: "150000",
    active: true,
    ...overrides,
  };
}

function recordExpense(seen: ExpenseConfirmation[]): CatalogRead["confirmExpense"] {
  return async (input) => {
    const previous = seen.find((item) => item.idempotencyKey === input.idempotencyKey);
    if (previous !== undefined && previous.vatAmountMinor !== input.vatAmountMinor) {
      throw new IdempotencyConflictError();
    }
    if (previous === undefined) {
      seen.push(input);
    }
    const net = BigInt(input.netAmountMinor ?? "0");
    const vat = BigInt(input.vatAmountMinor ?? "0");
    return {
      replayed: previous !== undefined,
      commandId: COMMAND,
      result: confirmedExpense({
        netAmountMinor: net.toString(),
        vatAmountMinor: vat.toString(),
        totalAmountMinor: (net + vat).toString(),
        economicAmountMinor: net.toString(),
        payableOpenAmountMinor: (net + vat).toString(),
      }),
    };
  };
}

function confirmedExpense(overrides: Partial<ConfirmedExpense> = {}): ConfirmedExpense {
  return {
    expenseId: EXPENSE,
    supplierPartyId: SUPPLIER,
    description: "Repuesto",
    category: null,
    expenseDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedPaymentDate: "2026-12-20",
    currency: "ARS",
    invoiceKind: "A",
    vatComputable: true,
    netAmountMinor: "100000",
    vatAmountMinor: "21000",
    totalAmountMinor: "121000",
    economicAmountMinor: "100000",
    paymentState: "pending",
    payableId: PAYABLE,
    payableOpenAmountMinor: "121000",
    cashMoved: false,
    costType: "variable",
    recurringTemplateId: null,
    paidByPartnerId: null,
    paidByPartnerName: null,
    ...overrides,
  };
}

function expenseA() {
  return {
    expenseId: EXPENSE,
    supplierPartyId: SUPPLIER,
    description: "Repuesto",
    expenseDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedPaymentDate: "2026-12-20",
    currency: "ARS",
    invoiceKind: "A",
    netAmountMinor: "100000",
    vatAmountMinor: "21000",
  };
}

function expenseC() {
  return {
    expenseId: EXPENSE,
    supplierPartyId: SUPPLIER,
    description: "Flete",
    expenseDate: "2026-12-09",
    dueDate: "2026-12-20",
    expectedPaymentDate: "2026-12-20",
    currency: "ARS",
    invoiceKind: "C",
    totalAmountMinor: "80000",
  };
}

function paymentBody() {
  return {
    paymentId: PAYMENT,
    supplierPartyId: SUPPLIER,
    financialAccountId: ACCOUNT,
    amountMinor: "121000",
    paymentDate: "2026-12-09",
    currency: "ARS",
    allocations: [{ expenseId: EXPENSE, amountMinor: "50000" }],
  };
}

function catalog(overrides: Partial<CatalogRead> = {}): CatalogRead {
  return {
    listCustomers: async () => [],
    listSellers: async () => [],
    listSuppliers: async () => [],
    listPartners: async () => [],
    readCompanyProfile: async () => null,
    updateCompanyProfile: async () => {
      throw new Error("not used");
    },
    listAccounts: async () => [],
    listBalances: async () => [],
    readConsolidatedCash: async () => "0",
    resolveSeller: async (workspaceId, userId) =>
      workspaceId === WORKSPACE && userId === USER
        ? { outcome: "resolved", sellerId: "44444444-4444-4444-8444-444444444444" }
        : { outcome: "absent" },
    registerParty: async () => {
      throw new Error("not used");
    },
    openFinancialAccount: async () => {
      throw new Error("not used");
    },
    listConfirmedSales: async () => [],
    confirmSale: async () => {
      throw new Error("not used");
    },
    correctConfirmedSale: async () => {
      throw new Error("not used");
    },
    voidConfirmedSale: async () => {
      throw new Error("not used");
    },
    recordCollection: async () => {
      throw new Error("not used");
    },
    listCollections: async () => [],
    listExpensePayments: async () => [],
    listCommissionPayments: async () => [],
    listCashbook: async () => [],
    listReceivedChecks: async () => [],
    depositReceivedCheck: async () => {
      throw new Error("not used");
    },
    clearReceivedCheck: async () => {
      throw new Error("not used");
    },
    bounceReceivedCheck: async () => {
      throw new Error("not used");
    },
    listPendingSaleProposals: async () => [],
    submitSaleProposal: async () => {
      throw new Error("not used");
    },
    correctSaleProposal: async () => {
      throw new Error("not used");
    },
    confirmSaleProposal: async () => {
      throw new Error("not used");
    },
    rejectSaleProposal: async () => {
      throw new Error("not used");
    },
    listConfirmedExpenses: async () => [],
    confirmExpense: async () => {
      throw new Error("not used");
    },
    recordPayment: async () => {
      throw new Error("not used");
    },
    listOpeningBalances: async () => [],
    listPartnerWithdrawals: async () => [],
    listAccountTransfers: async () => [],
    recordOpeningBalance: async () => {
      throw new Error("not used");
    },
    recordPartnerWithdrawal: async () => {
      throw new Error("not used");
    },
    recordAccountTransfer: async () => {
      throw new Error("not used");
    },
    listSellerCommissionRates: async () => [],
    setSellerCommissionRate: async () => {
      throw new Error("not used");
    },
    listSaleCommissions: async () => [],
    recordCommissionPayment: async () => {
      throw new Error("not used");
    },
    listDocuments: async () => [],
    readDocumentFile: async () => {
      throw new Error("not used");
    },
    receiveDocument: async () => {
      throw new Error("not used");
    },
    listPendingDocumentReviews: async () => [],
    claimDocumentExtraction: async () => null,
    saveDocumentExtraction: async () => {
      throw new Error("not used");
    },
    readTelegramLinkStatus: async () => ({ linked: false, externalUsername: null, linkedAt: null }),
    issueTelegramLinkCode: async () => {
      throw new Error("catalog writes are unavailable");
    },
    revokeTelegramLink: async () => {},
    messagingUpdateOutcome: async () => null,
    rememberMessagingUpdate: async (input) => input.outcome,
    consumeTelegramLinkCode: async () => "link_rejected" as const,
    resolveTelegramSender: async () => null,
    reprocessDocument: async () => {
      throw new Error("not used");
    },
    linkDocumentReview: async () => {
      throw new Error("not used");
    },
    discardDocumentReview: async () => {
      throw new Error("not used");
    },
    readOperationalDashboard: async () => {
      throw new Error("not used");
    },
    close: async () => {},
    ...overrides,
  };
}

function writeHeaders(session: { session: string; csrf: string }) {
  return {
    cookie: `${SESSION_COOKIE_NAME}=${session.session}; ${CSRF_COOKIE_NAME}=${session.csrf}`,
    [CSRF_HEADER]: session.csrf,
  };
}

async function boot(role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER", catalogRead: CatalogRead) {
  if (app !== undefined) {
    await app.close();
    app = undefined;
  }
  if (observability !== undefined) {
    await observability.shutdown();
    observability = undefined;
  }
  const access = createInMemoryPreTenantAccess();
  await seed(access, role);
  const workos = new FakeWorkOSClient();
  workos.registerCode("good", {
    userId: "user_1",
    email: "ada@example.com",
    organizationId: "org_1",
    sessionId: "sid_expense_1",
  });
  observability = startObservability({
    serviceName: "cpy-api",
    environment: "test",
    mode: "disabled",
  });
  const config = parseRuntimeConfig({
    APP_ENV: "test",
    SERVICE_NAME: "cpy-api",
    HTTP_PORT: "0",
  });
  app = await createApiApp(config, observability, {
    preTenant: access,
    workosClient: workos,
    catalog: catalogRead,
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const http = app.getHttpAdapter().getInstance();
  const login = await http.inject({ method: "GET", url: "/auth/login" });
  const state = cookieValue(login.headers, OAUTH_STATE_COOKIE);
  const verifier = cookieValue(login.headers, PKCE_COOKIE);
  const callback = await http.inject({
    method: "GET",
    url: `/auth/callback?code=good&state=${encodeURIComponent(state)}`,
    headers: { cookie: `${OAUTH_STATE_COOKIE}=${state}; ${PKCE_COOKIE}=${verifier}` },
  });
  expect(callback.statusCode).toBe(302);
  return {
    http,
    session: cookieValue(callback.headers, SESSION_COOKIE_NAME),
    csrf: cookieValue(callback.headers, CSRF_COOKIE_NAME),
  };
}

async function seed(
  access: InMemoryPreTenantAccess,
  role: "ADMIN" | "OPERATOR" | "OWNER" | "SELLER",
) {
  await access.insertWorkspace({ id: WORKSPACE, name: "Acme", workosOrganizationId: "org_1" });
  await access.insertUser({
    id: USER,
    workosUserId: "user_1",
    email: "ada@example.com",
    name: "Ada",
  });
  await access.insertMembership({
    userId: USER,
    workspaceId: WORKSPACE,
    role,
    status: "ACTIVE",
    authorizationVersion: 1,
  });
}

function cookieValue(headers: Record<string, unknown>, name: string): string {
  const raw = headers["set-cookie"];
  const lines = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? [raw] : [];
  const line = lines.find((item) => item.startsWith(`${name}=`));
  return line === undefined ? "" : (line.split(";")[0] ?? "").slice(name.length + 1);
}
