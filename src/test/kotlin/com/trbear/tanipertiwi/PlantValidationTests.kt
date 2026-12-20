package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import kotlin.test.*

class PlantValidationTests {
    @Test fun `C04 a new cycle or harvest pair cannot be left half filled`() {
        val snapshot = obj("""{"json":{"nama_ilmiah":"Testa","min_panen":2},"ecocrop":{"ScientificName":"Testa","GMAX":"30"}}""")
        for ((path,missing) in listOf("/json/min_panen" to "/json/max_panen","/ecocrop/GMAX" to "/ecocrop/GMIN")) {
            assertTrue(PlantValidation.check(snapshot,setOf(path)).any { it.level=="ERROR" && it.path==missing })
        }
        assertFalse(PlantValidation.check(snapshot,setOf("/json/common_name")).any { it.level=="ERROR" })
    }
    @Test fun `C04 reject invalid ranges and warn on unrelated imported anomalies`() {
        val b = obj("""{"json":{"nama_ilmiah":"Testa"},"ecocrop":{"ScientificName":"Testa","PHMIN":"4","PHOPMN":"6","PHOPMX":"7","PHMAX":"8","RMIN":"","TOPMN":"10"}}""")
        fun validate(k:String, v:String): List<Finding> {
            val p = PlantFields.propose(b,json.readTree("""[{"op":"SET","path":"/ecocrop/$k","value":"$v"}]"""))
            val results = PlantValidation.check(p,setOf("/ecocrop/$k"))
            results.firstOrNull { it.level=="ERROR" }?.let { invalid(it.path,it.message) }
            return results
        }
        for ((k,v) in listOf("PHMIN" to "-1","PHMAX" to "15","PHOPMX" to "5","PHOPMX" to "",
            "RMIN" to "-5","GMIN" to "1.5","TMIN" to "NaN","ALTMX" to "Infinity","LATMN" to "91","TEXT" to "bogus"))
            assertFailsWith<ContributionError>("$k=$v") { validate(k,v) }
        assertTrue(validate("TMIN","-10").any { it.path=="/ecocrop/RMIN" && it.level=="WARNING" })
    }
}
