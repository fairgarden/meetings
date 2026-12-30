ALTER TABLE "meetings_motions" DROP COLUMN "let_through", DROP COLUMN "bylaws", DROP COLUMN "words_adopted", DROP COLUMN "template";
--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "bylaws", DROP COLUMN "sent";
