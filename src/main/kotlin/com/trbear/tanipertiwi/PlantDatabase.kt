package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.ObjectMapper
import tools.jackson.databind.node.ObjectNode
import tools.jackson.module.kotlin.jsonMapper
import java.util.UUID

/** Relational adapter for the published plant catalog. */
@Repository
class PlantDatabase(private val jdbc: JdbcTemplate) {
    private val mapper: ObjectMapper = jsonMapper {}

    fun plants(): List<ObjectNode> = jdbc.query(
        "SELECT id, version, legacy_payload::text AS payload FROM plant_data.plant ORDER BY lower(coalesce(scientific_name, '')), id"
    ) { rs, _ ->
        (mapper.readTree(rs.getString("payload")) as ObjectNode).also { it.put("id", rs.getString("id")); it.put("version", rs.getLong("version")) }
    }

    fun searchPlants(term: String?): List<ObjectNode> {
        val query = term?.trim().orEmpty()
        if (query.isBlank()) return plants()
        val pattern = "%$query%"
        return jdbc.query(
            """SELECT p.id, p.version, p.legacy_payload::text AS payload FROM plant_data.plant p
               WHERE p.scientific_name ILIKE ? OR coalesce(p.family, '') ILIKE ?
                  OR coalesce(p.difficulty, '') ILIKE ? OR coalesce(p.thumbnail, '') ILIKE ?
                  OR EXISTS (SELECT 1 FROM plant_data.common_name n WHERE n.plant_id=p.id AND n.name ILIKE ?)
               ORDER BY lower(coalesce(p.scientific_name, '')), p.id""",
            { rs, _ -> (mapper.readTree(rs.getString("payload")) as ObjectNode).also { it.put("id", rs.getString("id")); it.put("version", rs.getLong("version")) } },
            pattern, pattern, pattern, pattern, pattern
        )
    }

    fun allEcoCrop(): List<ObjectNode> = jdbc.query(
        "SELECT source_payload::text AS payload FROM plant_data.ecocrop_record ORDER BY eco_port_code NULLS LAST, id"
    ) { rs, _ -> mapper.readTree(rs.getString("payload")) as ObjectNode }

    fun plant(scientificName: String): ObjectNode? = jdbc.query(
        "SELECT id, version, legacy_payload::text AS payload FROM plant_data.plant WHERE lower(scientific_name) = lower(?) LIMIT 1",
        { rs, _ -> (mapper.readTree(rs.getString("payload")) as ObjectNode).also { it.put("id", rs.getString("id")); it.put("version", rs.getLong("version")) } },
        scientificName
    ).firstOrNull()

    fun plantById(id: String): ObjectNode? = jdbc.query(
        "SELECT id, version, legacy_payload::text AS payload FROM plant_data.plant WHERE id = ?::uuid",
        { rs, _ -> (mapper.readTree(rs.getString("payload")) as ObjectNode).also { it.put("id", rs.getString("id")); it.put("version", rs.getLong("version")) } },
        id
    ).firstOrNull()

    fun plantForUpdate(id: String): ObjectNode? = jdbc.query(
        "SELECT id, version, legacy_payload::text AS payload FROM plant_data.plant WHERE id = ?::uuid FOR UPDATE",
        { rs, _ -> (mapper.readTree(rs.getString("payload")) as ObjectNode).also { it.put("id", rs.getString("id")); it.put("version", rs.getLong("version")) } },
        id
    ).firstOrNull()

    fun plantVersion(id: String): Long? = jdbc.query(
        "SELECT version FROM plant_data.plant WHERE id = ?::uuid", { rs, _ -> rs.getLong(1) }, id
    ).firstOrNull()

    fun plantByCommonName(commonName: String): ObjectNode? = jdbc.query(
        """SELECT p.id, p.version, p.legacy_payload::text AS payload
           FROM plant_data.plant p JOIN plant_data.common_name n ON n.plant_id = p.id
           WHERE n.name = ? ORDER BY n.is_primary DESC LIMIT 1""",
        { rs, _ -> (mapper.readTree(rs.getString("payload")) as ObjectNode).also { it.put("id", rs.getString("id")); it.put("version", rs.getLong("version")) } },
        commonName
    ).firstOrNull()

