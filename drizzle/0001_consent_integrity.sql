-- Неизменяемые снимки согласий. Смена is_active не переписывает текст истории.
CREATE FUNCTION protect_consent_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Consent document snapshots are immutable';
  END IF;
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id OR NEW.document_type IS DISTINCT FROM OLD.document_type OR
    NEW.version IS DISTINCT FROM OLD.version OR NEW.document_content IS DISTINCT FROM OLD.document_content OR
    NEW.content_hash IS DISTINCT FROM OLD.content_hash OR NEW.is_test IS DISTINCT FROM OLD.is_test OR
    NEW.effective_from IS DISTINCT FROM OLD.effective_from OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN RAISE EXCEPTION 'Publish a new consent version'; END IF;
  IF NEW.content_hash <> encode(sha256(convert_to(NEW.document_content, 'UTF8')), 'hex') THEN
    RAISE EXCEPTION 'Invalid consent content hash';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER consent_snapshot_integrity BEFORE INSERT OR UPDATE OR DELETE ON consent_versions
FOR EACH ROW EXECUTE FUNCTION protect_consent_snapshot();
