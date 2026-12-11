-- Bloque 1B: gastos pagados de bolsillo por un socio y reembolsos a socios.
-- Idempotente: cada paso se puede re-ejecutar sin efecto. Filas existentes quedan
-- con paid_by_partner_id NULL y sin cambio de comportamiento.
-- Los DROP CONSTRAINT reemplazan una regla por otra más amplia (ver quality/migration-elevated-reviews.yml).

CREATE TABLE IF NOT EXISTS "treasury"."partner_reimbursement" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"partner_party_id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"reimbursed_on" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_reimbursement_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "partner_reimbursement_amount_positive" CHECK ("treasury"."partner_reimbursement"."amount_minor" > 0),
	CONSTRAINT "partner_reimbursement_currency" CHECK ("treasury"."partner_reimbursement"."currency" = 'ARS'),
	CONSTRAINT "partner_reimbursement_note" CHECK ("treasury"."partner_reimbursement"."note" IS NULL OR length(btrim("treasury"."partner_reimbursement"."note")) BETWEEN 1 AND 200)
);
--> statement-breakpoint
ALTER TABLE "treasury"."partner_reimbursement" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expenses"."expense" ADD COLUMN IF NOT EXISTS "paid_by_partner_id" uuid;--> statement-breakpoint
ALTER TABLE "treasury"."cash_position_movement" ADD COLUMN IF NOT EXISTS "partner_reimbursement_id" uuid;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'treasury.partner_reimbursement'::regclass AND conname = 'partner_reimbursement_partner_fk') THEN
    ALTER TABLE "treasury"."partner_reimbursement" ADD CONSTRAINT "partner_reimbursement_partner_fk" FOREIGN KEY ("workspace_id","partner_party_id") REFERENCES "parties"."partner"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'treasury.partner_reimbursement'::regclass AND conname = 'partner_reimbursement_account_fk') THEN
    ALTER TABLE "treasury"."partner_reimbursement" ADD CONSTRAINT "partner_reimbursement_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'expenses.expense'::regclass AND conname = 'expense_paid_by_partner_fk') THEN
    ALTER TABLE "expenses"."expense" ADD CONSTRAINT "expense_paid_by_partner_fk" FOREIGN KEY ("workspace_id","paid_by_partner_id") REFERENCES "parties"."partner"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'treasury.cash_position_movement'::regclass AND conname = 'cash_position_reimbursement_fk') THEN
    ALTER TABLE "treasury"."cash_position_movement" ADD CONSTRAINT "cash_position_reimbursement_fk" FOREIGN KEY ("workspace_id","partner_reimbursement_id") REFERENCES "treasury"."partner_reimbursement"("workspace_id","id") ON DELETE no action ON UPDATE no action;
  END IF;
END
$$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cash_position_reimbursement_uq" ON "treasury"."cash_position_movement" USING btree ("workspace_id","partner_reimbursement_id");--> statement-breakpoint
-- Caja: un reembolso es la única salida que puede tener partner_reimbursement_id.
DO $$
BEGIN
  ALTER TABLE "treasury"."cash_position_movement" DROP CONSTRAINT IF EXISTS "cash_position_one_source";
  ALTER TABLE "treasury"."cash_position_movement" ADD CONSTRAINT "cash_position_one_source" CHECK ((
          ("treasury"."cash_position_movement"."opening_balance_id" IS NOT NULL AND "treasury"."cash_position_movement"."partner_withdrawal_id" IS NULL AND "treasury"."cash_position_movement"."account_transfer_id" IS NULL AND "treasury"."cash_position_movement"."partner_reimbursement_id" IS NULL AND "treasury"."cash_position_movement"."direction" = 'in')
          OR
          ("treasury"."cash_position_movement"."partner_withdrawal_id" IS NOT NULL AND "treasury"."cash_position_movement"."opening_balance_id" IS NULL AND "treasury"."cash_position_movement"."account_transfer_id" IS NULL AND "treasury"."cash_position_movement"."partner_reimbursement_id" IS NULL AND "treasury"."cash_position_movement"."direction" = 'out')
          OR
          ("treasury"."cash_position_movement"."account_transfer_id" IS NOT NULL AND "treasury"."cash_position_movement"."opening_balance_id" IS NULL AND "treasury"."cash_position_movement"."partner_withdrawal_id" IS NULL AND "treasury"."cash_position_movement"."partner_reimbursement_id" IS NULL)
          OR
          ("treasury"."cash_position_movement"."partner_reimbursement_id" IS NOT NULL AND "treasury"."cash_position_movement"."opening_balance_id" IS NULL AND "treasury"."cash_position_movement"."partner_withdrawal_id" IS NULL AND "treasury"."cash_position_movement"."account_transfer_id" IS NULL AND "treasury"."cash_position_movement"."direction" = 'out')
        ));
