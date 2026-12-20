package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode
import tools.jackson.module.kotlin.jsonMapper
import java.util.UUID

internal val json = jsonMapper {}
internal fun obj(raw: String) = json.readTree(raw) as ObjectNode
internal fun encode(value: Any?) = json.writeValueAsString(value)
internal fun JsonNode.text(key: String) = path(key).asString("")
internal fun JsonNode.uuid(key: String) = UUID.fromString(text(key))

data class Revision(val id: UUID, val plant: UUID, val version: Long, val snapshot: ObjectNode,
                    val eco: UUID?, val ambiguous: Boolean, val changes: JsonNode, val parent: UUID?)

@Repository
class PlantRevisionStore(private val jdbc: JdbcTemplate, private val plants: PlantDatabase) {
    fun revision(plant: UUID, version: Long? = null, missingStatus:Int = if(version==null) 404 else 409): Revision =
        jdbc.query("""select r.* from plant_data.plant_revision r join plant_data.plant p on p.id=r.plant_id
            where p.id=? and r.version=coalesce(?,p.version)""", { r,_ ->
            Revision(r.getObject("id",UUID::class.java),plant,r.getLong("version"),obj(r.getString("snapshot")),
                r.getObject("eco_id",UUID::class.java),r.getString("candidates")!=null,json.readTree(r.getString("changes")),
                r.getObject("parent_id",UUID::class.java))
        },plant,version).firstOrNull() ?: fail(missingStatus,"BASE_UNAVAILABLE","Versi tanaman tidak tersedia.")

    fun lock(plant: UUID): Revision {
        if (jdbc.queryForList("select id from plant_data.plant where id=? for update",plant).isEmpty())
            fail(409,"TARGET_MISSING","Tanaman sudah tidak tersedia.")
        jdbc.queryForList("select id from plant_data.ecocrop_record where plant_id=? order by id for update",plant)
        val head = revision(plant)
        if (head.ambiguous || jdbc.queryForObject("""select count(*) from plant_data.projection p
            join plant_data.plant_revision r on r.id=? and r.plant_id=p.id and r.version=p.version
            where p.candidates is null and r.eco_id is not distinct from p.eco_id and r.snapshot=p.snapshot""",
                Int::class.java,head.id)!=1) fail(409,"SOURCE_MISMATCH","Periksa pemetaan EcoCrop dan riwayat tanaman.")
        return head
    }

    fun publish(item: Item,reviewer: Actor,head: Revision?,merged: MergePreview,decisions: Map<String,ObjectNode>,note: String): UUID {
        val expected = merged.candidate.deepCopy()
        val plant = plants.persist(expected,head)
        val revision = UUID.randomUUID()
        check(jdbc.update("""insert into plant_data.plant_revision
            (id,plant_id,version,parent_id,type,contribution_id,attempt,author_id,reviewer_id,snapshot,changes,eco_id)
            select ?,p.id,p.version,?,?,?,?,?,?,p.snapshot,?::jsonb,p.eco_id from plant_data.projection p
            where p.id=? and p.version=? and p.snapshot=?::jsonb and p.candidates is null""",
            revision,head?.id,item.kind,item.id,item.attempt,item.author,reviewer.id,encode(merged.changes),
            plant,(head?.version ?: 0)+1,encode(expected))==1) { "Projection mismatch" }
        if (head!=null) {
            jdbc.update("""insert into plant_data.field_provenance
                (revision_id,path,origin,verification,source_revision_id,verifier,verified_at,reason,evidence_ids)
                select ?,path,origin,case when ? then 'NEEDS_REVIEW' else verification end,
                source_revision_id,verifier,verified_at,reason,evidence_ids
                from plant_data.field_provenance where revision_id=? and not jsonb_exists(?::jsonb,path)""",
                revision,PlantFields.name in decisions,head.id,encode(decisions.keys))
        }
        if (head==null && "/json/difficulty" !in decisions && expected.at("/json/difficulty").isString) {
            jdbc.update("""insert into plant_data.field_provenance(revision_id,path,origin,verification,source_revision_id)
                values (?,'/json/difficulty','UNKNOWN','UNVERIFIED',?)""",revision,revision)
        }
        for ((path,decision) in decisions) {
            if (expected.at(path).isMissingNode) continue
            jdbc.update("""insert into plant_data.field_provenance
                (revision_id,path,origin,verification,source_revision_id,verifier,verified_at,reason,evidence_ids)
                values (?,?,?,?,?,?,now(),?,?::jsonb)""",revision,path,decision.text("origin"),decision.text("decision"),
                revision,reviewer.id,note,encode(decision.path("evidenceIds")))
        }
        return plant
    }
}
