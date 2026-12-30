CREATE TABLE "meetings_suggestions" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"meeting" text NOT NULL,
	"about" text,
	"put_right" jsonb,
	"words" text NOT NULL,
	"besides" text,
	"words_first" text,
	"why" text,
	"by" jsonb NOT NULL,
	"made_at" timestamp with time zone DEFAULT now() NOT NULL,
	"taken_in" jsonb,
	"taken_at" timestamp with time zone,
	"brought_to" text,
	CONSTRAINT "meetings_suggestions_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
ALTER TABLE "meetings_ways" ADD COLUMN "corrected" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_suggestions" ADD CONSTRAINT "meetings_suggestions_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetings_suggestions_meeting" ON "meetings_suggestions" USING btree ("tenant","meeting","made_at");