END
$$;--> statement-breakpoint
-- Estado del gasto: pendiente (a pagar al proveedor) o pagado por un socio. Nunca ambos.
DO $$
BEGIN
  ALTER TABLE "expenses"."expense" DROP CONSTRAINT IF EXISTS "expense_payment_pending";
  ALTER TABLE "expenses"."expense" DROP CONSTRAINT IF EXISTS "expense_payment_state";
  ALTER TABLE "expenses"."expense" ADD CONSTRAINT "expense_payment_state" CHECK (("expenses"."expense"."payment_state" = 'pending' AND "expenses"."expense"."paid_by_partner_id" IS NULL)
          OR
          ("expenses"."expense"."payment_state" = 'paid_by_partner' AND "expenses"."expense"."paid_by_partner_id" IS NOT NULL));
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'expenses.expense'::regclass AND conname = 'expense_partner_paid_ars') THEN
    ALTER TABLE "expenses"."expense" ADD CONSTRAINT "expense_partner_paid_ars" CHECK ("expenses"."expense"."paid_by_partner_id" IS NULL OR "expenses"."expense"."currency" = 'ARS');
  END IF;
END
$$;--> statement-breakpoint
-- Exclusión mutua en DB: un gasto pagado por socio no tiene payable ni admite asignaciones de pagos desde caja.
CREATE OR REPLACE FUNCTION expenses.reject_partner_paid_payable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM expenses.expense AS expense
    WHERE expense.workspace_id = NEW.workspace_id
      AND expense.id = NEW.expense_id
      AND expense.paid_by_partner_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'un gasto pagado por un socio no genera saldo a pagar al proveedor'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS "payable_rejects_partner_paid_expense" ON "expenses"."payable";--> statement-breakpoint
CREATE TRIGGER "payable_rejects_partner_paid_expense" BEFORE INSERT ON "expenses"."payable" FOR EACH ROW EXECUTE FUNCTION expenses.reject_partner_paid_payable();--> statement-breakpoint
CREATE OR REPLACE FUNCTION reconciliation.reject_partner_paid_allocation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM expenses.expense AS expense
    WHERE expense.workspace_id = NEW.workspace_id
      AND expense.id = NEW.expense_id
      AND expense.paid_by_partner_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'un gasto pagado por un socio no admite pagos desde caja'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS "allocation_rejects_partner_paid_expense" ON "reconciliation"."payment_expense_allocation";--> statement-breakpoint
CREATE TRIGGER "allocation_rejects_partner_paid_expense" BEFORE INSERT ON "reconciliation"."payment_expense_allocation" FOR EACH ROW EXECUTE FUNCTION reconciliation.reject_partner_paid_allocation();--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'treasury' AND tablename = 'partner_reimbursement' AND policyname = 'partner_reimbursement_workspace') THEN
    CREATE POLICY "partner_reimbursement_workspace" ON "treasury"."partner_reimbursement" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);
  END IF;
END
$$;--> statement-breakpoint
ALTER TABLE "treasury"."partner_reimbursement" FORCE ROW LEVEL SECURITY;
