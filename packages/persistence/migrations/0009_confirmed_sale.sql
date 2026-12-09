CREATE SCHEMA "sales";
--> statement-breakpoint
CREATE TABLE "sales"."receivable" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"original_amount_minor" bigint NOT NULL,
	"collected_amount_minor" bigint NOT NULL,
	"open_amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receivable_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "receivable_original_positive" CHECK ("sales"."receivable"."original_amount_minor" > 0),
	CONSTRAINT "receivable_uncollected" CHECK ("sales"."receivable"."collected_amount_minor" = 0 AND "sales"."receivable"."open_amount_minor" = "sales"."receivable"."original_amount_minor")
);
--> statement-breakpoint
ALTER TABLE "sales"."receivable" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sales"."sale" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"customer_party_id" uuid NOT NULL,
	"seller_party_id" uuid NOT NULL,
	"description" text NOT NULL,
	"sale_date" date NOT NULL,
	"due_date" date NOT NULL,
	"expected_cash_date" date NOT NULL,
	"currency" char(3) NOT NULL,
	"net_amount_minor" bigint NOT NULL,
	"vat_amount_minor" bigint NOT NULL,
	"total_amount_minor" bigint NOT NULL,
	"sales_vat_rate" numeric NOT NULL,
	"commission_rate_snapshot" numeric,
	"invoicing_state" text NOT NULL,
	"collection_state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sale_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "sale_net_positive" CHECK ("sales"."sale"."net_amount_minor" > 0),
	CONSTRAINT "sale_vat_non_negative" CHECK ("sales"."sale"."vat_amount_minor" >= 0),
	CONSTRAINT "sale_total_is_net_plus_vat" CHECK ("sales"."sale"."total_amount_minor" = "sales"."sale"."net_amount_minor" + "sales"."sale"."vat_amount_minor"),
	CONSTRAINT "sale_sales_vat_rate" CHECK ("sales"."sale"."sales_vat_rate" = 0.21),
	CONSTRAINT "sale_not_invoiced" CHECK ("sales"."sale"."invoicing_state" = 'not_invoiced'),
	CONSTRAINT "sale_collection_pending" CHECK ("sales"."sale"."collection_state" = 'pending')
);
--> statement-breakpoint
ALTER TABLE "sales"."sale" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sales"."receivable" ADD CONSTRAINT "receivable_sale_fk" FOREIGN KEY ("workspace_id","sale_id") REFERENCES "sales"."sale"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_customer_fk" FOREIGN KEY ("workspace_id","customer_party_id") REFERENCES "parties"."customer"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_seller_fk" FOREIGN KEY ("workspace_id","seller_party_id") REFERENCES "parties"."seller"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "receivable_sale_workspace_uq" ON "sales"."receivable" USING btree ("workspace_id","sale_id");--> statement-breakpoint
CREATE POLICY "receivable_workspace" ON "sales"."receivable" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "sale_workspace" ON "sales"."sale" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "sales"."sale" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sales"."receivable" FORCE ROW LEVEL SECURITY;