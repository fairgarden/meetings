ALTER TABLE "meetings_items" ADD COLUMN "held_to" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "needs" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "taking_part" integer;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "unmet" jsonb;