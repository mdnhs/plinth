CREATE TABLE "homepage_layout" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"sections" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "homepage_layout_single_row" CHECK ("homepage_layout"."id" = 1)
);
