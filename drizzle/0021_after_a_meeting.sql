CREATE TABLE "meetings_steps" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"step" text NOT NULL,
	"by" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_at" timestamp with time zone NOT NULL,
	CONSTRAINT "meetings_steps_tenant_meeting_step_pk" PRIMARY KEY("tenant","meeting","step")
);
--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "gone_by_itself" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "said_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meetings_referrals" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_steps" ADD CONSTRAINT "meetings_steps_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetings_steps_next" ON "meetings_steps" USING btree ("next_at");--> statement-breakpoint
CREATE INDEX "meetings_items_from" ON "meetings_items" USING btree ("tenant","from_item") WHERE "meetings_items"."from_item" is not null;