CREATE SCHEMA "expenses";
--> statement-breakpoint
CREATE TABLE "expenses"."expense" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"supplier_party_id" uuid NOT NULL,
	"description" text NOT NULL,
	"category" text,
	"expense_date" date NOT NULL,
	"due_date" date NOT NULL,
	"expected_payment_date" date NOT NULL,
	"currency" char(3) NOT NULL,
	"invoice_kind" text NOT NULL,
	"vat_computable" boolean NOT NULL,
	"net_amount_minor" bigint NOT NULL,
	"vat_amount_minor" bigint NOT NULL,
	"total_amount_minor" bigint NOT NULL,
	"payment_state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "expense_invoice_kind" CHECK ("expenses"."expense"."invoice_kind" IN ('A', 'C')),
	CONSTRAINT "expense_invoice_treatment" CHECK ((
          ("expenses"."expense"."invoice_kind" = 'A' AND "expenses"."expense"."vat_computable" = true AND "expenses"."expense"."net_amount_minor" > 0 AND "expenses"."expense"."vat_amount_minor" >= 0 AND "expenses"."expense"."total_amount_minor" = "expenses"."expense"."net_amount_minor" + "expenses"."expense"."vat_amount_minor")
          OR
          ("expenses"."expense"."invoice_kind" = 'C' AND "expenses"."expense"."vat_computable" = false AND "expenses"."expense"."vat_amount_minor" = 0 AND "expenses"."expense"."net_amount_minor" = "expenses"."expense"."total_amount_minor" AND "expenses"."expense"."total_amount_minor" > 0)
        )),
	CONSTRAINT "expense_payment_pending" CHECK ("expenses"."expense"."payment_state" = 'pending')
);
--> statement-breakpoint
ALTER TABLE "expenses"."expense" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "expenses"."payable" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"expense_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"original_amount_minor" bigint NOT NULL,
	"paid_amount_minor" bigint NOT NULL,
	"open_amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payable_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "payable_original_positive" CHECK ("expenses"."payable"."original_amount_minor" > 0),
	CONSTRAINT "payable_unpaid" CHECK ("expenses"."payable"."paid_amount_minor" = 0 AND "expenses"."payable"."open_amount_minor" = "expenses"."payable"."original_amount_minor")
);
--> statement-breakpoint
ALTER TABLE "expenses"."payable" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "treasury"."payment" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"supplier_party_id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"payment_date" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "payment_amount_positive" CHECK ("treasury"."payment"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "treasury"."payment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reconciliation"."payment_expense_allocation" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"payment_id" uuid NOT NULL,
	"expense_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_expense_allocation_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "payment_allocation_amount_positive" CHECK ("reconciliation"."payment_expense_allocation"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "reconciliation"."payment_expense_allocation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "parties"."supplier" (
	"workspace_id" uuid NOT NULL,
	"party_id" uuid NOT NULL,
	CONSTRAINT "supplier_workspace_id_party_id_pk" PRIMARY KEY("workspace_id","party_id")
);
--> statement-breakpoint
ALTER TABLE "parties"."supplier" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" ALTER COLUMN "collection_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" ADD COLUMN "payment_id" uuid;--> statement-breakpoint
ALTER TABLE "expenses"."expense" ADD CONSTRAINT "expense_supplier_fk" FOREIGN KEY ("workspace_id","supplier_party_id") REFERENCES "parties"."supplier"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses"."payable" ADD CONSTRAINT "payable_expense_fk" FOREIGN KEY ("workspace_id","expense_id") REFERENCES "expenses"."expense"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."payment" ADD CONSTRAINT "payment_supplier_fk" FOREIGN KEY ("workspace_id","supplier_party_id") REFERENCES "parties"."supplier"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."payment" ADD CONSTRAINT "payment_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation"."payment_expense_allocation" ADD CONSTRAINT "payment_allocation_payment_fk" FOREIGN KEY ("workspace_id","payment_id") REFERENCES "treasury"."payment"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation"."payment_expense_allocation" ADD CONSTRAINT "payment_allocation_expense_fk" FOREIGN KEY ("workspace_id","expense_id") REFERENCES "expenses"."expense"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties"."supplier" ADD CONSTRAINT "supplier_party_fk" FOREIGN KEY ("workspace_id","party_id") REFERENCES "parties"."party"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payable_expense_workspace_uq" ON "expenses"."payable" USING btree ("workspace_id","expense_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_allocation_expense_uq" ON "reconciliation"."payment_expense_allocation" USING btree ("workspace_id","payment_id","expense_id");--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" ADD CONSTRAINT "cash_movement_payment_fk" FOREIGN KEY ("workspace_id","payment_id") REFERENCES "treasury"."payment"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_movement_payment_uq" ON "treasury"."cash_movement" USING btree ("workspace_id","payment_id");--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" ADD CONSTRAINT "cash_movement_one_source" CHECK ((
          ("treasury"."cash_movement"."collection_id" IS NOT NULL AND "treasury"."cash_movement"."payment_id" IS NULL AND "treasury"."cash_movement"."direction" = 'in')
          OR
          ("treasury"."cash_movement"."payment_id" IS NOT NULL AND "treasury"."cash_movement"."collection_id" IS NULL AND "treasury"."cash_movement"."direction" = 'out')
        ));--> statement-breakpoint
CREATE POLICY "expense_workspace" ON "expenses"."expense" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "payable_workspace" ON "expenses"."payable" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "payment_workspace" ON "treasury"."payment" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "payment_allocation_workspace" ON "reconciliation"."payment_expense_allocation" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "supplier_workspace" ON "parties"."supplier" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "parties"."supplier" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expenses"."expense" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expenses"."payable" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."payment" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reconciliation"."payment_expense_allocation" FORCE ROW LEVEL SECURITY;