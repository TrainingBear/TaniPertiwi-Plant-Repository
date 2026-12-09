CREATE SCHEMA IF NOT EXISTS plant_data;
CREATE SCHEMA IF NOT EXISTS contributions;

CREATE TABLE plant_data.plant (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scientific_name TEXT,
    scientific_name_missing BOOLEAN NOT NULL DEFAULT false,
    family TEXT,
    genus TEXT,
    kingdom TEXT,
    taxon TEXT,
    category TEXT,
    difficulty TEXT,
    description TEXT,
    ph TEXT,
    temperature TEXT,
    min_harvest INTEGER,
    max_harvest INTEGER,
    fullsize TEXT,
    thumbnail TEXT,
    prune_guide TEXT,
    version BIGINT NOT NULL DEFAULT 1,
    legacy_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX plant_scientific_name_unique ON plant_data.plant (lower(scientific_name)) WHERE scientific_name IS NOT NULL;
CREATE INDEX plant_scientific_name_search ON plant_data.plant USING gin (to_tsvector('simple', coalesce(scientific_name, '') || ' ' || coalesce(family, '') || ' ' || coalesce(genus, '') || ' ' || coalesce(description, '')));

CREATE TABLE plant_data.common_name (
    plant_id UUID NOT NULL REFERENCES plant_data.plant(id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    name TEXT NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (plant_id, locale, name)
);
CREATE INDEX common_name_search ON plant_data.common_name USING gin (to_tsvector('simple', name));

CREATE TABLE plant_data.plant_care (
    plant_id UUID PRIMARY KEY REFERENCES plant_data.plant(id) ON DELETE CASCADE,
    watering TEXT,
    pruning TEXT,
    fertilization TEXT,
    sunlight TEXT,
    pest_disease_management TEXT
);

CREATE TABLE plant_data.product_system (
    plant_id UUID NOT NULL REFERENCES plant_data.plant(id) ON DELETE CASCADE,
    system_key TEXT NOT NULL,
    description TEXT NOT NULL,
    PRIMARY KEY (plant_id, system_key)
);

CREATE TABLE plant_data.plant_attribute (
    plant_id UUID NOT NULL REFERENCES plant_data.plant(id) ON DELETE CASCADE,
    attribute_key TEXT NOT NULL,
    value JSONB NOT NULL,
    PRIMARY KEY (plant_id, attribute_key)
);

CREATE TABLE plant_data.ecocrop_record (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    eco_port_code TEXT UNIQUE,
    scientific_name TEXT,
    plant_id UUID REFERENCES plant_data.plant(id) ON DELETE SET NULL,
    source_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ecocrop_plant_id_idx ON plant_data.ecocrop_record(plant_id);
CREATE INDEX ecocrop_scientific_name_idx ON plant_data.ecocrop_record(lower(scientific_name));
CREATE TABLE plant_data.ecocrop_attribute (
    record_id UUID NOT NULL REFERENCES plant_data.ecocrop_record(id) ON DELETE CASCADE,
    attribute_key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (record_id, attribute_key)
);

CREATE TABLE plant_data.import_run (
    source_name TEXT PRIMARY KEY,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    imported_count INTEGER NOT NULL
);

CREATE TABLE contributions.plant_contribution (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plant_id UUID REFERENCES plant_data.plant(id) ON DELETE SET NULL,
    contributor_subject TEXT NOT NULL,
    contributor_email TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'STALE')),
    base_version BIGINT,
    proposed_record JSONB NOT NULL,
    reviewer_subject TEXT,
    review_note TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ
);
CREATE INDEX contribution_queue_idx ON contributions.plant_contribution(status, submitted_at);
CREATE INDEX contribution_plant_idx ON contributions.plant_contribution(plant_id);
