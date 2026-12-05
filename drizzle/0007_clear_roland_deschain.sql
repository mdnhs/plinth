CREATE TABLE "experience" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"employment_type" text DEFAULT 'full-time' NOT NULL,
	"start_month" text,
	"end_month" text,
	"is_current" boolean DEFAULT false NOT NULL,
	"logo_key" text,
	"logo_variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"details" jsonb NOT NULL,
	"details_text" text DEFAULT '' NOT NULL,
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"gallery" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"meta_title" text DEFAULT '' NOT NULL,
	"meta_description" text DEFAULT '' NOT NULL,
	"og_image_key" text,
	"show_on_homepage" boolean DEFAULT true NOT NULL,
	"show_details_link" boolean DEFAULT true NOT NULL,
	"draft" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"published_at" timestamp with time zone,
	"draft_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "experience_slug_unique" UNIQUE("slug"),
	CONSTRAINT "experience_status" CHECK ("experience"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE TABLE "experience_order" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "experience_order_single_row" CHECK ("experience_order"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "experience_slug_redirect" (
	"old_slug" text PRIMARY KEY NOT NULL,
	"experience_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "experience_slug_redirect" ADD CONSTRAINT "experience_slug_redirect_experience_id_experience_id_fk" FOREIGN KEY ("experience_id") REFERENCES "public"."experience"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "experience_position_idx" ON "experience" USING btree ("position");