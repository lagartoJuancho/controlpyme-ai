CREATE TABLE "persistence"."concurrency_probe" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL
);
