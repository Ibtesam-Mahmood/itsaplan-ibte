CREATE TABLE "issue_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"issue_id" integer NOT NULL,
	"author_user_id" text,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"agent_run_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issue_log_kind_check" CHECK ("issue_log"."kind" IN ('dev', 'review', 'other'))
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_type_check";--> statement-breakpoint
ALTER TABLE "issue_log" ADD CONSTRAINT "issue_log_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."issue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_log" ADD CONSTRAINT "issue_log_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_log" ADD CONSTRAINT "issue_log_agent_run_id_agent_run_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_run"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "issue_log_issue_idx" ON "issue_log" USING btree ("issue_id","id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_type_check" CHECK ("notification"."type" IN ('assigned', 'mentioned', 'commented', 'state_changed', 'reacted', 'join_request', 'logged'));--> statement-breakpoint
CREATE TRIGGER issue_log_rev AFTER INSERT OR UPDATE OR DELETE ON issue_log
  FOR EACH ROW EXECUTE FUNCTION rev_issue_child('issue_id', 'detail');
