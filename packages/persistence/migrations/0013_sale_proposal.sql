CREATE TABLE "sales"."sale_proposal" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"status" text NOT NULL,
	"current_version" integer NOT NULL,
	"confirmed_sale_id" uuid,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sale_proposal_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "sale_proposal_version_positive" CHECK ("sales"."sale_proposal"."current_version" >= 1),
	CONSTRAINT "sale_proposal_status" CHECK ("sales"."sale_proposal"."status" IN ('pending_review', 'accepted', 'corrected_and_accepted', 'rejected')),
	CONSTRAINT "sale_proposal_confirm_link" CHECK ((
          "sales"."sale_proposal"."status" IN ('accepted', 'corrected_and_accepted')
          AND "sales"."sale_proposal"."confirmed_sale_id" IS NOT NULL
        ) OR (
          "sales"."sale_proposal"."status" IN ('pending_review', 'rejected')
          AND "sales"."sale_proposal"."confirmed_sale_id" IS NULL
        ))
);
--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sales"."sale_proposal_version" (
	"workspace_id" uuid NOT NULL,
	"proposal_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"customer_party_id" uuid NOT NULL,
	"seller_party_id" uuid NOT NULL,
	"description" text NOT NULL,
	"sale_date" date NOT NULL,
	"due_date" date NOT NULL,
	"expected_cash_date" date NOT NULL,
	"currency" char(3) NOT NULL,
	"net_amount_minor" bigint NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sale_proposal_version_workspace_id_proposal_id_version_pk" PRIMARY KEY("workspace_id","proposal_id","version"),
	CONSTRAINT "sale_proposal_version_positive" CHECK ("sales"."sale_proposal_version"."version" >= 1),
	CONSTRAINT "sale_proposal_net_positive" CHECK ("sales"."sale_proposal_version"."net_amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal_version" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal" ADD CONSTRAINT "sale_proposal_confirmed_sale_fk" FOREIGN KEY ("workspace_id","confirmed_sale_id") REFERENCES "sales"."sale"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal_version" ADD CONSTRAINT "sale_proposal_version_proposal_fk" FOREIGN KEY ("workspace_id","proposal_id") REFERENCES "sales"."sale_proposal"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal_version" ADD CONSTRAINT "sale_proposal_version_customer_fk" FOREIGN KEY ("workspace_id","customer_party_id") REFERENCES "parties"."customer"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal_version" ADD CONSTRAINT "sale_proposal_version_seller_fk" FOREIGN KEY ("workspace_id","seller_party_id") REFERENCES "parties"."seller"("workspace_id","party_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "sale_proposal_workspace" ON "sales"."sale_proposal" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "sale_proposal_version_workspace" ON "sales"."sale_proposal_version" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sales"."sale_proposal_version" FORCE ROW LEVEL SECURITY;