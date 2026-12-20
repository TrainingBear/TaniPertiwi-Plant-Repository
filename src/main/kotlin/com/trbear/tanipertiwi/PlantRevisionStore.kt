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
    fun revision(plant: UUID, version: Long? = null): Revision =
        jdbc.query("""select r.* from plant_data.plant_revision r join plant_data.plant p on p.id=r.plant_id
            where p.id=? and r.version=coalesce(?,p.version)""", { r,_ ->
            Revision(r.getObject("id",UUID::class.java),plant,r.getLong("version"),obj(r.getString("snapshot")),
                r.getObject("eco_id",UUID::class.java),r.getString("candidates")!=null,json.readTree(r.getString("changes")),
                r.getObject("parent_id",UUID::class.java))
        },plant,version).firstOrNull() ?: fail(if(version==null) 404 else 409,"BASE_UNAVAILABLE","Versi tanaman tidak tersedia.")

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

}
