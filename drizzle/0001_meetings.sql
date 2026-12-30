CREATE TABLE "meetings_attendees" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"account" text,
	"name" text,
	"positions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"votes" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'expected' NOT NULL,
	"said" text,
	"reason" text,
	"marked_at" timestamp with time zone,
	"marked_by" text,
	CONSTRAINT "meetings_attendees_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_changes" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"revision" integer NOT NULL,
	"by" text NOT NULL,
	"what" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_changes_tenant_meeting_revision_pk" PRIMARY KEY("tenant","meeting","revision")
);
--> statement-breakpoint
CREATE TABLE "meetings_files" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"item" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"caption" text,
	"alt" text,
	"size" integer NOT NULL,
	"type" text NOT NULL,
	"width" integer,
	"height" integer,
	"position" integer NOT NULL,
	"key" text NOT NULL,
	"added_by" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_files_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_items" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"position" double precision NOT NULL,
	"kind" text NOT NULL,
	"title" text,
	"motion" text,
	"about" text,
	"mover" text,
	"mover_name" text,
	"asked_by" text NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"state" text DEFAULT 'on' NOT NULL,
	"aside_note" text,
	"reporter" text,
	"report" text,
	"draft" text,
	"minutes_of" text,
	"from_item" uuid,
	"from_outcome" text,
	"from_committee" text,
	"minutes" integer,
	"effect" jsonb,
	"notes" text,
	"summary" text,
	"outcome" text,
	CONSTRAINT "meetings_items_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_mailings" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"meeting" text NOT NULL,
	"what" text NOT NULL,
	"nth" integer DEFAULT 1 NOT NULL,
	"before" jsonb,
	"printed" text,
	"preview" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"name" text,
	"sent_to" integer,
	CONSTRAINT "meetings_mailings_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_meetings" (
	"tenant" text NOT NULL,
	"code" text NOT NULL,
	"body" text NOT NULL,
	"body_name" text,
	"kind" text NOT NULL,
	"title" text,
	"purpose" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"place" text,
	"join_url" text,
	"state" text DEFAULT 'planned' NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"step" text,
	"chair" text,
	"secretary" text,
	"agenda_closes_at" timestamp with time zone,
	"notice_days" integer NOT NULL,
	"notice_in_documents" boolean NOT NULL,
	"noticed_at" timestamp with time zone,
	"told" jsonb,
	"started_at" timestamp with time zone,
	"adjourned_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_because" text,
	"previous" text,
	"scheduled_by" text NOT NULL,
	"roster_at" timestamp with time zone,
	"without_account" integer DEFAULT 0 NOT NULL,
	"quorum" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_meetings_tenant_code_pk" PRIMARY KEY("tenant","code")
);
--> statement-breakpoint
CREATE TABLE "meetings_sections" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"position" double precision NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "meetings_sections_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_settings" (
	"tenant" text PRIMARY KEY NOT NULL,
	"time_zone" text NOT NULL,
	"guidelines" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meetings_people" ADD COLUMN "reminders" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_attendees" ADD CONSTRAINT "meetings_attendees_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_changes" ADD CONSTRAINT "meetings_changes_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_files" ADD CONSTRAINT "meetings_files_item_fk" FOREIGN KEY ("tenant","item") REFERENCES "public"."meetings_items"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD CONSTRAINT "meetings_items_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_mailings" ADD CONSTRAINT "meetings_mailings_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_sections" ADD CONSTRAINT "meetings_sections_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meetings_attendees_account" ON "meetings_attendees" USING btree ("tenant","meeting","account");--> statement-breakpoint
CREATE INDEX "meetings_files_item" ON "meetings_files" USING btree ("tenant","item","position");--> statement-breakpoint
CREATE INDEX "meetings_items_meeting" ON "meetings_items" USING btree ("tenant","meeting","position");--> statement-breakpoint
CREATE UNIQUE INDEX "meetings_mailings_nth" ON "meetings_mailings" USING btree ("tenant","meeting","what","nth");--> statement-breakpoint
CREATE INDEX "meetings_mailings_next" ON "meetings_mailings" USING btree ("tenant","next_at") WHERE "meetings_mailings"."next_at" is not null;--> statement-breakpoint
CREATE INDEX "meetings_meetings_starts" ON "meetings_meetings" USING btree ("tenant","starts_at");--> statement-breakpoint
CREATE INDEX "meetings_sections_meeting" ON "meetings_sections" USING btree ("tenant","meeting","position");