    fun ecoFor(plant: ObjectNode): ObjectNode? {
        val id = plant.path("id").asString()
        return jdbc.query(
            "SELECT source_payload::text AS payload FROM plant_data.ecocrop_record WHERE plant_id = ?::uuid ORDER BY id LIMIT 1",
            { rs, _ -> mapper.readTree(rs.getString("payload")) as ObjectNode }, id
        ).firstOrNull()
    }

    fun emptyEcoCrop(): ObjectNode = mapper.createObjectNode().also { row -> ECO_HEADERS.forEach { row.put(it, "") } }

    @Transactional
    fun save(plant: ObjectNode, eco: ObjectNode, originalPlant: ObjectNode? = null): ObjectNode {
        val scientificName = plant.path("nama_ilmiah").asString("").trim()
        require(scientificName.isNotBlank()) { "Scientific name is required" }
        val id = originalPlant?.path("id")?.asString()?.takeIf(String::isNotBlank)?.let(UUID::fromString) ?: UUID.randomUUID()
        val oldVersion = originalPlant?.let { plantVersion(id.toString()) }
        if (originalPlant != null && oldVersion == null) throw NoSuchElementException("Plant not found")
        val nextVersion = (oldVersion ?: 0L) + 1L
        plant.put("nama_ilmiah", scientificName)
        plant.put("id", id.toString())
        plant.put("version", nextVersion)
        plant.put("needs_scientific_name", false)
        eco.put("ScientificName", scientificName)
        val encoded = mapper.writeValueAsString(plant)
        jdbc.update(
            """INSERT INTO plant_data.plant
               (id, scientific_name, scientific_name_missing, family, genus, kingdom, taxon, category, difficulty, description, ph, temperature,
                min_harvest, max_harvest, fullsize, thumbnail, prune_guide, version, legacy_payload)
               VALUES (?::uuid, ?, false, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?::jsonb)
               ON CONFLICT (id) DO UPDATE SET scientific_name=excluded.scientific_name, family=excluded.family,
               scientific_name_missing=false,
               genus=excluded.genus, kingdom=excluded.kingdom, taxon=excluded.taxon, category=excluded.category,
               difficulty=excluded.difficulty, description=excluded.description, ph=excluded.ph,
               temperature=excluded.temperature, min_harvest=excluded.min_harvest, max_harvest=excluded.max_harvest,
               fullsize=excluded.fullsize, thumbnail=excluded.thumbnail, prune_guide=excluded.prune_guide,
               version=plant_data.plant.version + 1, legacy_payload=excluded.legacy_payload, updated_at=now()""",
            id.toString(), scientificName, text(plant, "family"), text(plant, "genus"), text(plant, "kingdom"),
            text(plant, "taxon"), text(plant, "kategori"), text(plant, "difficulty"), text(plant, "description"),
            text(plant, "ph"), text(plant, "temp"), integer(plant, "min_panen"), integer(plant, "max_panen"),
            text(plant, "fullsize"), text(plant, "thumbnail"), text(plant, "prune_guide"), encoded
        )
        replaceCommonNames(id, plant)
        replaceCare(id, plant.path("plant_care") as? ObjectNode)
        replaceProductSystem(id, plant.path("product_system") as? ObjectNode)
        replaceAttributes(id, plant)
        saveEco(id, scientificName, eco)
        return plant
    }

    @Transactional
    fun delete(scientificName: String) {
        val plant = plant(scientificName) ?: throw NoSuchElementException("Plant not found")
        jdbc.update("DELETE FROM plant_data.plant WHERE id = ?::uuid", plant.path("id").asString())
    }

