ALTER TABLE "site_settings" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "storage_check_ok" boolean;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "storage_check_reason" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "meta_title" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "og_image_key" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "title_template" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seo_indexing_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seo_sitemap_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seo_structured_data_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seo_canonical_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seo_check_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seo_check_result" jsonb;