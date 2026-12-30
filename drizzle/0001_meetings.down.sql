-- Every meeting goes, with its agenda and who was at it. What its files hold
-- stays in the store.
ALTER TABLE "meetings_people" DROP COLUMN "reminders";
--> statement-breakpoint
DROP TABLE "meetings_mailings";
--> statement-breakpoint
DROP TABLE "meetings_changes";
--> statement-breakpoint
DROP TABLE "meetings_files";
--> statement-breakpoint
DROP TABLE "meetings_items";
--> statement-breakpoint
DROP TABLE "meetings_sections";
--> statement-breakpoint
DROP TABLE "meetings_attendees";
--> statement-breakpoint
DROP TABLE "meetings_meetings";
--> statement-breakpoint
DROP TABLE "meetings_settings";
