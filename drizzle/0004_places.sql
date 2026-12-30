CREATE TABLE "meetings_bookings" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"place" uuid NOT NULL,
	"state" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"asked_at" timestamp with time zone,
	"asked_by" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	"said_by" text,
	"to_know" text,
	"is_kept" boolean DEFAULT false NOT NULL,
	"had" timestamp with time zone,
	"told_at" timestamp with time zone,
	CONSTRAINT "meetings_bookings_tenant_meeting_place_pk" PRIMARY KEY("tenant","meeting","place")
);
--> statement-breakpoint
CREATE TABLE "meetings_kept_places" (
	"tenant" text NOT NULL,
	"place" uuid NOT NULL,
	"body" text NOT NULL,
	"week" text,
	"day" text NOT NULL,
	"starts" text NOT NULL,
	"lasts" integer NOT NULL,
	"until" date NOT NULL,
	"said_by" text,
	"by" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_kept_places_tenant_place_body_pk" PRIMARY KEY("tenant","place","body")
);
--> statement-breakpoint
CREATE TABLE "meetings_places" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"position" double precision NOT NULL,
	"listed" boolean DEFAULT true NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"door" text,
	"wheelchair" text DEFAULT 'unknown' NOT NULL,
	"restroom" text DEFAULT 'unknown' NOT NULL,
	"restroom_note" text,
	"ours" boolean DEFAULT false NOT NULL,
	"holds" integer,
	"contact_name" text,
	"contact_phone" text,
	"contact_email" text,
	"note" text,
	"added_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_places_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "place_id" uuid;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "place_is" text;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "bookers" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_bookings" ADD CONSTRAINT "meetings_bookings_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_bookings" ADD CONSTRAINT "meetings_bookings_place_fk" FOREIGN KEY ("tenant","place") REFERENCES "public"."meetings_places"("tenant","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_kept_places" ADD CONSTRAINT "meetings_kept_places_place_fk" FOREIGN KEY ("tenant","place") REFERENCES "public"."meetings_places"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetings_places_position" ON "meetings_places" USING btree ("tenant","position");--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD CONSTRAINT "meetings_meetings_place_fk" FOREIGN KEY ("tenant","place_id") REFERENCES "public"."meetings_places"("tenant","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- The places of the meetings to come, as they were typed, begin the list: what
-- else there is to know of each is still to be filled in, and nobody has
-- written down that one is booked.
INSERT INTO "meetings_places" ("tenant", "position", "name", "added_by")
SELECT "tenant", 1024 * row_number() OVER (PARTITION BY "tenant" ORDER BY min("starts_at"), "place"), "place", min("scheduled_by")
FROM "meetings_meetings" WHERE "place" IS NOT NULL AND "state" IN ('planned', 'noticed') GROUP BY "tenant", "place";
--> statement-breakpoint
UPDATE "meetings_meetings" SET "place_id" = "meetings_places"."id", "place_is" = 'proposed' FROM "meetings_places"
WHERE "meetings_meetings"."tenant" = "meetings_places"."tenant" AND "meetings_meetings"."place" = "meetings_places"."name" AND "meetings_meetings"."state" IN ('planned', 'noticed');
