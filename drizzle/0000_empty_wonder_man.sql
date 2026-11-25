CREATE TABLE "site_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"mode" text DEFAULT 'system' NOT NULL,
	"accent" text DEFAULT 'green' NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"storage_account_id" text,
	"storage_bucket" text,
	"storage_access_key_id" text,
	"storage_public_base_url" text,
	"github_username" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_settings_single_row" CHECK ("site_settings"."id" = 1),
	CONSTRAINT "site_settings_mode_valid" CHECK ("site_settings"."mode" in ('light', 'dark', 'system')),
	CONSTRAINT "site_settings_accent_valid" CHECK ("site_settings"."accent" in ('green', 'blue', 'violet', 'orange', 'rose'))
);
--> statement-breakpoint
CREATE TABLE "secret" (
	"key" text PRIMARY KEY NOT NULL,
	"ciphertext" "bytea" NOT NULL,
	"iv" "bytea" NOT NULL,
	"salt" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"name" text NOT NULL,
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limit_name_key_pk" PRIMARY KEY("name","key")
);
