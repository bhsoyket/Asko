CREATE TABLE "bot_sites" (
	"bot_id" uuid NOT NULL,
	"host" varchar(253) NOT NULL,
	"messages" integer DEFAULT 0 NOT NULL,
	"last_message_at" timestamp with time zone,
	"refused_at" timestamp with time zone,
	CONSTRAINT "bot_sites_bot_id_host_pk" PRIMARY KEY("bot_id","host")
);
--> statement-breakpoint
ALTER TABLE "bot_sites" ADD CONSTRAINT "bot_sites_bot_id_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;