ALTER TYPE "access"."membership_role" ADD VALUE 'ACCOUNTANT';--> statement-breakpoint
CREATE TABLE "access"."workspace_invitation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"role" "access"."membership_role" NOT NULL,
	"workos_invitation_id" text NOT NULL,
	"status" text NOT NULL,
	"invited_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_invitation_status" CHECK ("access"."workspace_invitation"."status" IN ('pending', 'accepted', 'revoked'))
);
--> statement-breakpoint
ALTER TABLE "access"."workspace_invitation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access"."workspace_invitation" ADD CONSTRAINT "workspace_invitation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access"."workspace_invitation" ADD CONSTRAINT "workspace_invitation_invited_by_user_id_user_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "access"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_invitation_pending_email" ON "access"."workspace_invitation" USING btree ("workspace_id","email") WHERE "access"."workspace_invitation"."status" = 'pending';--> statement-breakpoint
CREATE POLICY "workspace_invitation_workspace" ON "access"."workspace_invitation" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "access"."workspace_invitation" FORCE ROW LEVEL SECURITY;