WITH added AS (
    INSERT INTO plant_data.plant_revision(plant_id,version,type,snapshot,changes,author_id,eco_id,candidates)
    SELECT p.id,p.version,'BASELINE',p.snapshot,'[]',u.id,p.eco_id,p.candidates
    FROM plant_data.projection p CROSS JOIN contributions.user_profile u
    WHERE u.provider='system' AND u.subject='import'
      AND NOT EXISTS(SELECT FROM plant_data.plant_revision r WHERE r.plant_id=p.id)
    RETURNING *
)
INSERT INTO plant_data.field_provenance(revision_id,path,origin,verification,source_revision_id)
SELECT r.id,path,CASE WHEN path LIKE '/ecocrop/%' THEN 'FAO_ECOCROP' ELSE 'UNKNOWN' END,'UNVERIFIED',r.id
FROM added r CROSS JOIN LATERAL (
    SELECT '/json/'||replace(replace(key,'~','~0'),'/','~1') AS path,value FROM jsonb_each(r.snapshot->'json')
    WHERE key NOT IN ('id','version','needs_scientific_name','plant_care','product_system')
    UNION ALL
    SELECT '/json/'||section||'/'||replace(replace(key,'~','~0'),'/','~1'),value FROM unnest(ARRAY['plant_care','product_system']) section
    CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(r.snapshot->'json'->section)='object'
        THEN r.snapshot->'json'->section ELSE '{}'::jsonb END)
    UNION ALL
    SELECT '/ecocrop/'||replace(replace(key,'~','~0'),'/','~1'),value FROM jsonb_each(r.snapshot->'ecocrop')
    WHERE key NOT IN ('ScientificName','EcoPortCode')
) fields WHERE value NOT IN ('null'::jsonb,'""'::jsonb);

INSERT INTO contributions.contribution_version(contribution_id,attempt,plant_id,base_revision_id,base_version,
    snapshot,changes,message,submitted_at,legacy)
SELECT c.id,1,c.plant_id,r.id,c.base_version,c.proposed_record,'[]','Usulan lama',c.submitted_at,true
FROM contributions.plant_contribution c LEFT JOIN plant_data.plant_revision r
ON r.plant_id=c.plant_id AND r.version=c.base_version
WHERE c.current_attempt IS NULL;

INSERT INTO contributions.activity(contribution_id,attempt,actor,event,reason,private)
SELECT c.id,1,u.id,'MIGRATED_'||c.status,c.review_note,true
FROM contributions.plant_contribution c CROSS JOIN contributions.user_profile u
WHERE c.current_attempt IS NULL AND u.provider='system' AND u.subject='import';

INSERT INTO contributions.review(contribution_id,attempt,actor,decision,reason,validation,fields,created_at)
SELECT c.id,1,u.id,c.status,c.review_note,'[]','[]',coalesce(c.reviewed_at,now())
FROM contributions.plant_contribution c CROSS JOIN contributions.user_profile u
WHERE c.current_attempt IS NULL AND c.status IN ('APPROVED','REJECTED') AND u.provider='system' AND u.subject='import';

UPDATE contributions.plant_contribution c SET
    status=CASE WHEN status IN ('APPROVED','REJECTED') THEN status ELSE 'CHANGES_REQUESTED' END,
    current_attempt=1,kind=CASE WHEN c.plant_id IS NOT NULL THEN 'UPDATE' END,
    author_id=u.id,
    quarantine=CASE WHEN c.plant_id IS NULL THEN 'TARGET_UNKNOWN' WHEN u.id IS NULL THEN 'OWNER_UNKNOWN' END
FROM contributions.contribution_version v
LEFT JOIN contributions.user_profile u ON u.provider='google' AND u.subject=(
    SELECT contributor_subject FROM contributions.plant_contribution WHERE id=v.contribution_id)
WHERE v.contribution_id=c.id AND v.attempt=1 AND c.current_attempt IS NULL;

INSERT INTO contributions.activity(contribution_id,attempt,actor,event,reason)
SELECT c.id,1,u.id,'CHANGES_REQUESTED',CASE WHEN v.base_revision_id IS NULL
    THEN 'Versi dasar tidak tersedia. Ajukan kembali dari versi terbaru.'
    ELSE 'Konfirmasikan perubahan dan lengkapi bukti dari versi terbaru.' END
FROM contributions.plant_contribution c JOIN contributions.contribution_version v ON v.contribution_id=c.id
CROSS JOIN contributions.user_profile u
WHERE v.legacy AND v.attempt=1 AND c.status='CHANGES_REQUESTED' AND u.provider='system' AND u.subject='import'
AND NOT EXISTS(SELECT FROM contributions.activity a WHERE a.contribution_id=c.id AND a.event='CHANGES_REQUESTED');

DO $$
BEGIN
    IF EXISTS(SELECT FROM plant_data.projection p LEFT JOIN plant_data.plant_revision r
        ON r.plant_id=p.id AND r.version=p.version
        WHERE r.id IS NULL OR r.snapshot<>p.snapshot OR r.eco_id IS DISTINCT FROM p.eco_id
        OR r.candidates IS DISTINCT FROM p.candidates OR EXISTS(
            SELECT FROM plant_data.plant_revision newer WHERE newer.plant_id=p.id AND newer.version>p.version))
    OR EXISTS(SELECT FROM contributions.plant_contribution c LEFT JOIN contributions.contribution_version v
        ON (c.id,c.current_attempt)=(v.contribution_id,v.attempt) WHERE v.contribution_id IS NULL)
    THEN RAISE EXCEPTION 'Reconciliation failed'; END IF;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ALTER TABLE contributions.plant_contribution VALIDATE CONSTRAINT has_attempt;
