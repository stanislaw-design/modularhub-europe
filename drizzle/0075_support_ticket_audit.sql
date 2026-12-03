-- Spec 0087 AC-22: audyt zmian zgłoszeń przez admina (withAdminActor ustawia app.actor_user_id).
-- Zapisujemy tylko pola, które zmienia admin (status, notatka, data rozwiązania), nie cały wiersz:
-- opis, e mail i skrót IP to dane osobowe z własną retencją (AC-24), więc nie mogą się
-- przedostać do audit_log, które ich retencja nie obejmuje. Wstawienie zgłoszenia (przez
-- autora albo gościa) nie jest audytowane, tylko zmiany.
CREATE OR REPLACE FUNCTION support_ticket_audit_capture() RETURNS trigger AS $$
DECLARE
  v_actor_user_id text;
BEGIN
  IF OLD.status IS NOT DISTINCT FROM NEW.status
    AND OLD.admin_note IS NOT DISTINCT FROM NEW.admin_note
    AND OLD.resolved_at IS NOT DISTINCT FROM NEW.resolved_at THEN
    RETURN NEW;
  END IF;

  BEGIN
    v_actor_user_id := NULLIF(current_setting('app.actor_user_id', true), '');
  EXCEPTION WHEN OTHERS THEN
    v_actor_user_id := NULL;
  END;

  INSERT INTO "audit_log" ("id", "actor_user_id", "action", "table_name", "record_id", "old_values", "new_values", "created_at")
  VALUES (
    gen_random_uuid(), v_actor_user_id, 'update', TG_TABLE_NAME, OLD.id::text,
    jsonb_build_object('status', OLD.status, 'admin_note', OLD.admin_note, 'resolved_at', OLD.resolved_at),
    jsonb_build_object('status', NEW.status, 'admin_note', NEW.admin_note, 'resolved_at', NEW.resolved_at),
    now()
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER support_ticket_audit AFTER UPDATE ON "support_ticket"
  FOR EACH ROW EXECUTE FUNCTION support_ticket_audit_capture();
