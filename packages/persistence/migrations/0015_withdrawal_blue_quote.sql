ALTER TABLE "treasury"."partner_withdrawal" ADD COLUMN "blue_rate_ars_per_usd" numeric;--> statement-breakpoint
ALTER TABLE "treasury"."partner_withdrawal" ADD COLUMN "usd_amount_minor" bigint;--> statement-breakpoint
ALTER TABLE "treasury"."partner_withdrawal" ADD CONSTRAINT "partner_withdrawal_blue_quote" CHECK ((
          ("treasury"."partner_withdrawal"."blue_rate_ars_per_usd" IS NULL AND "treasury"."partner_withdrawal"."usd_amount_minor" IS NULL)
          OR
          ("treasury"."partner_withdrawal"."blue_rate_ars_per_usd" > 0 AND "treasury"."partner_withdrawal"."usd_amount_minor" >= 0)
        ));