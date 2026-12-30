CREATE TABLE "meetings_referrals" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"what" text NOT NULL,
	"meeting" text NOT NULL,
	"item" uuid NOT NULL,
	"name" text NOT NULL,
	"body" text NOT NULL,
	"words" text,
	"by" date,
	"tasks" jsonb,
	"says" jsonb,
	"waits" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"told_at" timestamp with time zone,
	"reminded_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"next_at" timestamp with time zone,
	CONSTRAINT "meetings_referrals_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "approvals" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "word_for_word" boolean;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "back_on" date;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "referral" uuid;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "asks" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "recommends" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "work" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "tasks" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "recommends" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_referrals" ADD CONSTRAINT "meetings_referrals_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_referrals" ADD CONSTRAINT "meetings_referrals_item_fk" FOREIGN KEY ("tenant","item") REFERENCES "public"."meetings_items"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meetings_referrals_item" ON "meetings_referrals" USING btree ("tenant","item","body");--> statement-breakpoint
CREATE INDEX "meetings_referrals_open" ON "meetings_referrals" USING btree ("tenant","body") WHERE "meetings_referrals"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "meetings_referrals_next" ON "meetings_referrals" USING btree ("next_at") WHERE "meetings_referrals"."next_at" is not null;