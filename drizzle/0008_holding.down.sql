DROP TABLE "meetings_undoes";
--> statement-breakpoint
DROP TABLE "meetings_hands";
--> statement-breakpoint
DROP TABLE "meetings_votes";
--> statement-breakpoint
DROP TABLE "meetings_motions";
--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "corrections", DROP COLUMN "under";
--> statement-breakpoint
ALTER TABLE "meetings_meetings" DROP COLUMN "agenda_approved_at", DROP COLUMN "shown", DROP COLUMN "calling", DROP COLUMN "over", DROP COLUMN "quorum_seen";
