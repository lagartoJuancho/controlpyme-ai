CREATE TABLE "persistence"."tenancy_child" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"parent_id" uuid NOT NULL,
	CONSTRAINT "tenancy_child_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "persistence"."tenancy_parent" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "tenancy_parent_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "persistence"."tenancy_child" ADD CONSTRAINT "tenancy_child_parent_workspace_fk" FOREIGN KEY ("workspace_id","parent_id") REFERENCES "persistence"."tenancy_parent"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tenancy_child_workspace_parent_idx" ON "persistence"."tenancy_child" USING btree ("workspace_id","parent_id");--> statement-breakpoint
CREATE INDEX "tenancy_parent_workspace_idx" ON "persistence"."tenancy_parent" USING btree ("workspace_id");