CREATE TABLE "meetings_ballot_counts" (
	"tenant" text NOT NULL,
	"ballot" uuid NOT NULL,
	"choice" text NOT NULL,
	"name" text,
	"votes" integer NOT NULL,
	CONSTRAINT "meetings_ballot_counts_tenant_ballot_choice_pk" PRIMARY KEY("tenant","ballot","choice")
);
--> statement-breakpoint
CREATE TABLE "meetings_ballot_turns" (
	"tenant" text NOT NULL,
	"ballot" uuid NOT NULL,
	"person" uuid NOT NULL,
	"how" text NOT NULL,
	CONSTRAINT "meetings_ballot_turns_tenant_ballot_person_pk" PRIMARY KEY("tenant","ballot","person")
);
--> statement-breakpoint
CREATE TABLE "meetings_ballots" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"meeting" text NOT NULL,
	"election" uuid,
	"motion" uuid,
	"round" integer DEFAULT 1 NOT NULL,
	"method" text NOT NULL,
	"words" text NOT NULL,
	"digest" text NOT NULL,
	"seats" integer DEFAULT 1 NOT NULL,
	"choices" jsonb NOT NULL,
	"voters" integer NOT NULL,
	"cast" integer,
	"blank" integer,
	"not_counted" integer,
	"why_not_counted" text,
	"needed" integer,
	"state" text NOT NULL,
	"why" text,
	"tellers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"absentee" jsonb,
	"opened_at" timestamp with time zone NOT NULL,
	"opened_by" text NOT NULL,
	"closed_at" timestamp with time zone,
	"declared_at" timestamp with time zone,
	CONSTRAINT "meetings_ballots_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_candidates" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"meeting" text NOT NULL,
	"election" uuid NOT NULL,
	"nth" integer NOT NULL,
	"account" text,
	"name" text NOT NULL,
	"by" text,
	"by_name" text,
	"from_committee" text,
	"seconded" boolean DEFAULT false NOT NULL,
	"accepts" text,
	"withdrawn" boolean DEFAULT false NOT NULL,
	"may_serve" boolean,
	"why_not" text,
	"words" text,
	"is_off" boolean DEFAULT false NOT NULL,
	"round" integer,
	"how" text,
	"takes" text,
	CONSTRAINT "meetings_candidates_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_devices" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"ballot" uuid NOT NULL,
	"digest" text NOT NULL,
	"digits" text NOT NULL,
	"wrong" integer DEFAULT 0 NOT NULL,
	"is_in" boolean DEFAULT false NOT NULL,
	"person" uuid,
	"is_them" boolean DEFAULT false NOT NULL,
	"is_not_them" boolean DEFAULT false NOT NULL,
	"is_used" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_devices_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_elections" (
	"tenant" text NOT NULL,
	"id" uuid NOT NULL,
	"meeting" text NOT NULL,
	"position" text NOT NULL,
	"title" text NOT NULL,
	"sits" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"seats" integer DEFAULT 1 NOT NULL,
	"kind" text DEFAULT 'term' NOT NULL,
	"from" date,
	"until" date,
	"needs_second" boolean DEFAULT false NOT NULL,
	"state" text DEFAULT 'planned' NOT NULL,
	CONSTRAINT "meetings_elections_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_sealed_ballots" (
	"tenant" text NOT NULL,
	"item" uuid NOT NULL,
	"person" uuid NOT NULL,
	"sealed" text NOT NULL,
	CONSTRAINT "meetings_sealed_ballots_tenant_item_person_pk" PRIMARY KEY("tenant","item","person")
);
--> statement-breakpoint
CREATE TABLE "meetings_tellings" (
	"tenant" text NOT NULL,
	"id" uuid NOT NULL,
	"meeting" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"spec" jsonb NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"problem" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_at" timestamp with time zone,
	"told_at" timestamp with time zone,
	CONSTRAINT "meetings_tellings_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
ALTER TABLE "meetings_ballot_counts" ADD CONSTRAINT "meetings_ballot_counts_ballot_fk" FOREIGN KEY ("tenant","ballot") REFERENCES "public"."meetings_ballots"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_ballot_turns" ADD CONSTRAINT "meetings_ballot_turns_ballot_fk" FOREIGN KEY ("tenant","ballot") REFERENCES "public"."meetings_ballots"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_ballot_turns" ADD CONSTRAINT "meetings_ballot_turns_person_fk" FOREIGN KEY ("tenant","person") REFERENCES "public"."meetings_attendees"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_ballots" ADD CONSTRAINT "meetings_ballots_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_candidates" ADD CONSTRAINT "meetings_candidates_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_candidates" ADD CONSTRAINT "meetings_candidates_election_fk" FOREIGN KEY ("tenant","election") REFERENCES "public"."meetings_elections"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_devices" ADD CONSTRAINT "meetings_devices_ballot_fk" FOREIGN KEY ("tenant","ballot") REFERENCES "public"."meetings_ballots"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_elections" ADD CONSTRAINT "meetings_elections_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_elections" ADD CONSTRAINT "meetings_elections_item_fk" FOREIGN KEY ("tenant","id") REFERENCES "public"."meetings_items"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_sealed_ballots" ADD CONSTRAINT "meetings_sealed_ballots_item_fk" FOREIGN KEY ("tenant","item") REFERENCES "public"."meetings_items"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_sealed_ballots" ADD CONSTRAINT "meetings_sealed_ballots_person_fk" FOREIGN KEY ("tenant","person") REFERENCES "public"."meetings_attendees"("tenant","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_tellings" ADD CONSTRAINT "meetings_tellings_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetings_ballots_meeting" ON "meetings_ballots" USING btree ("tenant","meeting");--> statement-breakpoint
CREATE INDEX "meetings_candidates_election" ON "meetings_candidates" USING btree ("tenant","election","nth");--> statement-breakpoint
CREATE INDEX "meetings_devices_ballot" ON "meetings_devices" USING btree ("tenant","ballot");--> statement-breakpoint
CREATE INDEX "meetings_elections_meeting" ON "meetings_elections" USING btree ("tenant","meeting");--> statement-breakpoint
CREATE INDEX "meetings_tellings_meeting" ON "meetings_tellings" USING btree ("tenant","meeting");--> statement-breakpoint
CREATE INDEX "meetings_tellings_next" ON "meetings_tellings" USING btree ("tenant","next_at") WHERE "meetings_tellings"."next_at" is not null;--> statement-breakpoint
-- An election that is on an agenda already has its row by what its item says.
INSERT INTO "meetings_elections" ("tenant", "id", "meeting", "position", "title")
SELECT "tenant", "id", "meeting", "effect"->'position'->>'id', "effect"->'position'->>'title'
FROM "meetings_items"
WHERE "kind" = 'election' AND "effect"->>'what' = 'office' AND "effect"->'position'->>'id' IS NOT NULL AND "effect"->'position'->>'title' IS NOT NULL;
