CREATE TABLE "meetings_templates" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"position" double precision NOT NULL,
	"listed" boolean DEFAULT true NOT NULL,
	"ready" boolean DEFAULT true NOT NULL,
	"name" text,
	"motion" text,
	"blanks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"document" jsonb,
	"changes" jsonb,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_templates_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "filled" jsonb;