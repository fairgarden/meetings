-- Every place goes, with whom to ask there and what was booked. What everybody
-- was told of where a meeting is stays with the meeting.
ALTER TABLE "meetings_meetings" DROP CONSTRAINT "meetings_meetings_place_fk";
--> statement-breakpoint
ALTER TABLE "meetings_meetings" DROP COLUMN "place_id";
--> statement-breakpoint
ALTER TABLE "meetings_meetings" DROP COLUMN "place_is";
--> statement-breakpoint
ALTER TABLE "meetings_meetings" DROP COLUMN "bookers";
--> statement-breakpoint
DROP TABLE "meetings_kept_places";
--> statement-breakpoint
DROP TABLE "meetings_bookings";
--> statement-breakpoint
DROP TABLE "meetings_places";
