CREATE TABLE "document_property" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"type" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "document_property_project_id_kind_key_unique" UNIQUE("project_id","kind","key"),
	CONSTRAINT "document_property_type_check" CHECK ("document_property"."type" IN ('text', 'number', 'date', 'select', 'user', 'issue'))
);
--> statement-breakpoint
ALTER TABLE "project_document" DROP CONSTRAINT "project_document_kind_check";--> statement-breakpoint
ALTER TABLE "document_property" ADD CONSTRAINT "document_property_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_document" ADD CONSTRAINT "project_document_kind_check" CHECK ("project_document"."kind" IN ('page', 'artifact', 'report', 'research', 'kb', 'personal'));