CREATE TABLE "recaps" (
	"day" date PRIMARY KEY NOT NULL,
	"posted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"message_id" text
);
--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "detected_at" timestamp with time zone DEFAULT now() NOT NULL;