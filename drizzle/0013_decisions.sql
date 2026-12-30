CREATE TABLE "meetings_archived_decisions" (
	"tenant" text NOT NULL,
	"item" uuid NOT NULL,
	"by" text NOT NULL,
	"why" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_archived_decisions_tenant_item_pk" PRIMARY KEY("tenant","item")
);
--> statement-breakpoint
CREATE TABLE "meetings_ways" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"meeting" text NOT NULL,
	"item" uuid NOT NULL,
	"origin" text,
	"does" jsonb NOT NULL,
	"is_voted" boolean DEFAULT false NOT NULL,
	"chair" jsonb,
	"secretary" jsonb,
	"by" text,
	"made_at" timestamp with time zone DEFAULT now() NOT NULL,
	"state" text NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"told" jsonb,
	"is_answered" boolean DEFAULT true NOT NULL,
	"is_approval_told" boolean DEFAULT false NOT NULL,
	"problem" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_at" timestamp with time zone,
	"told_at" timestamp with time zone,
	"says" jsonb,
	"said_at" timestamp with time zone,
	"ended" jsonb,
	"settled" jsonb,
	"further" jsonb,
	CONSTRAINT "meetings_ways_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "changes" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_archived_decisions" ADD CONSTRAINT "meetings_archived_decisions_item_fk" FOREIGN KEY ("tenant","item") REFERENCES "public"."meetings_items"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_ways" ADD CONSTRAINT "meetings_ways_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_ways" ADD CONSTRAINT "meetings_ways_item_fk" FOREIGN KEY ("tenant","item") REFERENCES "public"."meetings_items"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meetings_ways_origin" ON "meetings_ways" USING btree ("tenant","item","origin");--> statement-breakpoint
CREATE INDEX "meetings_ways_meeting" ON "meetings_ways" USING btree ("tenant","meeting");--> statement-breakpoint
CREATE INDEX "meetings_ways_next" ON "meetings_ways" USING btree ("tenant","next_at") WHERE "meetings_ways"."next_at" is not null;