CREATE TABLE "meetings_client_keys" (
	"tenant" text NOT NULL,
	"kid" text NOT NULL,
	"sealed" text NOT NULL,
	"sealed_with" text NOT NULL,
	"due" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_client_keys_tenant_kid_pk" PRIMARY KEY("tenant","kid")
);
--> statement-breakpoint
CREATE TABLE "meetings_delivered_policies" (
	"tenant" text NOT NULL,
	"base" text NOT NULL,
	"version" integer NOT NULL,
	"adopted_at" timestamp with time zone NOT NULL,
	"revision" text NOT NULL,
	"minified" "bytea",
	"whole" "bytea",
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_delivered_policies_pk" PRIMARY KEY("tenant","base")
);
--> statement-breakpoint
CREATE TABLE "meetings_emails" (
	"tenant" text NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"sub" text NOT NULL,
	"about" jsonb NOT NULL,
	"preview" boolean DEFAULT false NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "meetings_emails_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_operations" (
	"token" text PRIMARY KEY NOT NULL,
	"operation" text NOT NULL,
	"performed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meetings_people" (
	"tenant" text NOT NULL,
	"sub" text NOT NULL,
	"name" text,
	"member" boolean DEFAULT false NOT NULL,
	"roles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"told" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"forget_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_people_tenant_sub_pk" PRIMARY KEY("tenant","sub")
);
--> statement-breakpoint
CREATE TABLE "meetings_policy_decisions" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"path" text NOT NULL,
	"subject" text,
	"input" jsonb,
	"result" jsonb,
	"error" text,
	"labels" jsonb NOT NULL,
	"erased" jsonb,
	"evaluation_ns" bigint NOT NULL,
	"decided_at" timestamp with time zone NOT NULL,
	CONSTRAINT "meetings_policy_decisions_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_policy_revisions" (
	"revision" text PRIMARY KEY NOT NULL,
	"disclosure" jsonb NOT NULL,
	"first_used_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meetings_replays" (
	"tenant" text NOT NULL,
	"id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "meetings_replays_tenant_id_pk" PRIMARY KEY("tenant","id")
);
--> statement-breakpoint
CREATE TABLE "meetings_revocations" (
	"tenant" text NOT NULL,
	"kind" text NOT NULL,
	"id" text NOT NULL,
	"before" timestamp with time zone,
	"until" timestamp with time zone NOT NULL,
	CONSTRAINT "meetings_revocations_tenant_kind_id_pk" PRIMARY KEY("tenant","kind","id")
);
--> statement-breakpoint
CREATE INDEX "meetings_client_keys_sealed_with" ON "meetings_client_keys" USING btree ("sealed_with");--> statement-breakpoint
CREATE INDEX "meetings_emails_next" ON "meetings_emails" USING btree ("tenant","next_at");--> statement-breakpoint
CREATE INDEX "meetings_people_forget" ON "meetings_people" USING btree ("tenant","forget_at") WHERE "meetings_people"."forget_at" is not null;--> statement-breakpoint
CREATE INDEX "meetings_policy_decisions_subject" ON "meetings_policy_decisions" USING btree ("tenant","subject","decided_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "meetings_policy_decisions_decided_at" ON "meetings_policy_decisions" USING btree ("decided_at");--> statement-breakpoint
CREATE INDEX "meetings_replays_expires_at" ON "meetings_replays" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "meetings_revocations_until" ON "meetings_revocations" USING btree ("tenant","until");