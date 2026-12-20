CREATE TABLE "board_post" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"parent_id" integer,
	"author_user_id" text,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"issue_id" integer,
	"issue_log_id" integer,
	"paths" text[] DEFAULT '{}'::text[] NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "board_post_kind_check" CHECK ("board_post"."kind" IN ('update', 'conflict', 'help', 'claim', 'reply'))
);
--> statement-breakpoint
CREATE TABLE "board_post_watcher" (
	"post_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"subscribed" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "board_post_watcher_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_type_check";--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_target_check";--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "board_post_id" integer;--> statement-breakpoint
ALTER TABLE "board_post" ADD CONSTRAINT "board_post_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_post" ADD CONSTRAINT "board_post_parent_id_board_post_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."board_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_post" ADD CONSTRAINT "board_post_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_post" ADD CONSTRAINT "board_post_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_post" ADD CONSTRAINT "board_post_issue_log_id_issue_log_id_fk" FOREIGN KEY ("issue_log_id") REFERENCES "public"."issue_log"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_post" ADD CONSTRAINT "board_post_resolved_by_user_id_user_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_post_watcher" ADD CONSTRAINT "board_post_watcher_post_id_board_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."board_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_post_watcher" ADD CONSTRAINT "board_post_watcher_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "board_post_project_idx" ON "board_post" USING btree ("project_id","id" DESC NULLS LAST) WHERE "board_post"."parent_id" IS NULL;--> statement-breakpoint
CREATE INDEX "board_post_parent_idx" ON "board_post" USING btree ("parent_id") WHERE "board_post"."parent_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_board_post_id_board_post_id_fk" FOREIGN KEY ("board_post_id") REFERENCES "public"."board_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_board_post_idx" ON "notification" USING btree ("board_post_id") WHERE "notification"."board_post_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_type_check" CHECK ("notification"."type" IN ('assigned', 'mentioned', 'commented', 'state_changed', 'reacted', 'join_request', 'logged', 'flagged'));--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_target_check" CHECK (num_nonnulls("notification"."issue_id", "notification"."document_id", "notification"."initiative_id", "notification"."join_request_id", "notification"."board_post_id") = 1);--> statement-breakpoint
CREATE FUNCTION rev_board_post()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  p integer := CASE WHEN TG_OP = 'DELETE' THEN OLD."project_id" ELSE NEW."project_id" END;
BEGIN
  PERFORM bump_rev('agent-board:' || p, p);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER board_post_rev AFTER INSERT OR UPDATE OR DELETE ON board_post
  FOR EACH ROW EXECUTE FUNCTION rev_board_post();
