CREATE TABLE "document_label" (
	"document_id" integer NOT NULL,
	"label_id" integer NOT NULL,
	CONSTRAINT "document_label_document_id_label_id_pk" PRIMARY KEY("document_id","label_id")
);
--> statement-breakpoint
CREATE TABLE "issue_log_label" (
	"log_id" integer NOT NULL,
	"label_id" integer NOT NULL,
	CONSTRAINT "issue_log_label_log_id_label_id_pk" PRIMARY KEY("log_id","label_id")
);
--> statement-breakpoint
ALTER TABLE "label" ALTER COLUMN "project_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "label" ADD COLUMN "workspace_id" integer;--> statement-breakpoint
ALTER TABLE "document_label" ADD CONSTRAINT "document_label_document_id_project_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."project_document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_label" ADD CONSTRAINT "document_label_label_id_label_id_fk" FOREIGN KEY ("label_id") REFERENCES "public"."label"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_log_label" ADD CONSTRAINT "issue_log_label_log_id_issue_log_id_fk" FOREIGN KEY ("log_id") REFERENCES "public"."issue_log"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issue_log_label" ADD CONSTRAINT "issue_log_label_label_id_label_id_fk" FOREIGN KEY ("label_id") REFERENCES "public"."label"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "label" ADD CONSTRAINT "label_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "label_workspace_name_idx" ON "label" USING btree ("workspace_id","name");--> statement-breakpoint
ALTER TABLE "label" ADD CONSTRAINT "label_scope_check" CHECK (("label"."project_id" IS NULL) <> ("label"."workspace_id" IS NULL));
--> statement-breakpoint
CREATE TRIGGER document_label_rev AFTER INSERT OR UPDATE OR DELETE ON document_label
  FOR EACH ROW EXECUTE FUNCTION rev_document_child();--> statement-breakpoint
CREATE OR REPLACE FUNCTION rev_issue_log_label() RETURNS trigger AS $$
DECLARE
  log_id integer;
  target_id integer;
  p integer;
  i integer;
BEGIN
  IF TG_OP = 'DELETE' THEN log_id := OLD.log_id; ELSE log_id := NEW.log_id; END IF;
  SELECT l.issue_id, s.project_id, s.initiative_id INTO target_id, p, i
  FROM issue_log l JOIN issue s ON s.id = l.issue_id
  WHERE l.id = log_id;
  IF p IS NULL THEN RETURN NULL; END IF;
  PERFORM bump_rev('issue:' || target_id, p);
  IF i IS NOT NULL THEN PERFORM bump_rev('initiative:' || i, p); END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER issue_log_label_rev AFTER INSERT OR UPDATE OR DELETE ON issue_log_label
  FOR EACH ROW EXECUTE FUNCTION rev_issue_log_label();
