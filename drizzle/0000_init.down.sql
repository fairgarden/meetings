-- Undoes 0000_init.sql. Everybody is signed out, whoever is known here is
-- forgotten, and nothing that was still to be sent is.
DROP TABLE IF EXISTS "meetings_revocations";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_replays";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_policy_revisions";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_policy_decisions";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_people";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_operations";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_emails";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_delivered_policies";
--> statement-breakpoint
DROP TABLE IF EXISTS "meetings_client_keys";