    @Transactional
    fun importPlant(plant: ObjectNode) {
        val id = UUID.randomUUID()
        plant.put("id", id.toString())
        plant.put("version", 1)
        val scientific = text(plant, "nama_ilmiah")
        val missingScientificName = scientific.isNullOrBlank()
        plant.put("needs_scientific_name", missingScientificName)
        plant.put("version", 1)
        jdbc.update(
            """INSERT INTO plant_data.plant(id, scientific_name, scientific_name_missing, family, genus, kingdom, taxon, category, difficulty,
            description, ph, temperature, min_harvest, max_harvest, fullsize, thumbnail, prune_guide, legacy_payload)
            VALUES (?::uuid, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb)""",
            id.toString(), scientific, missingScientificName, text(plant, "family"), text(plant, "genus"), text(plant, "kingdom"), text(plant, "taxon"),
            text(plant, "kategori"), text(plant, "difficulty"), text(plant, "description"), text(plant, "ph"), text(plant, "temp"),
            integer(plant, "min_panen"), integer(plant, "max_panen"), text(plant, "fullsize"), text(plant, "thumbnail"),
            text(plant, "prune_guide"), mapper.writeValueAsString(plant)
        )
        replaceCommonNames(id, plant)
        replaceCare(id, plant.path("plant_care") as? ObjectNode)
        replaceProductSystem(id, plant.path("product_system") as? ObjectNode)
        replaceAttributes(id, plant)
    }

    @Transactional
    fun importEco(row: ObjectNode) {
        val ecoCode = text(row, "EcoPortCode")
        val scientific = text(row, "ScientificName")
        val plantId = scientific?.let { jdbc.query("SELECT id FROM plant_data.plant WHERE lower(scientific_name)=lower(?)", { rs, _ -> rs.getString(1) }, it).firstOrNull() }
        val id = UUID.randomUUID()
        jdbc.update(
            "INSERT INTO plant_data.ecocrop_record(id, eco_port_code, scientific_name, plant_id, source_payload) VALUES (?::uuid, ?, ?, ?::uuid, ?::jsonb)",
            id.toString(), ecoCode?.takeIf(String::isNotBlank), scientific, plantId, mapper.writeValueAsString(row)
        )
        val sql = "INSERT INTO plant_data.ecocrop_attribute(record_id, attribute_key, value) VALUES (?::uuid, ?, ?)"
        jdbc.batchUpdate(sql, row.properties().map { arrayOf<Any?>(id.toString(), it.key, it.value.asString()) })
    }

    fun markImported(source: String, count: Int) {
        jdbc.update("INSERT INTO plant_data.import_run(source_name, imported_count) VALUES (?, ?) ON CONFLICT (source_name) DO NOTHING", source, count)
    }

    fun wasImported(source: String) = jdbc.queryForObject(
        "SELECT count(*) FROM plant_data.import_run WHERE source_name = ?", Int::class.java, source
    )!! > 0

    private fun replaceCommonNames(id: UUID, plant: ObjectNode) {
        jdbc.update("DELETE FROM plant_data.common_name WHERE plant_id = ?", id)
        val primary = text(plant, "common_name")
        if (primary != null) jdbc.update("INSERT INTO plant_data.common_name(plant_id, locale, name, is_primary) VALUES (?, 'id', ?, true)", id, primary)
        text(plant, "common_names")?.split(',')?.map(String::trim)?.filter(String::isNotBlank)?.distinct()?.forEach { name ->
            if (name != primary) jdbc.update("INSERT INTO plant_data.common_name(plant_id, locale, name) VALUES (?, 'id', ?)", id, name)
        }
    }

    private fun replaceCare(id: UUID, care: ObjectNode?) {
        jdbc.update("DELETE FROM plant_data.plant_care WHERE plant_id = ?", id)
        if (care == null) return
        jdbc.update(
            "INSERT INTO plant_data.plant_care(plant_id, watering, pruning, fertilization, sunlight, pest_disease_management) VALUES (?, ?, ?, ?, ?, ?)",
            id, text(care, "watering"), text(care, "pruning"), text(care, "fertilization"), text(care, "sunlight"), text(care, "pest_disease_management")
        )
    }

