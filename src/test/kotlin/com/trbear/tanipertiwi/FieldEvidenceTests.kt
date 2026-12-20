package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals

class FieldEvidenceTests : ReviewFixture() {
    @Test fun `C11 evidence must cover the substantive change before review`() {
        val pid = plant()
        val path = "/json/plant_care/pest_disease_management"
        val data = edit(pid,path,"Perawatan")
        for (bad in listOf(data.toString().replace("RESEARCH","AI_GENERATED"),
            data.toString().replace("fieldPaths\":[\"$path","fieldPaths\":[\"/json/common_name"))) {
            send("/api/contributions",obj(bad),expected=422)
        }
        val id = submit(data)
        assertEquals(12,read("/api/plants/by-id/$pid").at("/json/version").asInt())
        assertEquals("PENDING",read("/api/contributions/$id","author").text("status"))
    }
    @Test fun `C11 only the reviewed value gets the evidence`() {
        val pid = plant()
        val id = submit(edit(pid))
        decide(id,"claim")
        val decision = decision(detail(id))
        val fake = mapOf("path" to "/ecocrop/PHMIN","decision" to "VERIFIED","evidenceIds" to listOf("unrelated"))
        send("/api/admin/contributions/$id/approve",decision + ("fields" to listOf(fake)),"admin",422)
        decide(id,"approve")
        val fields = read("/api/plants/by-id/$pid/revisions/13").path("fields")
        val verified = fields.single { it.text("verification")=="VERIFIED" }
        assertEquals("/ecocrop/PHMIN",verified.text("path"))
        assertEquals("Tabel 1",verified.at("/citations/0/locator").asString())
        assertEquals("UNVERIFIED",fields.single { it.text("path")=="/ecocrop/TMIN" }.text("verification"))
    }
}
