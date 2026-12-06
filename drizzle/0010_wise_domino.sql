CREATE TABLE "project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"category" text DEFAULT '' NOT NULL,
	"year" integer,
	"live_url" text,
	"repo_url" text,
	"featured" boolean DEFAULT false NOT NULL,
	"cover_key" text,
	"cover_variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"impact" text DEFAULT '' NOT NULL,
	"details" jsonb NOT NULL,
	"details_text" text DEFAULT '' NOT NULL,
	"stack" text[] DEFAULT '{}'::text[] NOT NULL,
	"gallery" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"meta_title" text DEFAULT '' NOT NULL,
	"meta_description" text DEFAULT '' NOT NULL,
	"og_image_key" text,
	"show_on_homepage" boolean DEFAULT true NOT NULL,
	"show_case_study" boolean DEFAULT true NOT NULL,
	"draft" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"published_at" timestamp with time zone,
	"draft_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_slug_unique" UNIQUE("slug"),
	CONSTRAINT "project_status" CHECK ("project"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE TABLE "project_order" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_order_single_row" CHECK ("project_order"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "project_slug_redirect" (
	"old_slug" text PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_slug_redirect" ADD CONSTRAINT "project_slug_redirect_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_status_position_idx" ON "project" USING btree ("status","position");