CREATE SCHEMA "reconciliation";
--> statement-breakpoint
CREATE TABLE "treasury"."cash_movement" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"movement_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_movement_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "cash_movement_direction" CHECK ("treasury"."cash_movement"."direction" IN ('in', 'out')),
	CONSTRAINT "cash_movement_amount_positive" CHECK ("treasury"."cash_movement"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "treasury"."collection" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"customer_party_id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"collection_date" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "collection_amount_positive" CHECK ("treasury"."collection"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "treasury"."collection" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reconciliation"."collection_sale_allocation" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_sale_allocation_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "allocation_amount_positive" CHECK ("reconciliation"."collection_sale_allocation"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_sale_allocation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" ADD CONSTRAINT "cash_movement_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" ADD CONSTRAINT "cash_movement_collection_fk" FOREIGN KEY ("workspace_id","collection_id") REFERENCES "treasury"."collection"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD CONSTRAINT "collection_customer_fk" FOREIGN KEY ("workspace_id","customer_party_id") REFERENCES "parties"."customer"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD CONSTRAINT "collection_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_sale_allocation" ADD CONSTRAINT "allocation_collection_fk" FOREIGN KEY ("workspace_id","collection_id") REFERENCES "treasury"."collection"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_sale_allocation" ADD CONSTRAINT "allocation_sale_fk" FOREIGN KEY ("workspace_id","sale_id") REFERENCES "sales"."sale"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_movement_collection_uq" ON "treasury"."cash_movement" USING btree ("workspace_id","collection_id");--> statement-breakpoint
CREATE UNIQUE INDEX "allocation_collection_sale_uq" ON "reconciliation"."collection_sale_allocation" USING btree ("workspace_id","collection_id","sale_id");--> statement-breakpoint
CREATE POLICY "cash_movement_workspace" ON "treasury"."cash_movement" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "collection_workspace" ON "treasury"."collection" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "allocation_workspace" ON "reconciliation"."collection_sale_allocation" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "treasury"."collection" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."cash_movement" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_sale_allocation" FORCE ROW LEVEL SECURITY;