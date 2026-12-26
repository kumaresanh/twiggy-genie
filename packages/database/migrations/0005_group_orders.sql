CREATE TABLE "order_shares" (
	"order_id" text NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"total" integer NOT NULL,
	CONSTRAINT "order_shares_order_id_user_id_pk" PRIMARY KEY("order_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "carts" ADD COLUMN "share_id" text;--> statement-breakpoint
ALTER TABLE "carts" ADD COLUMN "host_cart_id" text;--> statement-breakpoint
ALTER TABLE "carts" ADD COLUMN "nickname" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "share_id" text;--> statement-breakpoint
ALTER TABLE "order_shares" ADD CONSTRAINT "order_shares_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_shares" ADD CONSTRAINT "order_shares_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_host_cart_id_carts_id_fk" FOREIGN KEY ("host_cart_id") REFERENCES "public"."carts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_share_id_unique" UNIQUE("share_id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_share_id_unique" UNIQUE("share_id");