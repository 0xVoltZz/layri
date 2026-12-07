CREATE TABLE "sandboxes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"preset" text DEFAULT 'fresh' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"sandbox_id" uuid DEFAULT nullif(current_setting('app.sandbox', true), '')::uuid NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tasks_sandbox_id_id_pk" PRIMARY KEY("sandbox_id","id")
);
--> statement-breakpoint
ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_sandbox_id_sandboxes_id_fk" FOREIGN KEY ("sandbox_id") REFERENCES "public"."sandboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tasks_sandbox" ON "tasks" AS PERMISSIVE FOR ALL TO "app_user" USING (sandbox_id = nullif(current_setting('app.sandbox', true), '')::uuid) WITH CHECK (sandbox_id = nullif(current_setting('app.sandbox', true), '')::uuid);