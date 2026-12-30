-- What a meeting puts right as it approves the minutes of another goes into the
-- record of that one before they are approved. What other apps are told follows
-- the record, and so can go once more afterwards: nothing else changes it then.
DROP TRIGGER "meetings_tellings_keep_approved" ON "meetings_tellings";--> statement-breakpoint
-- Whoever was elected without being there can say that they take it whenever they
-- hear of it, and nothing of the minutes is other by that.
DROP TRIGGER "meetings_candidates_keep_approved" ON "meetings_candidates";--> statement-breakpoint
CREATE TRIGGER "meetings_candidates_keep_approved" BEFORE INSERT OR UPDATE OR DELETE ON "meetings_candidates" FOR EACH ROW EXECUTE FUNCTION "meetings_keep_approved"('election', 'takes');
