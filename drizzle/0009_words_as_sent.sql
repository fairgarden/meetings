ALTER TABLE "meetings_items" ADD COLUMN "sent" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "bylaws" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "template" text;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "words_adopted" text;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "bylaws" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "let_through" text;--> statement-breakpoint
UPDATE "meetings_motions" SET "template" = "filled" ->> 'from' WHERE "filled" IS NOT NULL;
