-- What is kept of a motion is what comes after "that": whose it is, and whether
-- they move it or moved it, is put in front of it as it is read.
UPDATE "meetings_items" SET "motion" = regexp_replace("motion", '^\s*I move that\s+', '', 'i') WHERE "motion" ~* '^\s*I move that\s';
