UPDATE "meetings_items" SET "motion" = "filled" ->> 'words' WHERE "motion" IS NULL AND "filled" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "meetings_items" DROP COLUMN "filled";
--> statement-breakpoint
DROP TABLE "meetings_templates";
