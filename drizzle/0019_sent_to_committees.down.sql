-- What a committee was to approve first is for the meeting to say again.
ALTER TABLE "meetings_items" DISABLE TRIGGER USER;--> statement-breakpoint
UPDATE "meetings_items" SET "state" = 'asked' WHERE "state" = 'waits';--> statement-breakpoint
ALTER TABLE "meetings_items" ENABLE TRIGGER USER;--> statement-breakpoint
DROP TABLE "meetings_referrals";--> statement-breakpoint
ALTER TABLE "meetings_motions" DROP COLUMN "recommends";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "tasks";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "work";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "recommends";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "asks";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "referral";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "back_on";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "word_for_word";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "approvals";
