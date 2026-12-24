CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"bot_id" uuid NOT NULL,
	"site" varchar(253) DEFAULT '' NOT NULL,
	"test" boolean DEFAULT false NOT NULL,
	"message_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bot_id" uuid NOT NULL,
	"conversation_id" uuid,
	"kind" varchar(10) NOT NULL,
	"status" varchar(20) DEFAULT 'new' NOT NULL,
	"name" varchar(100) NOT NULL,
	"phone" varchar(30) DEFAULT '' NOT NULL,
	"email" varchar(254) DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"product" varchar(200) DEFAULT '' NOT NULL,
	"quantity" integer,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_kind_check" CHECK ("leads"."kind" in ('order', 'contact')),
	CONSTRAINT "leads_status_check" CHECK ("leads"."status" in ('new', 'in_progress', 'done', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"role" varchar(10) NOT NULL,
	"content" text NOT NULL,
	"channel" varchar(10) DEFAULT 'text' NOT NULL,
	"has_photo" boolean DEFAULT false NOT NULL,
	"unanswered" boolean DEFAULT false NOT NULL,
	"feedback" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_role_check" CHECK ("messages"."role" in ('user', 'assistant')),
	CONSTRAINT "messages_channel_check" CHECK ("messages"."channel" in ('text', 'call')),
	CONSTRAINT "messages_feedback_check" CHECK ("messages"."feedback" in (1, -1))
);
--> statement-breakpoint
ALTER TABLE "bots" ADD COLUMN "whatsapp" varchar(20) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "bots" ADD COLUMN "order_api_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "bots" ADD COLUMN "order_api_secret" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_bot_id_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_bot_id_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversations_bot_id_last_message_at_idx" ON "conversations" USING btree ("bot_id","last_message_at");--> statement-breakpoint
CREATE INDEX "leads_bot_id_created_at_idx" ON "leads" USING btree ("bot_id","created_at");--> statement-breakpoint
CREATE INDEX "messages_conversation_id_idx" ON "messages" USING btree ("conversation_id","id");--> statement-breakpoint
CREATE INDEX "messages_bot_id_created_at_idx" ON "messages" USING btree ("bot_id","created_at");