    private fun replaceProductSystem(id: UUID, systems: ObjectNode?) {
        jdbc.update("DELETE FROM plant_data.product_system WHERE plant_id = ?", id)
        systems?.properties()?.forEach { jdbc.update("INSERT INTO plant_data.product_system(plant_id, system_key, description) VALUES (?, ?, ?)", id, it.key, it.value.asString()) }
    }

    private fun replaceAttributes(id: UUID, plant: ObjectNode) {
        val known = setOf("id", "version", "needs_scientific_name", "nama_ilmiah", "common_name", "common_names", "family", "genus", "kingdom", "taxon", "kategori", "difficulty", "description", "ph", "temp", "min_panen", "max_panen", "fullsize", "thumbnail", "prune_guide", "plant_care", "product_system")
        jdbc.update("DELETE FROM plant_data.plant_attribute WHERE plant_id = ?", id)
        plant.properties().filter { it.key !in known }.forEach {
            jdbc.update("INSERT INTO plant_data.plant_attribute(plant_id, attribute_key, value) VALUES (?, ?, ?::jsonb)", id, it.key, mapper.writeValueAsString(it.value))
        }
    }

    private fun saveEco(id: UUID, scientific: String, eco: ObjectNode) {
        val existing = jdbc.query("SELECT id FROM plant_data.ecocrop_record WHERE plant_id = ?::uuid LIMIT 1", { rs, _ -> rs.getString(1) }, id.toString()).firstOrNull()
        val recordId = existing ?: UUID.randomUUID().toString()
        val ecoPortCode = text(eco, "EcoPortCode")?.takeIf(String::isNotBlank)
        if (existing == null) jdbc.update(
            "INSERT INTO plant_data.ecocrop_record(id, eco_port_code, scientific_name, plant_id, source_payload) VALUES (?::uuid, ?, ?, ?::uuid, ?::jsonb)",
            recordId, ecoPortCode, scientific, id.toString(), mapper.writeValueAsString(eco)
        ) else jdbc.update(
            "UPDATE plant_data.ecocrop_record SET eco_port_code=?, scientific_name=?, source_payload=?::jsonb, updated_at=now() WHERE id=?::uuid",
            ecoPortCode, scientific, mapper.writeValueAsString(eco), recordId
        )
        jdbc.update("DELETE FROM plant_data.ecocrop_attribute WHERE record_id=?::uuid", recordId)
        jdbc.batchUpdate("INSERT INTO plant_data.ecocrop_attribute(record_id, attribute_key, value) VALUES (?::uuid, ?, ?)", eco.properties().map { arrayOf<Any?>(recordId, it.key, it.value.asString()) })
    }

    private fun text(node: ObjectNode, name: String): String? = node.get(name)?.takeUnless { it.isNull }?.asString()
    private fun integer(node: ObjectNode, name: String): Int? = node.get(name)?.takeUnless { it.isNull }?.asInt()

    companion object {
        val ECO_HEADERS = listOf("EcoPortCode", "ScientificName", "AUTH", "FAMNAME", "SYNO", "COMNAME", "LIFO", "HABI", "LISPA", "PHYS", "CAT", "PLAT", "TOPMN", "TOPMX", "TMIN", "TMAX", "ROPMN", "ROPMX", "RMIN", "RMAX", "PHOPMN", "PHOPMX", "PHMIN", "PHMAX", "LATOPMN", "LATOPMX", "LATMN", "LATMX", "ALTMX", "LIOPMN", "LIOPMX", "LIMN", "LIMX", "DEP", "DEPR", "TEXT", "TEXTR", "FER", "FERR", "TOX", "TOXR", "SAL", "SALR", "DRA", "DRAR", "KTMPR", "KTMP", "PHOTO", "CLIZ", "ABITOL", "ABISUS", "INTRI", "PROSY", "GMIN", "GMAX")
    }
}
