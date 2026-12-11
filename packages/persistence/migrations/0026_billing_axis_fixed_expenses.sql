ALTER TABLE "sales"."sale" ADD COLUMN "billing_status" text DEFAULT 'invoiced' NOT NULL;--> statement-breakpoint
ALTER TABLE "sales"."sale" ALTER COLUMN "billing_status" SET DEFAULT 'pending_invoice';--> statement-breakpoint
ALTER TABLE "sales"."sale" DROP CONSTRAINT "sale_not_invoiced";--> statement-breakpoint
ALTER TABLE "sales"."sale" DROP COLUMN "invoicing_state";--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD COLUMN "invoice_type" text;--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD COLUMN "invoice_point_of_sale" integer;--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD COLUMN "invoice_number" integer;--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD COLUMN "invoice_cae" text;--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_billing_status" CHECK ("sales"."sale"."billing_status" IN ('pending_invoice', 'invoiced', 'no_invoice'));--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_no_invoice_has_no_vat" CHECK ("sales"."sale"."billing_status" <> 'no_invoice' OR "sales"."sale"."vat_amount_minor" = 0);--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_invoice_type" CHECK ("sales"."sale"."invoice_type" IS NULL OR "sales"."sale"."invoice_type" IN ('A', 'B', 'C'));--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_invoice_point_of_sale" CHECK ("sales"."sale"."invoice_point_of_sale" IS NULL OR "sales"."sale"."invoice_point_of_sale" BETWEEN 1 AND 99999);--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_invoice_number" CHECK ("sales"."sale"."invoice_number" IS NULL OR "sales"."sale"."invoice_number" BETWEEN 1 AND 99999999);--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_invoice_cae" CHECK ("sales"."sale"."invoice_cae" IS NULL OR "sales"."sale"."invoice_cae" ~ '^[0-9]{14}$');--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_invoice_data_only_when_invoiced" CHECK ("sales"."sale"."billing_status" = 'invoiced' OR (
          "sales"."sale"."invoice_type" IS NULL
          AND "sales"."sale"."invoice_point_of_sale" IS NULL
          AND "sales"."sale"."invoice_number" IS NULL
          AND "sales"."sale"."invoice_cae" IS NULL
        ));--> statement-breakpoint
CREATE TABLE "expenses"."recurring_expense_template" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"default_supplier_id" uuid,
	"expected_amount_minor" bigint,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_expense_template_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "recurring_expense_template_name" CHECK (length(btrim("expenses"."recurring_expense_template"."name")) > 0),
	CONSTRAINT "recurring_expense_template_expected_amount" CHECK ("expenses"."recurring_expense_template"."expected_amount_minor" IS NULL OR "expenses"."recurring_expense_template"."expected_amount_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "expenses"."recurring_expense_template" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expenses"."recurring_expense_template" ADD CONSTRAINT "recurring_expense_template_supplier_fk" FOREIGN KEY ("workspace_id","default_supplier_id") REFERENCES "parties"."supplier"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "recurring_expense_template_workspace" ON "expenses"."recurring_expense_template" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "expenses"."recurring_expense_template" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expenses"."expense" ADD COLUMN "cost_type" text DEFAULT 'variable' NOT NULL;--> statement-breakpoint
ALTER TABLE "expenses"."expense" ADD COLUMN "recurring_template_id" uuid;--> statement-breakpoint
ALTER TABLE "expenses"."expense" ADD CONSTRAINT "expense_recurring_template_fk" FOREIGN KEY ("workspace_id","recurring_template_id") REFERENCES "expenses"."recurring_expense_template"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_recurring_template_month_idx" ON "expenses"."expense" USING btree ("workspace_id","recurring_template_id","expense_date");--> statement-breakpoint
ALTER TABLE "expenses"."expense" ADD CONSTRAINT "expense_cost_type" CHECK ("expenses"."expense"."cost_type" IN ('fixed', 'variable'));--> statement-breakpoint
ALTER TABLE "expenses"."expense" ADD CONSTRAINT "expense_template_requires_fixed" CHECK ("expenses"."expense"."recurring_template_id" IS NULL OR "expenses"."expense"."cost_type" = 'fixed');
