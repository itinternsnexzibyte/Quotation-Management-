-- Database-level integrity rules. They back up the application checks so that even a faulty
-- release or a manual SQL session cannot rewrite history.

-- 1. The audit log is append-only.
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only (% not permitted)', TG_OP USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();

-- 2. Issued quotations are frozen. Only the status may move forward (ISSUED -> SUPERSEDED or
--    CANCELLED) with its cancellation details, and the stored PDF reference may be (re)written.
CREATE OR REPLACE FUNCTION quotations_protect_issued() RETURNS trigger AS $$
DECLARE
  mutable text[] := ARRAY['status', 'cancelledAt', 'cancelledById', 'cancelReason', 'pdfKey', 'pdfSha256', 'pdfGeneratedAt', 'updatedAt', 'updatedById'];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Issued quotations cannot be deleted' USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" = 'DRAFT' THEN
    RETURN NEW;
  END IF;
  IF NEW."status" <> OLD."status" AND NOT (OLD."status" = 'ISSUED' AND NEW."status" IN ('SUPERSEDED', 'CANCELLED')) THEN
    RAISE EXCEPTION 'Quotation status cannot change from % to %', OLD."status", NEW."status" USING ERRCODE = 'P0001';
  END IF;
  IF (to_jsonb(NEW) - mutable) IS DISTINCT FROM (to_jsonb(OLD) - mutable) THEN
    RAISE EXCEPTION 'An issued quotation cannot be changed; create a revision instead' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_quotations_protect_issued
  BEFORE UPDATE OR DELETE ON "quotations"
  FOR EACH ROW EXECUTE FUNCTION quotations_protect_issued();

-- 3. Line snapshots of an issued quotation cannot be inserted, changed or removed.
CREATE OR REPLACE FUNCTION quotation_items_protect_issued() RETURNS trigger AS $$
DECLARE
  parent_status text;
BEGIN
  SELECT "status"::text INTO parent_status FROM "quotations" WHERE "id" = COALESCE(NEW."quotationId", OLD."quotationId");
  -- parent_status is NULL while a draft quotation is being deleted (cascade).
  IF parent_status IS NOT NULL AND parent_status <> 'DRAFT' THEN
    RAISE EXCEPTION 'Lines of an issued quotation are immutable' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_quotation_items_protect_issued
  BEFORE INSERT OR UPDATE OR DELETE ON "quotation_items"
  FOR EACH ROW EXECUTE FUNCTION quotation_items_protect_issued();

-- 4. Published template versions keep their layout forever; only retirement and the one-way
--    client-approval flag may be recorded.
CREATE OR REPLACE FUNCTION template_versions_protect_published() RETURNS trigger AS $$
DECLARE
  mutable text[] := ARRAY['status', 'clientApproved', 'approvedAt', 'approvedById', 'publishedAt', 'publishedById'];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Published template versions cannot be deleted' USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" = 'DRAFT' THEN
    RETURN NEW;
  END IF;
  IF NEW."status" <> OLD."status" AND NOT (OLD."status" = 'PUBLISHED' AND NEW."status" = 'RETIRED') THEN
    RAISE EXCEPTION 'Template version status cannot change from % to %', OLD."status", NEW."status" USING ERRCODE = 'P0001';
  END IF;
  IF OLD."clientApproved" AND NOT NEW."clientApproved" THEN
    RAISE EXCEPTION 'Client approval of a template version cannot be withdrawn; publish a new version' USING ERRCODE = 'P0001';
  END IF;
  IF (to_jsonb(NEW) - mutable) IS DISTINCT FROM (to_jsonb(OLD) - mutable) THEN
    RAISE EXCEPTION 'A published template version cannot be edited; create a new version' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_template_versions_protect_published
  BEFORE UPDATE OR DELETE ON "template_versions"
  FOR EACH ROW EXECUTE FUNCTION template_versions_protect_published();

-- 5. Approved price versions are immutable: a change is a new version. Only the end date and the
--    retirement marker may be set.
CREATE OR REPLACE FUNCTION product_prices_immutable() RETURNS trigger AS $$
DECLARE
  mutable text[] := ARRAY['effectiveTo', 'retiredAt', 'retiredById'];
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Price versions cannot be deleted; retire them instead' USING ERRCODE = 'P0001';
  END IF;
  IF (to_jsonb(NEW) - mutable) IS DISTINCT FROM (to_jsonb(OLD) - mutable) THEN
    RAISE EXCEPTION 'Approved price values cannot be edited; add a new price version' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_product_prices_immutable
  BEFORE UPDATE OR DELETE ON "product_prices"
  FOR EACH ROW EXECUTE FUNCTION product_prices_immutable();

-- 6. Quotation numbers are unique even across case or surrounding spaces typed in later imports.
CREATE UNIQUE INDEX "quotations_quotationNumber_normalised_key" ON "quotations" (upper(btrim("quotationNumber"))) WHERE "quotationNumber" IS NOT NULL;
