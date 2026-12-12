ALTER TABLE "documents"."messaging_conversation" DROP CONSTRAINT "messaging_conversation_flow_type";--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" DROP CONSTRAINT "messaging_conversation_step";--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" DROP CONSTRAINT "messaging_conversation_created_entity";--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" DROP CONSTRAINT "messaging_conversation_document_flow";--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ADD CONSTRAINT "messaging_conversation_flow_type" CHECK ("documents"."messaging_conversation"."flow_type" IN ('sale_text', 'document_triage', 'expense_entry'));--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ADD CONSTRAINT "messaging_conversation_step" CHECK ("documents"."messaging_conversation"."step" IN (
          'awaiting_amount', 'awaiting_customer', 'awaiting_billing_status', 'awaiting_seller',
          'awaiting_sale_match', 'awaiting_direction', 'awaiting_description',
          'awaiting_payment_source', 'completed', 'cancelled'
        ));--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ADD CONSTRAINT "messaging_conversation_created_entity" CHECK (("documents"."messaging_conversation"."created_entity_type" IS NULL AND "documents"."messaging_conversation"."created_entity_id" IS NULL)
          OR ("documents"."messaging_conversation"."created_entity_type" IN ('sale', 'expense') AND "documents"."messaging_conversation"."created_entity_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "documents"."messaging_conversation" ADD CONSTRAINT "messaging_conversation_document_flow" CHECK ("documents"."messaging_conversation"."flow_type" IN ('sale_text', 'expense_entry') OR "documents"."messaging_conversation"."document_id" IS NOT NULL);