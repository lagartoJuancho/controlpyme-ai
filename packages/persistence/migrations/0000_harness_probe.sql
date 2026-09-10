CREATE SCHEMA IF NOT EXISTS "persistence";
--> statement-breakpoint
CREATE TABLE "persistence"."harness_probe" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "persistence"."harness_probe_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
COMMENT ON TABLE "persistence"."harness_probe" IS 'EP-14-003/#36 harness marker only; not a product table.';
