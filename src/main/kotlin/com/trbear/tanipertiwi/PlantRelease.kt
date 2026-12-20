package com.trbear.tanipertiwi

import org.apache.commons.csv.CSVFormat
import org.apache.commons.csv.CSVPrinter
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.node.ObjectNode
import java.io.StringWriter
import java.time.Instant
import java.util.UUID

data class CompatibilityFixture(val problems: List<String>,val files: Map<String,String>)

/** Private validation only. A rejected cut contains no artifacts. */
@Service
class PlantRelease(private val jdbc: JdbcTemplate) {
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    fun capture(datasetVersion: String,publishedAt: Instant,allowedLegacy: Set<UUID>): CompatibilityFixture {
        val problems = mutableListOf<String>()
        if (datasetVersion.isBlank()) problems.add("DATASET_VERSION")
        val names = mutableSetOf<String>()
        val plants = mutableListOf<ObjectNode>()
        val records = mutableListOf<ObjectNode>()
        val mapping = sortedMapOf<String,Any>()
        val evaluator = "RMIN RMAX TMIN TMAX GMIN GMAX PHMIN PHMAX LATMN LATMX ALTMX TEXTR TEXT DRAR CLIZ".split(' ')
        jdbc.queryForList("select id from plant_data.ecocrop_record where plant_id is null order by id",UUID::class.java)
            .forEach { problems.add("ORPHAN $it") }
        jdbc.query("""select p.*,r.id revision,s.scientific_name,
            (r.schema_version=1 and not exists(select from plant_data.plant_revision newer
                where newer.plant_id=p.id and newer.version>p.version)) current_head,
            (p.snapshot=r.snapshot and p.eco_id=r.eco_id) consistent,
            exists(select from plant_data.field_provenance f
                join plant_data.plant_revision origin on origin.id=f.source_revision_id
                where f.revision_id=r.id and (f.verification in ('DISPUTED','NEEDS_REVIEW')
                    or (f.verification='UNVERIFIED' and origin.contribution_id is not null))) blocked,
            exists(select from plant_data.field_provenance f where revision_id=r.id
                and verification='UNVERIFIED') unverified
            from plant_data.projection p join plant_data.plant s on p.id=s.id
            left join plant_data.plant_revision r on (r.plant_id,r.version)=(p.id,p.version)
            order by p.id""",org.springframework.jdbc.core.RowCallbackHandler { row ->
            val pid = row.getObject("id",UUID::class.java)
            val snapshot = PlantFields.publicSnapshot(obj(row.getString("snapshot")))
            val plant = snapshot.path("json") as ObjectNode
            val eco = snapshot.path("ecocrop") as? ObjectNode
            val name = plant.text("nama_ilmiah")
            if (!row.getBoolean("current_head")) problems.add("HEAD $pid")
            if (name.isBlank() || name!=safeCell(name) || name!=row.getString("scientific_name") || !names.add(name.lowercase()))
                problems.add("NAME $pid")
            if (!row.getBoolean("consistent") || eco==null || row.getString("candidates")!=null ||
                !name.equals(eco.text("ScientificName"),ignoreCase=true)) problems.add("JOIN $pid")
            val legacy = row.getBoolean("unverified")
            if ((legacy && pid !in allowedLegacy) || row.getBoolean("blocked")) problems.add("VERIFICATION $pid")
            val invalid = PlantValidation.check(snapshot,PlantFields.paths).filter { it.level=="ERROR" }
            invalid.forEach { problems.add("INVALID $pid ${it.path}") }
            if (eco!=null) {
                for (key in evaluator) {
                    val v = eco.text(key)
                    if (v.isBlank() || key in listOf("GMIN","GMAX") && v.toIntOrNull()==null ||
                        "/ecocrop/$key" in PlantValidation.numbers && v.toFloatOrNull()?.isFinite()!=true)
                        problems.add("EVALUATOR $pid $key")
                }
                records.add(eco)
            }
            // The Android serializer uses a strict Plant model. Keep web metadata in the manifest.
            plant.remove(listOf("id","version","needs_scientific_name"))
            plants.add(plant)
            mapping[pid.toString()] = mapOf("scientificName" to name,"version" to row.getLong("version"),
                "revision" to row.getString("revision"),"legacyUnverified" to legacy)
        })
        if (plants.isEmpty()) problems.add("EMPTY")
        if (problems.isNotEmpty()) return CompatibilityFixture(problems,emptyMap())
        val csv = StringWriter()
        CSVPrinter(csv,CSVFormat.DEFAULT).use { writer ->
            writer.printRecord(PlantDatabase.ECO_HEADERS)
            records.forEach { row -> writer.printRecord(PlantDatabase.ECO_HEADERS.map { key -> safeCell(row.text(key)) }) }
        }
        val files = linkedMapOf("plants.json" to encode(plants),"EcoCrop_DB.csv" to csv.toString())
        val artifacts = files.map { (name,content) ->
            val bytes = content.toByteArray()
            mapOf("name" to name,"size" to bytes.size,"sha256" to digest(bytes))
        }
        files["manifest.json"] = encode(mapOf("datasetVersion" to datasetVersion,"schemaVersion" to 1,
            "publishedAt" to publishedAt.toString(),"plantCount" to plants.size,"heads" to mapping,"artifacts" to artifacts))
        return CompatibilityFixture(emptyList(),files)
    }
}
