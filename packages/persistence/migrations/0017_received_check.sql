CREATE TABLE "reconciliation"."collection_allocation_reversal" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"reversal_date" date NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_allocation_reversal_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "reversal_amount_positive" CHECK ("reconciliation"."collection_allocation_reversal"."amount_minor" > 0),
	CONSTRAINT "reversal_reason" CHECK ("reconciliation"."collection_allocation_reversal"."reason" = 'check_bounced')
);
--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_allocation_reversal" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "treasury"."received_check" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"check_number" text NOT NULL,
	"issuer_bank" text NOT NULL,
	"issue_date" date,
	"due_date" date NOT NULL,
	"currency" char(3) NOT NULL,
	"amount_minor" bigint NOT NULL,
	"status" text NOT NULL,
	"deposit_date" date,
	"clear_date" date,
	"cleared_financial_account_id" uuid,
	"bounce_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "received_check_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "received_check_amount_positive" CHECK ("treasury"."received_check"."amount_minor" > 0),
	CONSTRAINT "received_check_status" CHECK ("treasury"."received_check"."status" IN ('in_portfolio', 'deposited', 'cleared', 'bounced')),
	CONSTRAINT "received_check_status_shape" CHECK ((
          (
            "treasury"."received_check"."status" = 'in_portfolio'
            AND "treasury"."received_check"."deposit_date" IS NULL
            AND "treasury"."received_check"."clear_date" IS NULL
            AND "treasury"."received_check"."cleared_financial_account_id" IS NULL
            AND "treasury"."received_check"."bounce_date" IS NULL
          )
          OR
          (
            "treasury"."received_check"."status" = 'deposited'
            AND "treasury"."received_check"."deposit_date" IS NOT NULL
            AND "treasury"."received_check"."clear_date" IS NULL
            AND "treasury"."received_check"."cleared_financial_account_id" IS NULL
            AND "treasury"."received_check"."bounce_date" IS NULL
          )
          OR
          (
            "treasury"."received_check"."status" = 'cleared'
            AND "treasury"."received_check"."deposit_date" IS NOT NULL
            AND "treasury"."received_check"."clear_date" IS NOT NULL
            AND "treasury"."received_check"."cleared_financial_account_id" IS NOT NULL
            AND "treasury"."received_check"."bounce_date" IS NULL
          )
          OR
          (
            "treasury"."received_check"."status" = 'bounced'
            AND "treasury"."received_check"."clear_date" IS NULL
            AND "treasury"."received_check"."cleared_financial_account_id" IS NULL
            AND "treasury"."received_check"."bounce_date" IS NOT NULL
          )
        ))
);
--> statement-breakpoint
ALTER TABLE "treasury"."received_check" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."collection" ALTER COLUMN "financial_account_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD COLUMN "instrument" text DEFAULT 'account' NOT NULL;--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD COLUMN "withholding_amount_minor" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD COLUMN "withholding_kind" text;--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_allocation_reversal" ADD CONSTRAINT "reversal_allocation_fk" FOREIGN KEY ("workspace_id","allocation_id") REFERENCES "reconciliation"."collection_sale_allocation"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_allocation_reversal" ADD CONSTRAINT "reversal_collection_fk" FOREIGN KEY ("workspace_id","collection_id") REFERENCES "treasury"."collection"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_allocation_reversal" ADD CONSTRAINT "reversal_sale_fk" FOREIGN KEY ("workspace_id","sale_id") REFERENCES "sales"."sale"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."received_check" ADD CONSTRAINT "received_check_collection_fk" FOREIGN KEY ("workspace_id","collection_id") REFERENCES "treasury"."collection"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "treasury"."received_check" ADD CONSTRAINT "received_check_account_fk" FOREIGN KEY ("workspace_id","cleared_financial_account_id") REFERENCES "treasury"."financial_account"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reversal_allocation_uq" ON "reconciliation"."collection_allocation_reversal" USING btree ("workspace_id","allocation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "received_check_collection_uq" ON "treasury"."received_check" USING btree ("workspace_id","collection_id");--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD CONSTRAINT "collection_instrument" CHECK ("treasury"."collection"."instrument" IN ('account', 'check'));--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD CONSTRAINT "collection_account_by_instrument" CHECK ((
          ("treasury"."collection"."instrument" = 'account' AND "treasury"."collection"."financial_account_id" IS NOT NULL)
          OR
          ("treasury"."collection"."instrument" = 'check' AND "treasury"."collection"."financial_account_id" IS NULL)
        ));--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD CONSTRAINT "collection_withholding_non_negative" CHECK ("treasury"."collection"."withholding_amount_minor" >= 0);--> statement-breakpoint
ALTER TABLE "treasury"."collection" ADD CONSTRAINT "collection_withholding_kind" CHECK ((
          ("treasury"."collection"."withholding_amount_minor" = 0 AND "treasury"."collection"."withholding_kind" IS NULL)
          OR
          (
            "treasury"."collection"."withholding_amount_minor" > 0
            AND "treasury"."collection"."withholding_kind" IN ('iibb', 'ganancias', 'suss', 'iva', 'otra')
          )
        ));--> statement-breakpoint
CREATE POLICY "reversal_workspace" ON "reconciliation"."collection_allocation_reversal" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "received_check_workspace" ON "treasury"."received_check" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "reconciliation"."collection_allocation_reversal" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "treasury"."received_check" FORCE ROW LEVEL SECURITY;