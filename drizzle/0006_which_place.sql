ALTER TABLE "meetings_attendees" ADD COLUMN "on_body" boolean;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "nobody_opens" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_places" ADD COLUMN "used_for" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_places" ADD COLUMN "openers" jsonb DEFAULT '[]'::jsonb NOT NULL;