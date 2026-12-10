CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "bots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid,
	"name" varchar(100) DEFAULT 'Asko Assistant' NOT NULL,
	"system_prompt" text DEFAULT 'তুমি একজন সহায়ক কাস্টমার সাপোর্ট অ্যাসিস্ট্যান্ট। দেওয়া তথ্যের বাইরে কোনো উত্তর দেবে না। কনটেক্সটে Image URL থাকলে Markdown ফরম্যাটে দেখাবে।' NOT NULL,
	"theme_color" varchar(20) DEFAULT '#2563EB' NOT NULL,
	"welcome_message" text DEFAULT 'হ্যালো! আমি Asko। কীভাবে আপনাকে সাহায্য করতে পারি?' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_chunks" (
	"id" serial PRIMARY KEY NOT NULL,
	"bot_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"content" text NOT NULL,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"embedding" vector(768) NOT NULL,
	"embedding_model" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bot_id" uuid NOT NULL,
	"file_name" varchar(255) NOT NULL,
	"source_type" varchar(50) NOT NULL,
	"file_url" text,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"status" varchar(50) DEFAULT 'processing' NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sources_id_bot_id_key" UNIQUE("id","bot_id"),
	CONSTRAINT "sources_status_check" CHECK ("sources"."status" in ('processing', 'ready', 'failed')),
	CONSTRAINT "sources_source_type_check" CHECK ("sources"."source_type" in ('pdf', 'docx', 'excel', 'csv', 'image', 'text', 'url'))
);
--> statement-breakpoint
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_source_fk" FOREIGN KEY ("source_id","bot_id") REFERENCES "public"."sources"("id","bot_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_bot_id_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_chunks_bot_id_idx" ON "knowledge_chunks" USING btree ("bot_id");--> statement-breakpoint
CREATE INDEX "knowledge_chunks_source_id_idx" ON "knowledge_chunks" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "knowledge_chunks_embedding_idx" ON "knowledge_chunks" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "sources_bot_id_idx" ON "sources" USING btree ("bot_id");