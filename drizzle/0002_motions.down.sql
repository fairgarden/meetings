-- Every motion begins with "I move that" again.
UPDATE "meetings_items" SET "motion" = 'I move that ' || "motion" WHERE "motion" IS NOT NULL AND "motion" !~* '^\s*I move that\M';
