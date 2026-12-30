CREATE TABLE "meetings_minutes_editions" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"meeting" text NOT NULL,
	"kind" text NOT NULL,
	"nth" integer NOT NULL,
	"minutes" jsonb NOT NULL,
	"changes" jsonb NOT NULL,
	"digest" text NOT NULL,
	"chair" jsonb,
	"secretary" jsonb,
	"approved" jsonb,
	"made_at" timestamp with time zone DEFAULT now() NOT NULL,
	"printed" text,
	"printed_digest" text,
	CONSTRAINT "meetings_minutes_editions_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_minutes" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"chair" jsonb,
	"secretary" jsonb,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	CONSTRAINT "meetings_minutes_tenant_meeting_pk" PRIMARY KEY("tenant","meeting")
);
--> statement-breakpoint
ALTER TABLE "meetings_minutes_editions" ADD CONSTRAINT "meetings_minutes_editions_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings_minutes" ADD CONSTRAINT "meetings_minutes_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meetings_minutes_editions_nth" ON "meetings_minutes_editions" USING btree ("tenant","meeting","kind","nth");--> statement-breakpoint
-- Once the minutes of a meeting are approved, nothing of it changes any more: not
-- what was written down at it, not what is read beside it, and not what was told
-- of it. Every table that has a part of it goes by this, so that nothing that
-- writes to one can forget to ask. `TG_ARGV[0]` says how the meeting of a row is
-- found, and what comes after it are the columns that are no part of the record.
CREATE FUNCTION "meetings_keep_approved"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	its jsonb := CASE WHEN TG_OP = 'INSERT' THEN to_jsonb(NEW) ELSE to_jsonb(OLD) END;
	of_tenant text := its->>'tenant';
	of_meeting text;
BEGIN
	IF TG_OP = 'UPDATE' AND to_jsonb(NEW) - TG_ARGV[1:] = to_jsonb(OLD) - TG_ARGV[1:] THEN
		RETURN NEW;
	END IF;
	CASE TG_ARGV[0]
		WHEN 'code' THEN of_meeting := its->>'code';
		WHEN 'meeting' THEN of_meeting := its->>'meeting';
		WHEN 'item' THEN SELECT "meeting" INTO of_meeting FROM "meetings_items" WHERE "tenant" = of_tenant AND "id" = (its->>'item')::uuid;
		WHEN 'motion' THEN SELECT "meeting" INTO of_meeting FROM "meetings_motions" WHERE "tenant" = of_tenant AND "id" = (its->>'motion')::uuid;
		WHEN 'election' THEN SELECT "meeting" INTO of_meeting FROM "meetings_elections" WHERE "tenant" = of_tenant AND "id" = (its->>'election')::uuid;
		WHEN 'ballot' THEN SELECT "meeting" INTO of_meeting FROM "meetings_ballots" WHERE "tenant" = of_tenant AND "id" = (its->>'ballot')::uuid;
	END CASE;
	IF EXISTS (SELECT 1 FROM "meetings_minutes" WHERE "tenant" = of_tenant AND "meeting" = of_meeting AND "approved_at" IS NOT NULL) THEN
		RAISE EXCEPTION 'The minutes of that meeting are approved, so nothing of it changes any more' USING ERRCODE = 'FGM01';
	END IF;
	RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;--> statement-breakpoint
-- What was sent, and what was approved, stay as they were. A PDF is printed of
-- each once. An approval that is taken back at the same meeting takes its own with it.
CREATE FUNCTION "meetings_keep_editions"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP = 'UPDATE' AND OLD."printed" IS NULL AND to_jsonb(NEW) - ARRAY['printed', 'printed_digest'] = to_jsonb(OLD) - ARRAY['printed', 'printed_digest'] THEN
		RETURN NEW;
	END IF;
	IF TG_OP = 'DELETE' AND OLD."kind" = 'approved' AND NOT EXISTS (SELECT 1 FROM "meetings_minutes" WHERE "tenant" = OLD."tenant" AND "meeting" = OLD."meeting" AND "approved_at" IS NOT NULL) THEN
		RETURN OLD;
	END IF;
	RAISE EXCEPTION 'Minutes that were sent or approved stay as they were' USING ERRCODE = 'FGM02';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "meetings_meetings_keep_approved" BEFORE UPDATE OR DELETE ON "meetings_meetings" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('code', 'revision', 'roster_at', 'without_account', 'bookers', 'nobody_opens', 'place_id', 'place_is', 'over', 'calling', 'shown');--> statement-breakpoint
CREATE TRIGGER "meetings_sections_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_sections" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting');--> statement-breakpoint
CREATE TRIGGER "meetings_items_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_items" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting');--> statement-breakpoint
CREATE TRIGGER "meetings_attendees_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_attendees" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting');--> statement-breakpoint
CREATE TRIGGER "meetings_motions_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_motions" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting', 'procedure');--> statement-breakpoint
CREATE TRIGGER "meetings_votes_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_votes" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('motion');--> statement-breakpoint
CREATE TRIGGER "meetings_elections_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_elections" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting');--> statement-breakpoint
CREATE TRIGGER "meetings_candidates_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_candidates" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('election');--> statement-breakpoint
CREATE TRIGGER "meetings_ballots_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_ballots" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting');--> statement-breakpoint
CREATE TRIGGER "meetings_ballot_turns_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_ballot_turns" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('ballot');--> statement-breakpoint
CREATE TRIGGER "meetings_ballot_counts_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_ballot_counts" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('ballot');--> statement-breakpoint
CREATE TRIGGER "meetings_files_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_files" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('item');--> statement-breakpoint
CREATE TRIGGER "meetings_tellings_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_tellings" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting', 'state', 'problem', 'attempts', 'next_at', 'told_at');--> statement-breakpoint
CREATE TRIGGER "meetings_changes_keep_approved" BEFORE UPDATE OR DELETE ON "meetings_changes" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting');--> statement-breakpoint
CREATE TRIGGER "meetings_minutes_editions_keep" BEFORE UPDATE OR DELETE ON "meetings_minutes_editions" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_editions"();
