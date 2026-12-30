ALTER TABLE "meetings_motions" DISABLE TRIGGER USER;--> statement-breakpoint
UPDATE "meetings_motions" SET "ruling" = "why" WHERE "why" IS NOT NULL AND "ruling" IS NULL;--> statement-breakpoint
ALTER TABLE "meetings_motions" ENABLE TRIGGER USER;--> statement-breakpoint
DROP TABLE "meetings_votes_told";--> statement-breakpoint
ALTER TABLE "meetings_ways" DROP COLUMN "replaced";--> statement-breakpoint
ALTER TABLE "meetings_motions" DROP COLUMN "why";--> statement-breakpoint
ALTER TABLE "meetings_minutes" DROP COLUMN "since_sent";--> statement-breakpoint
ALTER TABLE "meetings_meetings" DROP COLUMN "preview";--> statement-breakpoint
ALTER TABLE "meetings_meetings" DROP COLUMN "notice_hours";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "belongs";--> statement-breakpoint
ALTER TABLE "meetings_devices" DROP COLUMN "is_taken_back";
