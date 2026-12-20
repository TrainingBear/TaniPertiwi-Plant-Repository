CREATE TABLE contributions.user_profile (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider text NOT NULL, subject text NOT NULL,
    moderated_alias text, attribution boolean NOT NULL DEFAULT false,
    UNIQUE (provider, subject)
);
INSERT INTO contributions.user_profile(provider,subject) VALUES ('system','import');

ALTER TABLE contributions.plant_contribution
    DROP CONSTRAINT plant_contribution_status_check,
    ADD COLUMN author_id uuid REFERENCES contributions.user_profile,
    ADD COLUMN assigned_to uuid REFERENCES contributions.user_profile,
    ADD COLUMN kind text CONSTRAINT valid_kind CHECK(kind IN ('CREATE','UPDATE','REVERT')),
    ADD COLUMN title text NOT NULL DEFAULT 'Usulan lama',
    ADD COLUMN description text NOT NULL DEFAULT '',
    ADD COLUMN current_attempt integer,
    ADD COLUMN sequence bigint NOT NULL DEFAULT 1,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN revert_target uuid,
    ADD COLUMN quarantine text,
    ADD CONSTRAINT workflow_status CHECK(status IN ('PENDING','IN_REVIEW','CHANGES_REQUESTED','WITHDRAWN','REJECTED','APPROVED')
        OR (status='STALE' AND current_attempt IS NULL)),
    ADD CONSTRAINT workflow_identity CHECK(current_attempt IS NULL OR quarantine IS NOT NULL OR
        (author_id IS NOT NULL AND kind IS NOT NULL AND (kind='CREATE' OR plant_id IS NOT NULL)
        AND (kind='REVERT')=(revert_target IS NOT NULL))),
    ADD CONSTRAINT independent_review CHECK(assigned_to <> author_id),
    ADD UNIQUE(id,plant_id);

CREATE TABLE contributions.contribution_version (
    contribution_id uuid REFERENCES contributions.plant_contribution,
    attempt integer CONSTRAINT positive_attempt CHECK(attempt > 0),
    plant_id uuid REFERENCES plant_data.plant, base_revision_id uuid, base_version bigint,
    snapshot jsonb NOT NULL, changes jsonb NOT NULL, message text NOT NULL,
    submitted_at timestamptz NOT NULL DEFAULT now(), legacy boolean NOT NULL DEFAULT false,
    PRIMARY KEY (contribution_id,attempt),
    CONSTRAINT resolved_base CHECK(legacy OR ((plant_id IS NULL)=(base_revision_id IS NULL) AND (plant_id IS NULL)=(base_version IS NULL))),
    FOREIGN KEY(contribution_id,plant_id) REFERENCES contributions.plant_contribution(id,plant_id)
);
ALTER TABLE contributions.plant_contribution ADD CONSTRAINT attempt_exists
    FOREIGN KEY(id,current_attempt) REFERENCES contributions.contribution_version DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE contributions.reference (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contribution_id uuid NOT NULL, attempt integer NOT NULL,
    kind text NOT NULL, title text NOT NULL, publisher text, year integer, url text, locator text NOT NULL,
    context text NOT NULL, private_notes text, field_paths jsonb NOT NULL, citation jsonb NOT NULL,
    FOREIGN KEY(contribution_id,attempt) REFERENCES contributions.contribution_version
);

CREATE TABLE plant_data.plant_revision (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), plant_id uuid NOT NULL REFERENCES plant_data.plant,
    version bigint NOT NULL, parent_id uuid, type text NOT NULL,
    parent_version bigint GENERATED ALWAYS AS (version - 1) STORED,
    contribution_id uuid UNIQUE, attempt integer,
    author_id uuid NOT NULL REFERENCES contributions.user_profile,
    reviewer_id uuid REFERENCES contributions.user_profile,
    published_at timestamptz NOT NULL DEFAULT now(), schema_version integer NOT NULL DEFAULT 1,
    snapshot jsonb NOT NULL, changes jsonb NOT NULL, eco_id uuid REFERENCES plant_data.ecocrop_record,
    candidates jsonb,
    UNIQUE(plant_id,version), UNIQUE(id,plant_id), UNIQUE(id,plant_id,version),
    CONSTRAINT previous_revision FOREIGN KEY(parent_id,plant_id,parent_version)
        REFERENCES plant_data.plant_revision(id,plant_id,version),
    FOREIGN KEY(contribution_id,plant_id) REFERENCES contributions.plant_contribution(id,plant_id) DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY(contribution_id,attempt) REFERENCES contributions.contribution_version,
    CONSTRAINT published_kind CHECK(
        (type IN ('BASELINE','IMPORT') AND parent_id IS NULL AND contribution_id IS NULL AND attempt IS NULL AND reviewer_id IS NULL)
        OR (type IN ('CREATE','UPDATE','REVERT') AND contribution_id IS NOT NULL AND attempt IS NOT NULL
            AND reviewer_id IS NOT NULL AND author_id <> reviewer_id AND (type='CREATE')=(parent_id IS NULL)))
);
CREATE UNIQUE INDEX one_history_root ON plant_data.plant_revision(plant_id) WHERE parent_id IS NULL;
ALTER TABLE contributions.contribution_version ADD FOREIGN KEY(base_revision_id,plant_id,base_version)
    REFERENCES plant_data.plant_revision(id,plant_id,version);
ALTER TABLE contributions.plant_contribution ADD FOREIGN KEY(revert_target,plant_id)
    REFERENCES plant_data.plant_revision(id,plant_id);

