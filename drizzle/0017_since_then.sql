CREATE TABLE "meetings_votes_told" (
	"tenant" text NOT NULL,
	"meeting" text NOT NULL,
	"draft" text NOT NULL,
	"told" jsonb NOT NULL,
	CONSTRAINT "meetings_votes_told_tenant_meeting_draft_pk" PRIMARY KEY("tenant","meeting","draft")
);
--> statement-breakpoint
ALTER TABLE "meetings_devices" ADD COLUMN "is_taken_back" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_items" ADD COLUMN "belongs" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "notice_hours" integer;--> statement-breakpoint
ALTER TABLE "meetings_meetings" ADD COLUMN "preview" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meetings_minutes" ADD COLUMN "since_sent" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_motions" ADD COLUMN "why" text;--> statement-breakpoint
ALTER TABLE "meetings_ways" ADD COLUMN "replaced" jsonb;--> statement-breakpoint
ALTER TABLE "meetings_votes_told" ADD CONSTRAINT "meetings_votes_told_meeting_fk" FOREIGN KEY ("tenant","meeting") REFERENCES "public"."meetings_meetings"("tenant","code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- What procedure was told so far was kept beside the motion that was voted on.
INSERT INTO "meetings_votes_told" ("tenant", "meeting", "draft", "told")
SELECT DISTINCT ON (i."tenant", i."meeting", i."draft") i."tenant", i."meeting", i."draft", m."procedure"
FROM "meetings_motions" m JOIN "meetings_items" i ON i."tenant" = m."tenant" AND i."id" = m."item"
WHERE m."procedure" IS NOT NULL AND i."draft" IS NOT NULL
ORDER BY i."tenant", i."meeting", i."draft", (m."procedure"->>'revision')::integer DESC;--> statement-breakpoint
-- Why something came to nothing was kept among what the chair said, also of meetings whose minutes are approved.
ALTER TABLE "meetings_motions" DISABLE TRIGGER USER;--> statement-breakpoint
UPDATE "meetings_motions" SET "why" = "ruling", "ruling" = NULL
WHERE "ruling" IN ('bylaws', 'changed', 'unsent', 'no-second', 'over', 'words-stand', 'no-quorum', 'something-pending', 'nothing-pending', 'outranked', 'not-amendable', 'main-only', 'debate-closed', 'too-late', 'no-ruling', 'no-vote', 'nothing-tabled', 'nothing-decided', 'taken-up-later', 'no-nominations');--> statement-breakpoint
ALTER TABLE "meetings_motions" ENABLE TRIGGER USER;
