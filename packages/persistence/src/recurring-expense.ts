/**
 * Recurring expense templates (EP-14-013): the fixed costs the company expects
 * each month, such as rent, power or internet. A template is a forecast. It never
 * becomes an expense on its own. An expense loaded with the template id is the
 * real one, and the monthly view reads which templates already have one.
 *
 * Writes need an active admin or operator and run as idempotent commands, so each
 * change is audited. Templates are deactivated, not deleted, so past months keep
 * their links. Reads run in a read-only TenantDbContext.
 */
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { ExpenseRuleError } from "./expense.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const MAX_MINOR = 9223372036854775807n;
const MAX_NAME = 120;
const MAX_CATEGORY = 80;

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export type RecurringExpenseTemplateFields = {
  readonly name: string;
  readonly category?: string;
  readonly defaultSupplierPartyId?: string;
  readonly expectedAmountMinor?: string;
  readonly active?: boolean;
};

export type RecurringExpenseTemplateCreation = CommandIdentity &
  RecurringExpenseTemplateFields & { readonly templateId: string };

export type RecurringExpenseTemplateUpdate = CommandIdentity &
  RecurringExpenseTemplateFields & { readonly templateId: string };

export type RecurringExpenseTemplate = {
  readonly templateId: string;
  readonly name: string;
  readonly category: string | null;
  readonly defaultSupplierPartyId: string | null;
  readonly defaultSupplierName: string | null;
  readonly expectedAmountMinor: string | null;
  readonly active: boolean;
};

export type MonthlyRecurringExpense = {
  readonly templateId: string;
  readonly name: string;
  readonly category: string | null;
  readonly defaultSupplierPartyId: string | null;
  readonly defaultSupplierName: string | null;
  readonly expectedAmountMinor: string | null;
  /** loaded when at least one expense of the month names the template. */
  readonly status: "loaded" | "missing";
  readonly loadedAmountMinor: string;
  readonly expenses: readonly {
    readonly expenseId: string;
    readonly expenseDate: string;
    readonly description: string;
    readonly totalAmountMinor: string;
  }[];
};

export type MonthlyRecurringExpenses = {
  readonly year: number;
  readonly month: number;
  readonly rows: readonly MonthlyRecurringExpense[];
};

type TemplateRow = {
  template_id: string;
  name: string;
  category: string | null;
  default_supplier_party_id: string | null;
  default_supplier_name: string | null;
  expected_amount_minor: string | null;
  active: boolean;
};

const TEMPLATE_SELECT = `SELECT
         template.id::text AS template_id,
         template.name,
         template.category,
         template.default_supplier_id::text AS default_supplier_party_id,
         supplier_party.display_name AS default_supplier_name,
         template.expected_amount_minor::text AS expected_amount_minor,
         template.active
       FROM expenses.recurring_expense_template AS template
       LEFT JOIN parties.party AS supplier_party
         ON supplier_party.workspace_id = template.workspace_id
        AND supplier_party.id = template.default_supplier_id`;

export async function listRecurringExpenseTemplates(
  pool: pg.Pool,
  workspaceId: string,
  actorId?: string,
): Promise<readonly RecurringExpenseTemplate[]> {
  requireToken(workspaceId, "workspaceId");
  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId,
        ...(actorId === undefined ? {} : { actorId: requireToken(actorId, "actorId") }),
      },
      readOnly: true,
    },
    async (client) => {
      const result = await client.query<TemplateRow>(
        `${TEMPLATE_SELECT}
         WHERE template.workspace_id = $1
         ORDER BY template.active DESC, template.name, template.id`,
        [workspaceId],
      );
      return result.rows.map(templateFrom);
    },
  );
}

