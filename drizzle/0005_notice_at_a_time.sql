ALTER TABLE "meetings_mailings" ADD COLUMN "goes_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meetings_mailings" ADD COLUMN "said" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_mailings" ADD COLUMN "asked" text;--> statement-breakpoint
ALTER TABLE "meetings_mailings" ADD COLUMN "taken_back_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meetings_mailings" ADD COLUMN "letters_mailed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "notice_goes_at" timestamp with time zone;