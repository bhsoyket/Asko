ALTER TABLE "leads" DROP CONSTRAINT "leads_bot_id_number_unique";--> statement-breakpoint
-- Each kind now counts on its own from 1001, so earlier leads are numbered again.
UPDATE "leads" SET "number" = "numbered"."n" FROM (SELECT "id", 1000 + row_number() OVER (PARTITION BY "bot_id", "kind" ORDER BY "created_at", "id") AS "n" FROM "leads") AS "numbered" WHERE "leads"."id" = "numbered"."id";--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_bot_id_kind_number_unique" UNIQUE("bot_id","kind","number");
