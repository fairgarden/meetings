CREATE TABLE "meetings_hands" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"account" text NOT NULL,
	"kind" text NOT NULL,
	"raised_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_hands_tenant_meeting_account_kind_pk" PRIMARY KEY("tenant","meeting","account","kind")
);
--> statement-breakpoint
CREATE TABLE "meetings_motions" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"meeting" text NOT NULL,
	"nth" integer NOT NULL,
	"kind" text NOT NULL,
	"item" uuid,
	"is_items" boolean DEFAULT false NOT NULL,
	"about" uuid,
	"title" text,
	"words" text,
	"filled" jsonb,
	"words_first" text,
	"suggested" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"turned" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"mover" text,
	"mover_name" text,
	"from_committee" text,
	"state" text NOT NULL,
	"seconded" boolean DEFAULT false NOT NULL,
	"is_closed" boolean DEFAULT false NOT NULL,
	"takes" text,
	"asks" text,
	"told" boolean DEFAULT false NOT NULL,
	"method" text,
	"for" integer,
	"against" integer,
	"abstained" integer,
	"outcome" text,
	"ruling" text,
	"committee" text,
	"until" text,
	"lasts" integer,
	"made_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"in_minutes" boolean,
	"version" text,
	"procedure" jsonb,
	CONSTRAINT "meetings_motions_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_undoes" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"revision" integer NOT NULL,
	"by" text NOT NULL,
	"what" text NOT NULL,
	"before" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_undoes_tenant_meeting_revision_pk" PRIMARY KEY("tenant","meeting","revision")
);
--> statement-breakpoint
CREATE TABLE "meetings_votes" (
	"tenant" text NOT NULL,
	"motion" uuid NOT NULL,
	"person" uuid NOT NULL,
	"answer" text NOT NULL,
	CONSTRAINT "meetings_votes_tenant_motion_person_pk" PRIMARY KEY("tenant","motion","person")
);
--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "under" uuid;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "corrections" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "quorum_seen" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "over" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "calling" uuid;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "shown" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "agenda_approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meetings_hands" ADD CONSTRAINT "meetings_hands_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD CONSTRAINT "meetings_motions_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD CONSTRAINT "meetings_motions_item_fk" FOREIGN KEY ("tenant","item") REFERENCES "public"."meetings_items"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_undoes" ADD CONSTRAINT "meetings_undoes_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_votes" ADD CONSTRAINT "meetings_votes_motion_fk" FOREIGN KEY ("tenant","motion") REFERENCES "public"."meetings_motions"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_votes" ADD CONSTRAINT "meetings_votes_person_fk" FOREIGN KEY ("tenant","person") REFERENCES "public"."meetings_attendees"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetings_motions_meeting" ON "meetings_motions" USING btree ("tenant","meeting","nth");