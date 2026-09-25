CREATE TABLE "access"."session" (
	"id" uuid PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"user_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"external_session_id" text,
	"auth_time" timestamp with time zone NOT NULL,
	"authorization_version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "session_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "access"."session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "access"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access"."session" ADD CONSTRAINT "session_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "access"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_token_hash_idx" ON "access"."session" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "access"."session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_workspace_idx" ON "access"."session" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "session_expires_at_idx" ON "access"."session" USING btree ("expires_at");
