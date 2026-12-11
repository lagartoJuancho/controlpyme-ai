CREATE TABLE "documents"."document_extraction" (
	"workspace_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"extractor_kind" text NOT NULL,
	"model_name" text,
	"pipeline_version" text NOT NULL,
	"schema_version" text NOT NULL,
	"document_kind" text NOT NULL,
	"extracted_json" jsonb NOT NULL,
	"conflicts_json" jsonb NOT NULL,
	"suggested_party_id" uuid,
	"input_tokens" integer,
	"output_tokens" integer,
	"status" text NOT NULL,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_extraction_workspace_id_id_pk" PRIMARY KEY("workspace_id","id"),
	CONSTRAINT "document_extraction_kind" CHECK ("documents"."document_extraction"."extractor_kind" IN ('afip_pdf_local', 'openai_compatible')),
	CONSTRAINT "document_extraction_document_kind" CHECK ("documents"."document_extraction"."document_kind" IN ('invoice', 'transfer', 'receipt', 'unknown')),
	CONSTRAINT "document_extraction_status" CHECK ("documents"."document_extraction"."status" IN ('succeeded', 'skipped', 'failed')),
	CONSTRAINT "document_extraction_tokens" CHECK ((
          ("documents"."document_extraction"."input_tokens" IS NULL OR "documents"."document_extraction"."input_tokens" >= 0)
          AND ("documents"."document_extraction"."output_tokens" IS NULL OR "documents"."document_extraction"."output_tokens" >= 0)
        ))
);
--> statement-breakpoint
ALTER TABLE "documents"."document_extraction" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "documents"."document" DROP CONSTRAINT "document_processing_received";--> statement-breakpoint
ALTER TABLE "documents"."document" ADD COLUMN "processing_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "documents"."document" ADD COLUMN "next_retry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "documents"."document_extraction" ADD CONSTRAINT "document_extraction_document_fk" FOREIGN KEY ("workspace_id","document_id") REFERENCES "documents"."document"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents"."document_extraction" ADD CONSTRAINT "document_extraction_party_fk" FOREIGN KEY ("workspace_id","suggested_party_id") REFERENCES "parties"."party"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_extraction_document_idx" ON "documents"."document_extraction" USING btree ("workspace_id","document_id","created_at");--> statement-breakpoint
ALTER TABLE "documents"."document" ADD CONSTRAINT "document_processing_status" CHECK ("documents"."document"."processing_status" IN ('received', 'processing', 'processed', 'failed'));--> statement-breakpoint
ALTER TABLE "documents"."document" ADD CONSTRAINT "document_processing_attempts" CHECK ("documents"."document"."processing_attempts" >= 0);--> statement-breakpoint
CREATE POLICY "document_extraction_workspace" ON "documents"."document_extraction" AS PERMISSIVE FOR ALL TO public USING (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK (workspace_id = NULLIF(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
ALTER TABLE "documents"."document_extraction" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT USAGE ON SCHEMA documents TO controlpyme_auth_definer;--> statement-breakpoint
GRANT SELECT, UPDATE ON TABLE documents.document TO controlpyme_auth_definer;--> statement-breakpoint
CREATE FUNCTION documents.claim_received_document()
RETURNS TABLE (
  workspace_id uuid,
  document_id uuid,
  processing_attempts integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = documents, pg_temp
AS $$
DECLARE
  claimed_workspace uuid;
  claimed_document uuid;
  claimed_attempts integer;
BEGIN
  SELECT candidate.workspace_id, candidate.id, candidate.processing_attempts
    INTO claimed_workspace, claimed_document, claimed_attempts
  FROM documents.document AS candidate
  WHERE (
      candidate.processing_status = 'received'
      AND (candidate.next_retry_at IS NULL OR candidate.next_retry_at <= now())
    )
    OR (
      candidate.processing_status = 'processing'
      AND candidate.next_retry_at IS NOT NULL
      AND candidate.next_retry_at <= now()
    )
  ORDER BY candidate.received_at, candidate.id
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF claimed_document IS NULL THEN
    RETURN;
  END IF;

  IF claimed_attempts >= 5 THEN
    UPDATE documents.document AS document
    SET processing_status = 'failed', next_retry_at = NULL
    WHERE document.workspace_id = claimed_workspace AND document.id = claimed_document;
    RETURN;
  END IF;

  UPDATE documents.document AS document
  SET processing_status = 'processing',
      processing_attempts = document.processing_attempts + 1,
      next_retry_at = now() + interval '2 minutes'
  WHERE document.workspace_id = claimed_workspace AND document.id = claimed_document
  RETURNING document.workspace_id, document.id, document.processing_attempts
    INTO claimed_workspace, claimed_document, claimed_attempts;

  workspace_id := claimed_workspace;
  document_id := claimed_document;
  processing_attempts := claimed_attempts;
  RETURN NEXT;
END;
$$;--> statement-breakpoint
ALTER FUNCTION documents.claim_received_document() OWNER TO controlpyme_auth_definer;--> statement-breakpoint
REVOKE ALL ON FUNCTION documents.claim_received_document() FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlpyme_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE documents.document_extraction TO controlpyme_runtime;
    GRANT EXECUTE ON FUNCTION documents.claim_received_document() TO controlpyme_runtime;
  END IF;
END $$;