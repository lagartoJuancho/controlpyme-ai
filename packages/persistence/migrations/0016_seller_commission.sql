CREATE SCHEMA "commissions";
--> statement-breakpoint
CREATE TABLE "treasury"."commission_cash_movement" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"commission_payment_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"movement_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commission_cash_movement_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "commission_cash_direction_out" CHECK ("treasury"."commission_cash_movement"."direction" = 'out'),
	CONSTRAINT "commission_cash_amount_positive" CHECK ("treasury"."commission_cash_movement"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "treasury"."commission_cash_movement" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commissions"."commission_payment" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"sale_commission_id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"payment_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commission_payment_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "commission_payment_amount_positive" CHECK ("commissions"."commission_payment"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "commissions"."commission_payment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "commissions"."sale_commission" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"seller_party_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"accrued_amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sale_commission_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "sale_commission_accrued_positive" CHECK ("commissions"."sale_commission"."accrued_amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "commissions"."sale_commission" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "parties"."seller" ADD COLUMN "commission_rate" numeric DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "treasury"."commission_cash_movement" ADD CONSTRAINT "commission_cash_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."commission_cash_movement" ADD CONSTRAINT "commission_cash_payment_fk" FOREIGN KEY ("workspace_id","commission_payment_id") REFERENCES "commissions"."commission_payment"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissions"."commission_payment" ADD CONSTRAINT "commission_payment_commission_fk" FOREIGN KEY ("workspace_id","sale_commission_id") REFERENCES "commissions"."sale_commission"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissions"."commission_payment" ADD CONSTRAINT "commission_payment_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissions"."sale_commission" ADD CONSTRAINT "sale_commission_sale_fk" FOREIGN KEY ("workspace_id","sale_id") REFERENCES "sales"."sale"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commissions"."sale_commission" ADD CONSTRAINT "sale_commission_seller_fk" FOREIGN KEY ("workspace_id","seller_party_id") REFERENCES "parties"."seller"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "commission_cash_payment_uq" ON "treasury"."commission_cash_movement" USING btree ("workspace_id","commission_payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sale_commission_sale_uq" ON "commissions"."sale_commission" USING btree ("workspace_id","sale_id");--> statement-breakpoint
ALTER TABLE "sales"."sale" ADD CONSTRAINT "sale_commission_rate_snapshot" CHECK ("sales"."sale"."commission_rate_snapshot" IS NULL OR (
          "sales"."sale"."commission_rate_snapshot" >= 0 AND "sales"."sale"."commission_rate_snapshot" <= 100
        ));--> statement-breakpoint
ALTER TABLE "parties"."seller" ADD CONSTRAINT "seller_commission_rate" CHECK ("parties"."seller"."commission_rate" >= 0 AND "parties"."seller"."commission_rate" <= 100);--> statement-breakpoint
CREATE POLICY "commission_cash_workspace" ON "treasury"."commission_cash_movement" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "commission_payment_workspace" ON "commissions"."commission_payment" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "sale_commission_workspace" ON "commissions"."sale_commission" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "commissions"."sale_commission" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commissions"."commission_payment" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."commission_cash_movement" FORCE ROW LEVEL SECURITY;