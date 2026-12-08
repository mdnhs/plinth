CREATE TABLE "blog_post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"body" jsonb NOT NULL,
	"body_text" text DEFAULT '' NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"cover_key" text,
	"cover_variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cover_alt" text DEFAULT '' NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"show_on_homepage" boolean DEFAULT true NOT NULL,
	"meta_title" text DEFAULT '' NOT NULL,
	"meta_description" text DEFAULT '' NOT NULL,
	"og_image_key" text,
	"draft" jsonb,
	"published_at" timestamp with time zone,
	"scheduled_at" timestamp with time zone,
	"first_published_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"draft_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blog_post_slug_unique" UNIQUE("slug"),
	CONSTRAINT "blog_post_status" CHECK ("blog_post"."status" in ('draft', 'scheduled', 'published')),
	CONSTRAINT "blog_post_scheduled_at" CHECK ("blog_post"."status" <> 'scheduled' or "blog_post"."scheduled_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "blog_post_slug_redirect" (
	"old_slug" text PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blog_post_slug_redirect" ADD CONSTRAINT "blog_post_slug_redirect_post_id_blog_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."blog_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "blog_post_single_pin_idx" ON "blog_post" USING btree ("pinned") WHERE "blog_post"."pinned";--> statement-breakpoint
CREATE INDEX "blog_post_status_published_idx" ON "blog_post" USING btree ("status","published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "blog_post_tags_idx" ON "blog_post" USING gin ("tags");