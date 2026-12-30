-- A notice that waits is with the service that delivers it, and goes at its
-- time all the same: so it counts as given. What was taken back is no more.
UPDATE "meetings_meetings" SET "state" = 'noticed', "noticed_at" = "notice_goes_at" WHERE "state" = 'planned' AND "notice_goes_at" IS NOT NULL;
--> statement-breakpoint
DELETE FROM "meetings_mailings" WHERE "taken_back_at" IS NOT NULL;
--> statement-breakpoint
UPDATE "meetings_mailings" SET "sent_at" = "goes_at", "next_at" = NULL WHERE "goes_at" IS NOT NULL AND "sent_at" IS NULL;
--> statement-breakpoint
ALTER TABLE "meetings_meetings" DROP COLUMN "notice_goes_at";
--> statement-breakpoint
ALTER TABLE "meetings_mailings" DROP COLUMN "letters_mailed";
--> statement-breakpoint
ALTER TABLE "meetings_mailings" DROP COLUMN "taken_back_at";
--> statement-breakpoint
ALTER TABLE "meetings_mailings" DROP COLUMN "asked";
--> statement-breakpoint
ALTER TABLE "meetings_mailings" DROP COLUMN "said";
--> statement-breakpoint
ALTER TABLE "meetings_mailings" DROP COLUMN "goes_at";
