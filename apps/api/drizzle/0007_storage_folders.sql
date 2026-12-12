-- Every bot gets its own storage folder: bots/<botId>/files/<id> and bots/<botId>/images/<id>.
-- The files themselves are copied with `pnpm storage:move`. Keys already in the new form stay.
UPDATE "sources"
SET "storage_key" = 'bots/' || "bot_id" || '/images/' || split_part("storage_key", '/', 3)
WHERE "storage_key" LIKE 'images/%';
--> statement-breakpoint
UPDATE "sources"
SET "storage_key" = 'bots/' || "bot_id" || '/files/' || split_part("storage_key", '/', 2)
WHERE "storage_key" NOT LIKE 'bots/%';