CREATE TABLE plant_data.field_provenance (
    revision_id uuid REFERENCES plant_data.plant_revision, path text,
    origin text NOT NULL CONSTRAINT known_origin CHECK(origin IN
        ('FAO_ECOCROP','RESEARCH','GOVERNMENT','EXTENSION','FIELD_OBSERVATION','AI_GENERATED','COMMUNITY','UNKNOWN')),
    verification text NOT NULL CONSTRAINT known_verification CHECK(verification IN
        ('UNVERIFIED','REVIEWED','VERIFIED','DISPUTED','NEEDS_REVIEW')),
    source_revision_id uuid NOT NULL REFERENCES plant_data.plant_revision,
    verifier uuid REFERENCES contributions.user_profile, verified_at timestamptz, reason text,
    evidence_ids jsonb NOT NULL DEFAULT '[]',
    PRIMARY KEY(revision_id,path)
);

CREATE TABLE contributions.review (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contribution_id uuid NOT NULL, attempt integer NOT NULL,
    actor uuid NOT NULL REFERENCES contributions.user_profile, created_at timestamptz NOT NULL DEFAULT now(),
    decision text NOT NULL, reason text, observed_head uuid REFERENCES plant_data.plant_revision,
    validation jsonb NOT NULL, fields jsonb NOT NULL,
    FOREIGN KEY(contribution_id,attempt) REFERENCES contributions.contribution_version
);
CREATE TABLE contributions.comment (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contribution_id uuid NOT NULL, attempt integer NOT NULL,
    actor uuid NOT NULL REFERENCES contributions.user_profile, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    message text NOT NULL, path text, private boolean NOT NULL DEFAULT false,
    FOREIGN KEY(contribution_id,attempt) REFERENCES contributions.contribution_version
);
CREATE TABLE contributions.activity (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, contribution_id uuid NOT NULL, attempt integer NOT NULL,
    actor uuid NOT NULL REFERENCES contributions.user_profile, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    event text NOT NULL, reason text, private boolean NOT NULL DEFAULT false,
    FOREIGN KEY(contribution_id,attempt) REFERENCES contributions.contribution_version
);
CREATE TABLE contributions.command_receipt (
    actor uuid REFERENCES contributions.user_profile, operation text, request_key text,
    digest text NOT NULL, result jsonb,
    PRIMARY KEY(actor,operation,request_key)
);
CREATE TABLE contributions.preview (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES contributions.user_profile,
    contribution_id uuid NOT NULL, attempt integer NOT NULL, sequence bigint NOT NULL,
    head uuid REFERENCES plant_data.plant_revision, candidate jsonb NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
    FOREIGN KEY(contribution_id,attempt) REFERENCES contributions.contribution_version
);
CREATE INDEX queue_order ON contributions.plant_contribution(status,submitted_at,id);
CREATE INDEX author_activity ON contributions.plant_contribution(author_id,updated_at,id);
CREATE INDEX timeline ON plant_data.plant_revision(plant_id,version DESC);
CREATE INDEX attempt_comments ON contributions.comment(contribution_id,attempt,created_at);
CREATE INDEX attempt_activity ON contributions.activity(contribution_id,id);
CREATE INDEX attempt_references ON contributions.reference(contribution_id,attempt);
CREATE INDEX preview_expiry ON contributions.preview(expires_at);

CREATE FUNCTION contributions.immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable history'; END $$;
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['contributions.contribution_version','contributions.reference','contributions.review',
        'contributions.comment','contributions.activity','plant_data.plant_revision','plant_data.field_provenance']
    LOOP
        EXECUTE format('CREATE TRIGGER immutable BEFORE DELETE OR UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION contributions.immutable()',t);
    END LOOP;
END $$;
CREATE TRIGGER preserve_original BEFORE UPDATE OF proposed_record,base_version,contributor_subject,contributor_email,submitted_at
    ON contributions.plant_contribution FOR EACH ROW EXECUTE FUNCTION contributions.immutable();

-- The canonical projection distinguishes an absent source from an empty one.
CREATE VIEW plant_data.projection AS
SELECT p.id, p.version,
    jsonb_build_object('json',p.legacy_payload || jsonb_build_object('id',p.id,'version',p.version)) ||
    CASE WHEN e.rows IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('ecocrop',e.rows->0->'payload') END snapshot,
    (e.rows->0->>'id')::uuid eco_id,
    CASE WHEN jsonb_array_length(e.rows)>1 THEN e.rows END candidates
FROM plant_data.plant p
LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object('id',id,'payload',source_payload) ORDER BY id) AS rows
    FROM plant_data.ecocrop_record WHERE plant_id=p.id
) e ON true;
-- V1 rows are filled by the post-import runner. New writes must supply the attempt immediately.
ALTER TABLE contributions.plant_contribution ADD CONSTRAINT has_attempt CHECK(current_attempt IS NOT NULL) NOT VALID;

CREATE TABLE contributions.image (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES contributions.user_profile,
    content bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER immutable BEFORE DELETE OR UPDATE ON contributions.image
    FOR EACH ROW EXECUTE FUNCTION contributions.immutable();
CREATE TRIGGER terminal_decision BEFORE UPDATE OR DELETE ON contributions.plant_contribution
    FOR EACH ROW WHEN (OLD.current_attempt IS NOT NULL AND OLD.status IN ('APPROVED','REJECTED','WITHDRAWN'))
    EXECUTE FUNCTION contributions.immutable();
