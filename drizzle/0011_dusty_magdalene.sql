CREATE TABLE "education" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text DEFAULT 'degree' NOT NULL,
	"degree" text NOT NULL,
	"institution" text NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"start_year" integer NOT NULL,
	"end_year" integer,
	"result" text DEFAULT '' NOT NULL,
	"logo_key" text,
	"logo_variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "education_type" CHECK ("education"."type" in ('degree', 'course', 'certificate'))
);
--> statement-breakpoint
CREATE TABLE "education_order" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "education_order_single_row" CHECK ("education_order"."id" = 1)
);
--> statement-breakpoint
CREATE INDEX "education_visible_position_idx" ON "education" USING btree ("visible","position");