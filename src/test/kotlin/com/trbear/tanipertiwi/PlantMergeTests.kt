package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import kotlin.test.*

class PlantMergeTests {
    private val base = obj("""{"json":{"nama_ilmiah":"Testa","plant_care":{"watering":"am","other":true}},
        "ecocrop":{"ScientificName":"Testa","PHMIN":"5","PHOPMN":"6","PHOPMX":"6.5","PHMAX":"7.5","TMIN":"10","TOPMN":"18"}}""")
    private fun proposal(vararg fields: Pair<String,String>) = PlantFields.propose(base,
        json.readTree(encode(fields.map { mapOf("path" to "/ecocrop/"+it.first,"value" to it.second,"op" to "SET") })))

    @Test fun `C03 missing or substituted identity cannot receive an otherwise independent edit`() {
        val original = obj("""{"json":{"id":"one","nama_ilmiah":"Testa"}}""")
        val proposed = PlantFields.propose(original,json.readTree(
            """[{"op":"SET","path":"/json/common_name","value":"Contoh"}]"""))
        for (head in listOf(obj("""{"json":{"nama_ilmiah":"Testa"}}"""),
            obj("""{"json":{"id":"other","nama_ilmiah":"Testa"}}"""))) {
            val result = PlantMerge.preview(original,head,proposed)
            assertEquals("FIELD_CONFLICT",result.status)
            assertEquals(head,result.candidate)
        }
    }

    @Test fun `C02 independent fields merge in either order`() {
        val a = proposal("PHMIN" to "5.5")
        val b = proposal("TMIN" to "12")
        for ((h,p) in listOf(a to b,b to a)) {
            val merged = PlantMerge.preview(base,h,p)
            assertEquals("5.5",merged.candidate.at("/ecocrop/PHMIN").asString())
            assertEquals("12",merged.candidate.at("/ecocrop/TMIN").asString())
            assertEquals(1,merged.changes.size)
        }
    }
    @Test fun `C02 conflicts no-ops and coupled ranges never partially apply`() {
        val a = proposal("PHMIN" to "5.5")
        for (b in listOf(proposal("PHMIN" to "5.8"),proposal("PHMIN" to "5.8","TMIN" to "12"))) {
            for ((h,p) in listOf(a to b,b to a)) {
                val result = PlantMerge.preview(base,h,p)
                assertEquals(h,result.candidate)
                val conflict = result.conflicts.single()
                assertEquals("5",conflict.text("base"))
                assertEquals(h.at("/ecocrop/PHMIN"),conflict.path("current"))
                assertEquals(p.at("/ecocrop/PHMIN"),conflict.path("proposed"))
            }
        }
        val equal = proposal("PHMIN" to "5.50")
        val min = proposal("PHMIN" to "5.8")
        val opt = proposal("PHOPMN" to "5.6")
        for ((h,p) in listOf(a to equal,equal to a)) assertEquals("ALREADY_APPLIED",PlantMerge.preview(base,h,p).status)
        for ((h,p) in listOf(min to opt,opt to min)) assertEquals("INVALID_CANDIDATE",PlantMerge.preview(base,h,p).status)
    }
    @Test fun `C03 removal respects siblings and rejects replaced ancestors and protected fields`() {
        val p = PlantFields.propose(base,json.readTree("""[{"op":"REMOVE","path":"/json/plant_care/watering"}]"""))
        val h = base.deepCopy()
        (h.at("/json/plant_care") as tools.jackson.databind.node.ObjectNode).put("pruning","pm")
        val merged = PlantMerge.preview(base,h,p).candidate
        assertTrue(merged.at("/json/plant_care/watering").isMissingNode)
        assertTrue(merged.at("/json/plant_care/other").asBoolean())
        assertEquals("pm",merged.at("/json/plant_care/pruning").asString())
        (h.path("json") as tools.jackson.databind.node.ObjectNode).put("plant_care","bad shape")
        assertEquals("FIELD_CONFLICT",PlantMerge.preview(base,h,p).status)
        for (key in listOf("version","plant_care","id","unknown")) assertFailsWith<ContributionError> {
            PlantFields.propose(base,json.readTree("""[{"op":"SET","path":"/json/$key","value":"a"}]"""))
        }
    }
}
