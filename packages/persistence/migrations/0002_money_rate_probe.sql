CREATE TABLE "persistence"."money_rate_probe" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "persistence"."money_rate_probe_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"amount_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"rate" numeric NOT NULL
);
