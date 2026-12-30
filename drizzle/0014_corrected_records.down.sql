DROP TRIGGER "meetings_candidates_keep_approved" ON "meetings_candidates";--> statement-breakpoint
CREATE TRIGGER "meetings_candidates_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_candidates" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('election');--> statement-breakpoint
CREATE TRIGGER "meetings_tellings_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_tellings" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('meeting', 'state', 'problem', 'attempts', 'next_at', 'told_at');
