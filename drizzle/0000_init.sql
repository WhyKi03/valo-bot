CREATE TABLE "accounts" (
	"puuid" text PRIMARY KEY NOT NULL,
	"discord_id" text NOT NULL,
	"name" text NOT NULL,
	"tag" text NOT NULL,
	"region" text NOT NULL,
	"is_main" boolean DEFAULT false NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"match_id" text NOT NULL,
	"puuid" text NOT NULL,
	"map" text,
	"mode" text,
	"season_id" text,
	"agent" text NOT NULL,
	"kills" integer NOT NULL,
	"deaths" integer NOT NULL,
	"assists" integer NOT NULL,
	"headshots" integer NOT NULL,
	"bodyshots" integer NOT NULL,
	"legshots" integer NOT NULL,
	"won" boolean NOT NULL,
	"rr_change" integer,
	"played_at" timestamp with time zone NOT NULL,
	CONSTRAINT "matches_match_id_puuid_pk" PRIMARY KEY("match_id","puuid")
);
--> statement-breakpoint
CREATE TABLE "rr_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"puuid" text NOT NULL,
	"tier" integer NOT NULL,
	"rr" integer NOT NULL,
	"elo" integer NOT NULL,
	"taken_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_puuid_accounts_puuid_fk" FOREIGN KEY ("puuid") REFERENCES "public"."accounts"("puuid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rr_snapshots" ADD CONSTRAINT "rr_snapshots_puuid_accounts_puuid_fk" FOREIGN KEY ("puuid") REFERENCES "public"."accounts"("puuid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_discord_id_idx" ON "accounts" USING btree ("discord_id");--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_one_main_per_user" ON "accounts" USING btree ("discord_id") WHERE "accounts"."is_main";--> statement-breakpoint
CREATE INDEX "matches_puuid_played_at_idx" ON "matches" USING btree ("puuid","played_at");--> statement-breakpoint
CREATE INDEX "rr_snapshots_puuid_taken_at_idx" ON "rr_snapshots" USING btree ("puuid","taken_at");