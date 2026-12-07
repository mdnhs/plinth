CREATE TABLE "tech_stack_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tech_stack_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"auto_scroll" boolean DEFAULT false NOT NULL,
	"show_names" boolean DEFAULT true NOT NULL,
	"grayscale_until_hover" boolean DEFAULT false NOT NULL,
	"scroll_speed" text DEFAULT 'slow' NOT NULL,
	"groups_version" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tech_stack_settings_single_row" CHECK ("tech_stack_settings"."id" = 1),
	CONSTRAINT "tech_stack_settings_scroll_speed" CHECK ("tech_stack_settings"."scroll_speed" in ('slow', 'medium', 'fast'))
);
--> statement-breakpoint
CREATE TABLE "technologies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"name" text NOT NULL,
	"monogram" text DEFAULT '' NOT NULL,
	"logo_key" text,
	"logo_variants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"visible" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "technologies" ADD CONSTRAINT "technologies_group_id_tech_stack_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."tech_stack_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tech_stack_groups_name_lower_idx" ON "tech_stack_groups" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "technologies_group_position_idx" ON "technologies" USING btree ("group_id","position");