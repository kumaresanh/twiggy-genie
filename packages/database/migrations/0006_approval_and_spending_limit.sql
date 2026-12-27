ALTER TABLE "access_tokens" ADD COLUMN "spending_limit" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "approved_via" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "asked_twice_because" text[];--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "assistant" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "access_token_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_access_token_id_access_tokens_id_fk" FOREIGN KEY ("access_token_id") REFERENCES "public"."access_tokens"("id") ON DELETE set null ON UPDATE no action;