-- A vote that didn't count is of approved minutes as well, which nothing else changes.
ALTER TABLE "meetings_items" DISABLE TRIGGER USER;--> statement-breakpoint
ALTER TABLE "meetings_motions" DISABLE TRIGGER USER;--> statement-breakpoint
UPDATE "meetings_items" SET "outcome" = 'postponed' WHERE "outcome" = 'not-yet';--> statement-breakpoint
UPDATE "meetings_items" SET "from_outcome" = 'postponed' WHERE "from_outcome" = 'not-yet';--> statement-breakpoint
UPDATE "meetings_motions" SET "outcome" = 'postponed' WHERE "outcome" = 'not-yet';--> statement-breakpoint
ALTER TABLE "meetings_items" ENABLE TRIGGER USER;--> statement-breakpoint
ALTER TABLE "meetings_motions" ENABLE TRIGGER USER;--> statement-breakpoint
ALTER TABLE "meetings_motions" DROP COLUMN "unmet";--> statement-breakpoint
ALTER TABLE "meetings_motions" DROP COLUMN "taking_part";--> statement-breakpoint
ALTER TABLE "meetings_motions" DROP COLUMN "needs";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "held_to";
