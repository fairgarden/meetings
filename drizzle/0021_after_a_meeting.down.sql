DROP TABLE "meetings_steps";--> statement-breakpoint
DROP INDEX "meetings_items_from";--> statement-breakpoint
ALTER TABLE "meetings_referrals" DROP COLUMN "attempts";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "said_at";--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "gone_by_itself";
