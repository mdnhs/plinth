CREATE TABLE "github_snapshot" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"username" text NOT NULL,
	"calendar" jsonb,
	"total" integer,
	"fetched_at" timestamp with time zone,
	"last_attempt_at" timestamp with time zone,
	"last_error_code" text,
	"last_error_at" timestamp with time zone,
	"rate_limit_reset_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "github_snapshot_single_row" CHECK ("github_snapshot"."id" = 1)
);
