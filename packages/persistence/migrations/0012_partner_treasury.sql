CREATE TABLE "treasury"."account_transfer" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"source_account_id" uuid NOT NULL,
	"destination_account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"transfer_date" date NOT NULL,
	"reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_transfer_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "account_transfer_amount_positive" CHECK ("treasury"."account_transfer"."amount_minor" > 0),
	CONSTRAINT "account_transfer_distinct_accounts" CHECK ("treasury"."account_transfer"."source_account_id" <> "treasury"."account_transfer"."destination_account_id")
);
--> statement-breakpoint
ALTER TABLE "treasury"."account_transfer" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "treasury"."cash_position_movement" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"movement_date" date NOT NULL,
	"opening_balance_id" uuid,
	"partner_withdrawal_id" uuid,
	"account_transfer_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_position_movement_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "cash_position_direction" CHECK ("treasury"."cash_position_movement"."direction" IN ('in', 'out')),
	CONSTRAINT "cash_position_amount_positive" CHECK ("treasury"."cash_position_movement"."amount_minor" > 0),
	CONSTRAINT "cash_position_one_source" CHECK ((
          ("treasury"."cash_position_movement"."opening_balance_id" IS NOT NULL AND "treasury"."cash_position_movement"."partner_withdrawal_id" IS NULL AND "treasury"."cash_position_movement"."account_transfer_id" IS NULL AND "treasury"."cash_position_movement"."direction" = 'in')
          OR
          ("treasury"."cash_position_movement"."partner_withdrawal_id" IS NOT NULL AND "treasury"."cash_position_movement"."opening_balance_id" IS NULL AND "treasury"."cash_position_movement"."account_transfer_id" IS NULL AND "treasury"."cash_position_movement"."direction" = 'out')
          OR
          ("treasury"."cash_position_movement"."account_transfer_id" IS NOT NULL AND "treasury"."cash_position_movement"."opening_balance_id" IS NULL AND "treasury"."cash_position_movement"."partner_withdrawal_id" IS NULL)
        ))
);
--> statement-breakpoint
ALTER TABLE "treasury"."cash_position_movement" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "treasury"."opening_balance" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"balance_date" date NOT NULL,
	"provenance" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "opening_balance_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "opening_balance_amount_positive" CHECK ("treasury"."opening_balance"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "treasury"."opening_balance" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "parties"."partner" (
	"workspace_id" uuid NOT NULL,
	"party_id" uuid NOT NULL,
	CONSTRAINT "partner_workspace_id_party_id_pk" PRIMARY KEY("workspace_id","party_id")
);
--> statement-breakpoint
ALTER TABLE "parties"."partner" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "treasury"."partner_withdrawal" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"partner_party_id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"withdrawal_date" date NOT NULL,
	"reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_withdrawal_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "partner_withdrawal_amount_positive" CHECK ("treasury"."partner_withdrawal"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "treasury"."partner_withdrawal" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."account_transfer" ADD CONSTRAINT "account_transfer_source_fk" FOREIGN KEY ("workspace_id","source_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."account_transfer" ADD CONSTRAINT "account_transfer_destination_fk" FOREIGN KEY ("workspace_id","destination_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."cash_position_movement" ADD CONSTRAINT "cash_position_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."cash_position_movement" ADD CONSTRAINT "cash_position_opening_fk" FOREIGN KEY ("workspace_id","opening_balance_id") REFERENCES "treasury"."opening_balance"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."cash_position_movement" ADD CONSTRAINT "cash_position_withdrawal_fk" FOREIGN KEY ("workspace_id","partner_withdrawal_id") REFERENCES "treasury"."partner_withdrawal"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."cash_position_movement" ADD CONSTRAINT "cash_position_transfer_fk" FOREIGN KEY ("workspace_id","account_transfer_id") REFERENCES "treasury"."account_transfer"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."opening_balance" ADD CONSTRAINT "opening_balance_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties"."partner" ADD CONSTRAINT "partner_party_fk" FOREIGN KEY ("workspace_id","party_id") REFERENCES "parties"."party"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."partner_withdrawal" ADD CONSTRAINT "partner_withdrawal_partner_fk" FOREIGN KEY ("workspace_id","partner_party_id") REFERENCES "parties"."partner"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."partner_withdrawal" ADD CONSTRAINT "partner_withdrawal_account_fk" FOREIGN KEY ("workspace_id","financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_position_opening_uq" ON "treasury"."cash_position_movement" USING btree ("workspace_id","opening_balance_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_position_withdrawal_uq" ON "treasury"."cash_position_movement" USING btree ("workspace_id","partner_withdrawal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_position_transfer_direction_uq" ON "treasury"."cash_position_movement" USING btree ("workspace_id","account_transfer_id","direction");--> statement-breakpoint
CREATE UNIQUE INDEX "opening_balance_account_uq" ON "treasury"."opening_balance" USING btree ("workspace_id","financial_account_id");--> statement-breakpoint
CREATE POLICY "account_transfer_workspace" ON "treasury"."account_transfer" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "cash_position_workspace" ON "treasury"."cash_position_movement" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "opening_balance_workspace" ON "treasury"."opening_balance" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "partner_workspace" ON "parties"."partner" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "partner_withdrawal_workspace" ON "treasury"."partner_withdrawal" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "parties"."partner" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."opening_balance" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."partner_withdrawal" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."account_transfer" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."cash_position_movement" FORCE ROW LEVEL SECURITY;