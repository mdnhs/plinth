CREATE TABLE "site_footer" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"wordmark" text,
	"copyright_holder" text,
	"license_label" text,
	"license_url" text,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_footer_single_row" CHECK ("site_footer"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "site_pages" (
	"key" text PRIMARY KEY NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"intro" text DEFAULT '' NOT NULL,
	"body" jsonb,
	"body_text" text DEFAULT '' NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"options" jsonb,
	"meta_title" text,
	"meta_description" text,
	"indexed" boolean DEFAULT true NOT NULL,
	"content_updated_at" timestamp with time zone,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_pages_key" CHECK ("site_pages"."key" in ('about', 'privacy', 'terms', 'not_found'))
);