export async function createRecurringExpenseTemplate(
  pool: pg.Pool,
  input: RecurringExpenseTemplateCreation,
): Promise<CommandSuccess<RecurringExpenseTemplate>> {
  const prepared = prepareTemplate(input, "actorId is required to create a recurring template");
  return executeCommand(
    pool,
    commandSpec(
      input,
      prepared,
      "expenses.recurring_template.create",
      "expenses.recurring_template.created",
    ),
    async (client) => {
      await requireWriter(client, input.workspaceId, prepared.actorId);
      await requireActiveSupplierWhenSet(
        client,
        input.workspaceId,
        prepared.defaultSupplierPartyId,
      );
      await client.query(
        `INSERT INTO expenses.recurring_expense_template (
           workspace_id, id, name, category, default_supplier_id, expected_amount_minor, active
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          input.workspaceId,
          prepared.templateId,
          prepared.name,
          prepared.category,
          prepared.defaultSupplierPartyId,
          prepared.expectedAmountMinor,
          prepared.active,
        ],
      );
      return readTemplate(client, input.workspaceId, prepared.templateId);
    },
  );
}

export async function updateRecurringExpenseTemplate(
  pool: pg.Pool,
  input: RecurringExpenseTemplateUpdate,
): Promise<CommandSuccess<RecurringExpenseTemplate>> {
  const prepared = prepareTemplate(input, "actorId is required to update a recurring template");
  return executeCommand(
    pool,
    commandSpec(
      input,
      prepared,
      "expenses.recurring_template.update",
      "expenses.recurring_template.updated",
    ),
    async (client) => {
      await requireWriter(client, input.workspaceId, prepared.actorId);
      await requireActiveSupplierWhenSet(
        client,
        input.workspaceId,
        prepared.defaultSupplierPartyId,
      );
      const updated = await client.query(
        `UPDATE expenses.recurring_expense_template
         SET name = $3, category = $4, default_supplier_id = $5,
             expected_amount_minor = $6, active = $7, updated_at = now()
         WHERE workspace_id = $1 AND id = $2`,
        [
          input.workspaceId,
          prepared.templateId,
          prepared.name,
          prepared.category,
          prepared.defaultSupplierPartyId,
          prepared.expectedAmountMinor,
          prepared.active,
        ],
      );
      if ((updated.rowCount ?? 0) !== 1) {
        throw new ExpenseRuleError("La plantilla de gasto fijo no existe.");
      }
      return readTemplate(client, input.workspaceId, prepared.templateId);
    },
  );
}

/**
 * The monthly view: every active template against the expenses loaded for that
 * month. A template is loaded when at least one expense dated in the month names it.
 */
export async function readMonthlyRecurringExpenses(
  pool: pg.Pool,
  workspaceId: string,
  range: { year: number; month: number },
  actorId?: string,
): Promise<MonthlyRecurringExpenses> {
  requireToken(workspaceId, "workspaceId");
  const period = requireMonth(range);
  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId,
        ...(actorId === undefined ? {} : { actorId: requireToken(actorId, "actorId") }),
      },
      readOnly: true,
    },
    async (client) => {
      const templates = await client.query<TemplateRow>(
        `${TEMPLATE_SELECT}
         WHERE template.workspace_id = $1 AND template.active
         ORDER BY template.name, template.id`,
        [workspaceId],
      );
      const loaded = await client.query<{
        expense_id: string;
        template_id: string;
        expense_date: string;
        description: string;
        total_amount_minor: string;
      }>(
        `SELECT expense.id::text AS expense_id,
                expense.recurring_template_id::text AS template_id,
                expense.expense_date::text AS expense_date,
                expense.description,
                expense.total_amount_minor::text AS total_amount_minor
         FROM expenses.expense AS expense
         WHERE expense.workspace_id = $1
           AND expense.recurring_template_id IS NOT NULL
           AND EXTRACT(YEAR FROM expense.expense_date) = $2
           AND EXTRACT(MONTH FROM expense.expense_date) = $3
         ORDER BY expense.expense_date, expense.id`,
        [workspaceId, period.year, period.month],
      );
      const byTemplate = new Map<string, MonthlyRecurringExpense["expenses"][number][]>();
      for (const row of loaded.rows) {
        const list = byTemplate.get(row.template_id) ?? [];
        list.push({
          expenseId: row.expense_id,
          expenseDate: row.expense_date,
          description: row.description,
          totalAmountMinor: row.total_amount_minor,
        });
        byTemplate.set(row.template_id, list);
      }
      return {
        year: period.year,
        month: period.month,
        rows: templates.rows.map((template) => {
          const base = templateFrom(template);
          const expenses = byTemplate.get(base.templateId) ?? [];
          const total = expenses.reduce((sum, item) => sum + BigInt(item.totalAmountMinor), 0n);
          return {
            templateId: base.templateId,
            name: base.name,
            category: base.category,
            defaultSupplierPartyId: base.defaultSupplierPartyId,
            defaultSupplierName: base.defaultSupplierName,
            expectedAmountMinor: base.expectedAmountMinor,
            status: expenses.length > 0 ? "loaded" : "missing",
            loadedAmountMinor: total.toString(),
            expenses,
          };
        }),
      };
    },
  );
}

async function readTemplate(
  client: pg.PoolClient,
  workspaceId: string,
  templateId: string,
): Promise<RecurringExpenseTemplate> {
  const result = await client.query<TemplateRow>(
    `${TEMPLATE_SELECT} WHERE template.workspace_id = $1 AND template.id = $2`,
    [workspaceId, templateId],
  );
  const row = result.rows[0];
  if (row === undefined) {
    throw new ExpenseRuleError("La plantilla de gasto fijo no existe.");
  }
  return templateFrom(row);
}

function templateFrom(row: TemplateRow): RecurringExpenseTemplate {
  return {
    templateId: row.template_id,
    name: row.name,
    category: row.category,
    defaultSupplierPartyId: row.default_supplier_party_id,
    defaultSupplierName: row.default_supplier_name,
    expectedAmountMinor: row.expected_amount_minor,
    active: row.active,
  };
}

type PreparedTemplate = {
  actorId: string;
  templateId: string;
  name: string;
  category: string | null;
  defaultSupplierPartyId: string | null;
  expectedAmountMinor: string | null;
  active: boolean;
};

function prepareTemplate(
  input: RecurringExpenseTemplateFields & { templateId: string; actorId?: string },
  actorMessage: string,
): PreparedTemplate {
  if (input.actorId === undefined) {
    throw new CommandInputError(actorMessage);
  }
  const name = input.name.trim();
  if (name === "" || name.length > MAX_NAME) {
    throw new CommandInputError(`name is required and must be at most ${MAX_NAME} characters`);
  }
  const category = input.category?.trim() ?? "";
  if (category.length > MAX_CATEGORY) {
    throw new CommandInputError(`category must be at most ${MAX_CATEGORY} characters`);
  }
  let expectedAmountMinor: string | null = null;
  if (input.expectedAmountMinor !== undefined) {
    if (!/^(0|[1-9][0-9]*)$/.test(input.expectedAmountMinor)) {
      throw new CommandInputError(
        "expectedAmountMinor must be a non-negative integer minor amount",
      );
    }
    if (BigInt(input.expectedAmountMinor) > MAX_MINOR) {
      throw new CommandInputError("expectedAmountMinor must fit a money amount");
    }
    expectedAmountMinor = input.expectedAmountMinor;
  }
  return {
    actorId: requireToken(input.actorId, "actorId"),
    templateId: requireToken(input.templateId, "templateId"),
    name,
    category: category === "" ? null : category,
    defaultSupplierPartyId:
      input.defaultSupplierPartyId === undefined
        ? null
        : requireToken(input.defaultSupplierPartyId, "defaultSupplierPartyId"),
    expectedAmountMinor,
    active: input.active ?? true,
  };
}

function commandSpec(
  input: CommandIdentity,
  prepared: PreparedTemplate,
  action: string,
  outboxType: string,
) {
  return {
    workspaceId: input.workspaceId,
    actorId: prepared.actorId,
    idempotencyKey: input.idempotencyKey,
    commandId: input.commandId,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
    scope: "expenses.recurring_template",
    action,
    subjectType: "recurring_expense_template",
    subjectId: prepared.templateId,
    outboxType,
    payload: {
      templateId: prepared.templateId,
      name: prepared.name,
      category: prepared.category,
      defaultSupplierPartyId: prepared.defaultSupplierPartyId,
      expectedAmountMinor: prepared.expectedAmountMinor,
      active: prepared.active,
    },
  };
}

async function requireWriter(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
): Promise<void> {
  const actor = await client.query(
    `SELECT 1 FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role IN ('ADMIN', 'OPERATOR')`,
    [workspaceId, actorId],
  );
  if ((actor.rowCount ?? 0) !== 1) {
    throw new ExpenseRuleError("Solo un administrador u operador puede cambiar los gastos fijos.");
  }
}

async function requireActiveSupplierWhenSet(
  client: pg.PoolClient,
  workspaceId: string,
  supplierPartyId: string | null,
): Promise<void> {
  if (supplierPartyId === null) {
    return;
  }
  const supplier = await client.query(
    `SELECT 1
     FROM parties.supplier AS supplier
     JOIN parties.party AS party
       ON party.workspace_id = supplier.workspace_id AND party.id = supplier.party_id
     WHERE supplier.workspace_id = $1 AND supplier.party_id = $2 AND party.status = 'active'`,
    [workspaceId, supplierPartyId],
  );
  if ((supplier.rowCount ?? 0) !== 1) {
    throw new ExpenseRuleError("El proveedor predeterminado debe ser un proveedor activo.");
  }
}

function requireMonth(range: { year: number; month: number }): { year: number; month: number } {
  if (!Number.isInteger(range.year) || range.year < 1 || range.year > 9999) {
    throw new CommandInputError("year must be a calendar year");
  }
  if (!Number.isInteger(range.month) || range.month < 1 || range.month > 12) {
    throw new CommandInputError("month must be from 1 to 12");
  }
  return range;
}

function requireToken(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError(`${field} is required and must be at most 256 characters`);
  }
  return trimmed;
}
