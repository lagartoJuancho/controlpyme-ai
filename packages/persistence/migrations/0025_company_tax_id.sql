ALTER TABLE "organization"."company" ADD COLUMN "tax_id" text;--> statement-breakpoint
ALTER TABLE "organization"."company" ADD CONSTRAINT "company_tax_id_format" CHECK ("organization"."company"."tax_id" IS NULL OR "organization"."company"."tax_id" ~ '^[0-9]{2}-[0-9]{8}-[0-9]$');
