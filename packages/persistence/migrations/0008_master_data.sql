CREATE SCHEMA "organization";
--> statement-breakpoint
CREATE SCHEMA "parties";
--> statement-breakpoint
CREATE SCHEMA "treasury";
--> statement-breakpoint
CREATE TABLE "organization"."company" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"legal_name" text NOT NULL,
	"legal_form" text NOT NULL,
	"tax_condition" text NOT NULL,
	"sales_vat_rate" numeric NOT NULL,
	"issues_invoice_a" boolean NOT NULL,
	"issues_invoice_b" boolean NOT NULL,
	"receives_invoice_type" text NOT NULL,
	"supplier_vat_computable" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_legal_form_srl" CHECK ("organization"."company"."legal_form" = 'srl'),
	CONSTRAINT "company_tax_condition_ri" CHECK ("organization"."company"."tax_condition" = 'responsable_inscripto'),
	CONSTRAINT "company_sales_vat_rate" CHECK ("organization"."company"."sales_vat_rate" = 0.21),
	CONSTRAINT "company_issues_invoice_a" CHECK ("organization"."company"."issues_invoice_a" = true),
	CONSTRAINT "company_issues_invoice_b" CHECK ("organization"."company"."issues_invoice_b" = true),
	CONSTRAINT "company_receives_invoice_c" CHECK ("organization"."company"."receives_invoice_type" = 'C'),
	CONSTRAINT "company_supplier_vat_not_computable" CHECK ("organization"."company"."supplier_vat_computable" = false)
);
--> statement-breakpoint
ALTER TABLE "organization"."company" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "parties"."customer" (
	"workspace_id" uuid NOT NULL,
	"party_id" uuid NOT NULL,
	CONSTRAINT "customer_workspace_id_party_id_pk" PRIMARY KEY("workspace_id","party_id")
);
--> statement-breakpoint
ALTER TABLE "parties"."customer" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "treasury"."financial_account" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"currency" char(3) NOT NULL,
	"included_in_cash" boolean NOT NULL,
	"moves_cash" boolean NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "financial_account_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "financial_account_kind_check" CHECK ("treasury"."financial_account"."kind" IN ('bank', 'cash', 'canje')),
	CONSTRAINT "financial_account_status_check" CHECK ("treasury"."financial_account"."status" IN ('active', 'inactive')),
	CONSTRAINT "financial_account_cash_participation" CHECK ((
          ("treasury"."financial_account"."kind" IN ('bank', 'cash') AND "treasury"."financial_account"."moves_cash" = true)
          OR
          ("treasury"."financial_account"."kind" = 'canje' AND "treasury"."financial_account"."moves_cash" = false AND "treasury"."financial_account"."included_in_cash" = false)
        ))
);
--> statement-breakpoint
ALTER TABLE "treasury"."financial_account" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "parties"."party" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"tax_id" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "party_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "party_status_check" CHECK ("parties"."party"."status" IN ('active', 'inactive'))
);
--> statement-breakpoint
ALTER TABLE "parties"."party" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "parties"."seller" (
	"workspace_id" uuid NOT NULL,
	"party_id" uuid NOT NULL,
	"user_id" uuid,
	CONSTRAINT "seller_workspace_id_party_id_pk" PRIMARY KEY("workspace_id","party_id")
);
--> statement-breakpoint
ALTER TABLE "parties"."seller" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organization"."company" ADD CONSTRAINT "company_workspace_fk" FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties"."customer" ADD CONSTRAINT "customer_party_fk" FOREIGN KEY ("workspace_id","party_id") REFERENCES "parties"."party"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."financial_account" ADD CONSTRAINT "financial_account_workspace_fk" FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties"."party" ADD CONSTRAINT "party_workspace_fk" FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties"."seller" ADD CONSTRAINT "seller_party_fk" FOREIGN KEY ("workspace_id","party_id") REFERENCES "parties"."party"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "financial_account_name_workspace_uq" ON "treasury"."financial_account" USING btree ("workspace_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "party_tax_id_workspace_uq" ON "parties"."party" USING btree ("workspace_id","tax_id") WHERE "parties"."party"."tax_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "seller_user_workspace_uq" ON "parties"."seller" USING btree ("workspace_id","user_id") WHERE "parties"."seller"."user_id" IS NOT NULL;--> statement-breakpoint
CREATE POLICY "company_workspace" ON "organization"."company" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "customer_workspace" ON "parties"."customer" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "financial_account_workspace" ON "treasury"."financial_account" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "party_workspace" ON "parties"."party" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "seller_workspace" ON "parties"."seller" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "organization"."company" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "parties"."party" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "parties"."customer" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "parties"."seller" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."financial_account" FORCE ROW LEVEL SECURITY;