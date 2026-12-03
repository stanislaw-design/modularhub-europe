CREATE TABLE "project_request_view" (
	"project_request_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_request_view_project_request_id_user_id_pk" PRIMARY KEY("project_request_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "project_quote" ADD COLUMN "client_viewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project_request_view" ADD CONSTRAINT "project_request_view_project_request_id_project_request_id_fk" FOREIGN KEY ("project_request_id") REFERENCES "public"."project_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_request_view" ADD CONSTRAINT "project_request_view_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_request_view_user_idx" ON "project_request_view" USING btree ("user_id");--> statement-breakpoint
-- Spec 0088 AC-31: wypełnienie, żeby liczniki nie skoczyły w dniu wdrożenia.
-- 1) Wiersz „otwarte” dla każdego użytkownika firmy (właściciel z producer.user_id i członkowie
--    z producer_member) przy każdym ogłoszeniu, które ta firma już wyceniła.
INSERT INTO "project_request_view" ("project_request_id", "user_id", "viewed_at")
SELECT DISTINCT q."project_request_id", u."user_id", now()
FROM "project_quote" q
JOIN (
	SELECT p."id" AS "producer_id", p."user_id" FROM "producer" p
	UNION
	SELECT m."producer_id", m."user_id" FROM "producer_member" m
) u ON u."producer_id" = q."producer_id"
WHERE q."project_request_id" IS NOT NULL
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- 2) Wyceny już opublikowane klientowi liczą się jako obejrzane.
UPDATE "project_quote" SET "client_viewed_at" = "published_to_client_at"
WHERE "published_to_client_at" IS NOT NULL AND "client_viewed_at" IS NULL;
