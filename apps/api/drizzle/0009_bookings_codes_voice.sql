ALTER TABLE "leads" DROP CONSTRAINT "leads_kind_check";--> statement-breakpoint
ALTER TABLE "bots" ADD COLUMN "voice" varchar(30) DEFAULT 'Kore' NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "number" integer;--> statement-breakpoint
-- Leads made before codes existed get numbers in the order they came in.
UPDATE "leads" SET "number" = "numbered"."n" FROM (SELECT "id", 1000 + row_number() OVER (PARTITION BY "bot_id" ORDER BY "created_at", "id") AS "n" FROM "leads") AS "numbered" WHERE "leads"."id" = "numbered"."id";--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "details" varchar(200) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "date" varchar(10) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_bot_id_number_unique" UNIQUE("bot_id","number");--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_kind_check" CHECK ("leads"."kind" in ('order', 'booking', 'contact'));