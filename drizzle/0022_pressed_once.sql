CREATE TABLE "meetings_presses" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"press" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_presses_tenant_press_pk" PRIMARY KEY("tenant","press")
);
--> statement-breakpoint
ALTER TABLE "meetings_presses" ADD CONSTRAINT "meetings_presses_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetings_presses_at" ON "meetings_presses" USING btree ("at");