INSERT INTO plant_data.import_run VALUES ('plants.json + EcoCrop_DB.csv',now(),6);
INSERT INTO plant_data.plant (id,version,scientific_name,legacy_payload) VALUES
('00000000-0000-0000-0000-000000000012',12,'Testa senior','{"nama_ilmiah":"Testa senior","plant_care":{"unknown":null}}'),
('00000000-0000-0000-0000-000000000013',1,'Testa duo','{"nama_ilmiah":"Testa duo"}'),
('00000000-0000-0000-0000-000000000014',1,null,'{"common_name":"Tanpa nama"}');
INSERT INTO plant_data.ecocrop_record(plant_id,source_payload) VALUES
('00000000-0000-0000-0000-000000000012','{"ScientificName":"Testa senior","PHMIN":"5"}'),
('00000000-0000-0000-0000-000000000013','{"PHMIN":"6"}'),
('00000000-0000-0000-0000-000000000013','{"PHMIN":"7"}'),
(null,'{"ScientificName":"Testa orphan"}');
INSERT INTO contributions.plant_contribution(plant_id,contributor_subject,status,base_version,proposed_record)
SELECT '00000000-0000-0000-0000-000000000012'::uuid,'legacy',s,8,'{"json":{"common_name":"old"}}'::jsonb
FROM unnest(ARRAY['APPROVED','REJECTED','PENDING','STALE']) s;
INSERT INTO contributions.plant_contribution(contributor_subject,status,proposed_record)
VALUES ('unknown','PENDING','{}');
