CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"body" text NOT NULL,
	"source" text NOT NULL,
	"topic" text,
	"status" text DEFAULT 'new' NOT NULL,
	"read_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_source" CHECK ("messages"."source" in ('section', 'page')),
	CONSTRAINT "messages_status" CHECK ("messages"."status" in ('new', 'done'))
);
--> statement-breakpoint
CREATE TABLE "contact_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"form_enabled" boolean DEFAULT true NOT NULL,
	"spam_protection" boolean DEFAULT true NOT NULL,
	"reply_time_label" text DEFAULT '' NOT NULL,
	"book_call_label" text DEFAULT '' NOT NULL,
	"book_call_url" text,
	"topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quick_replies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"retention_days" integer DEFAULT 365,
	"page_visible" boolean DEFAULT true NOT NULL,
	"page_title" text DEFAULT '' NOT NULL,
	"page_intro" text DEFAULT '' NOT NULL,
	"page_body" jsonb,
	"page_body_text" text DEFAULT '' NOT NULL,
	"page_meta_title" text,
	"page_meta_description" text,
	"page_indexed" boolean DEFAULT true NOT NULL,
	"page_content_updated_at" timestamp with time zone,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_settings_single_row" CHECK ("contact_settings"."id" = 1),
	CONSTRAINT "contact_settings_retention_days" CHECK ("contact_settings"."retention_days" is null or "contact_settings"."retention_days" in (30, 90, 180, 365, 730))
);
--> statement-breakpoint
CREATE INDEX "messages_status_created_idx" ON "messages" USING btree ("status","created_at" DESC NULLS LAST,"id") WHERE "messages"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "messages_deleted_at_idx" ON "messages" USING btree ("deleted_at") WHERE "messages"."deleted_at" is not null;