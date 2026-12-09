CREATE SCHEMA "documents";
--> statement-breakpoint
CREATE TABLE "documents"."document" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"stored_blob_id" uuid NOT NULL,
	"original_filename" text NOT NULL,
	"declared_media_type" text NOT NULL,
	"classification" text NOT NULL,
	"processing_status" text NOT NULL,
	"link_status" text NOT NULL,
	"channel" text NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"duplicate_of_document_id" uuid,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "document_media_type" CHECK ("documents"."document"."declared_media_type" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "document_classification" CHECK ("documents"."document"."classification" IN ('invoice', 'transfer_receipt', 'ticket')),
	CONSTRAINT "document_processing_received" CHECK ("documents"."document"."processing_status" = 'received'),
	CONSTRAINT "document_link_status" CHECK ("documents"."document"."link_status" IN ('unlinked', 'linked')),
	CONSTRAINT "document_channel_web" CHECK ("documents"."document"."channel" = 'web')
);
--> statement-breakpoint
ALTER TABLE "documents"."document" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."document_collection_link" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"linked_by_user_id" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_collection_link_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "documents"."document_collection_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."document_expense_link" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"linked_by_user_id" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_expense_link_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "documents"."document_expense_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."document_payment_link" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"linked_by_user_id" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_payment_link_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "documents"."document_payment_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."review_item" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"status" text NOT NULL,
	"source" text NOT NULL,
	"subject_type" text,
	"subject_id" uuid,
	"resolved_by_user_id" uuid,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "review_item_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "review_item_status" CHECK ("documents"."review_item"."status" IN ('pending', 'linked', 'discarded')),
	CONSTRAINT "review_item_source" CHECK ("documents"."review_item"."source" IN ('human_upload', 'ai_proposal')),
	CONSTRAINT "review_item_subject_type" CHECK ("documents"."review_item"."subject_type" IS NULL OR "documents"."review_item"."subject_type" IN ('sale', 'expense', 'collection', 'payment')),
	CONSTRAINT "review_item_resolution" CHECK ((
          ("documents"."review_item"."status" = 'pending' AND "documents"."review_item"."subject_type" IS NULL AND "documents"."review_item"."subject_id" IS NULL AND "documents"."review_item"."resolved_by_user_id" IS NULL AND "documents"."review_item"."resolved_at" IS NULL)
          OR
          ("documents"."review_item"."status" = 'linked' AND "documents"."review_item"."subject_type" IS NOT NULL AND "documents"."review_item"."subject_id" IS NOT NULL AND "documents"."review_item"."resolved_by_user_id" IS NOT NULL AND "documents"."review_item"."resolved_at" IS NOT NULL)
          OR
          ("documents"."review_item"."status" = 'discarded' AND "documents"."review_item"."subject_type" IS NULL AND "documents"."review_item"."subject_id" IS NULL AND "documents"."review_item"."resolved_by_user_id" IS NOT NULL AND "documents"."review_item"."resolved_at" IS NOT NULL)
        ))
);
--> statement-breakpoint
ALTER TABLE "documents"."review_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."document_sale_link" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"linked_by_user_id" uuid NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_sale_link_workspace_id_id_pk" PRIMARY KEY("workspace_id","id")
);
--> statement-breakpoint
ALTER TABLE "documents"."document_sale_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "documents"."stored_blob" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"sha256" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"detected_media_type" text NOT NULL,
	"storage_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_blob_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "stored_blob_sha256_hex" CHECK ("documents"."stored_blob"."sha256" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "stored_blob_size_positive" CHECK ("documents"."stored_blob"."byte_size" > 0),
	CONSTRAINT "stored_blob_media_type" CHECK ("documents"."stored_blob"."detected_media_type" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
ALTER TABLE "documents"."stored_blob" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document" ADD CONSTRAINT "document_blob_fk" FOREIGN KEY ("workspace_id","stored_blob_id") REFERENCES "documents"."stored_blob"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document" ADD CONSTRAINT "document_duplicate_fk" FOREIGN KEY ("workspace_id","duplicate_of_document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_collection_link" ADD CONSTRAINT "document_collection_link_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_collection_link" ADD CONSTRAINT "document_collection_link_collection_fk" FOREIGN KEY ("workspace_id","subject_id") REFERENCES "treasury"."collection"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_expense_link" ADD CONSTRAINT "document_expense_link_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_expense_link" ADD CONSTRAINT "document_expense_link_expense_fk" FOREIGN KEY ("workspace_id","subject_id") REFERENCES "expenses"."expense"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_payment_link" ADD CONSTRAINT "document_payment_link_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_payment_link" ADD CONSTRAINT "document_payment_link_payment_fk" FOREIGN KEY ("workspace_id","subject_id") REFERENCES "treasury"."payment"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."review_item" ADD CONSTRAINT "review_item_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_sale_link" ADD CONSTRAINT "document_sale_link_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_sale_link" ADD CONSTRAINT "document_sale_link_sale_fk" FOREIGN KEY ("workspace_id","subject_id") REFERENCES "sales"."sale"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "document_collection_link_document_uq" ON "documents"."document_collection_link" USING btree ("workspace_id","document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "document_expense_link_document_uq" ON "documents"."document_expense_link" USING btree ("workspace_id","document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "document_payment_link_document_uq" ON "documents"."document_payment_link" USING btree ("workspace_id","document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "review_item_document_uq" ON "documents"."review_item" USING btree ("workspace_id","document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "document_sale_link_document_uq" ON "documents"."document_sale_link" USING btree ("workspace_id","document_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stored_blob_sha256_uq" ON "documents"."stored_blob" USING btree ("workspace_id","sha256");--> statement-breakpoint
CREATE UNIQUE INDEX "stored_blob_key_uq" ON "documents"."stored_blob" USING btree ("workspace_id","storage_key");--> statement-breakpoint
CREATE POLICY "document_workspace" ON "documents"."document" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "document_collection_link_workspace" ON "documents"."document_collection_link" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "document_expense_link_workspace" ON "documents"."document_expense_link" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "document_payment_link_workspace" ON "documents"."document_payment_link" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "review_item_workspace" ON "documents"."review_item" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "document_sale_link_workspace" ON "documents"."document_sale_link" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "stored_blob_workspace" ON "documents"."stored_blob" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "documents"."stored_blob" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document_sale_link" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document_expense_link" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document_collection_link" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document_payment_link" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."review_item" FORCE ROW LEVEL SECURITY;