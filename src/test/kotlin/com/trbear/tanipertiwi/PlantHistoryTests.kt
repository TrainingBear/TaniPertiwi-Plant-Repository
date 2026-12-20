package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import java.util.zip.ZipInputStream
import kotlin.test.*

class PlantHistoryTests : ReviewFixture() {
    @Test fun `C13 browsing a larger catalog still uses one JDBC query`() {
        var queries=0
        val connectionSource=object : org.springframework.jdbc.datasource.DelegatingDataSource(jdbc.dataSource!!) {
            override fun getConnection(): java.sql.Connection {
                val connection=super.getConnection()
                return object : java.sql.Connection by connection {
                    override fun prepareStatement(sql:String): java.sql.PreparedStatement {
                        queries++
                        return connection.prepareStatement(sql)
                    }
                }
            }
        }
        val counted=org.springframework.jdbc.core.JdbcTemplate(connectionSource)
        val catalog=PlantManagerService(counted,PlantRevisionStore(counted,PlantDatabase(counted)))
        for (size in 1..3) {
            approve(submit(edit(plant("Testa batch $size"))))
            queries=0
            assertEquals(size,catalog.list("Testa batch").size)
            assertEquals(1,queries)
        }
    }

    @Test fun `C13 an unexpected nested legacy value is private even after its replacement`() {
        val pid=java.util.UUID.randomUUID()
        jdbc.update("""insert into plant_data.plant(id,scientific_name,version,legacy_payload) values
            (?,'Testa legacy',12,'{"nama_ilmiah":"Testa legacy","description":{"notes":"PRIVATE_SENTINEL"}}')""",pid)
        backfill.run()
        val proposal=submit(edit(pid,"/json/description","Keterangan baru"))
        approve(proposal)
        val url="/api/plants/by-id/$pid/revisions"
        for (endpoint in listOf(url,"$url/12","$url/13")) {
            assertFalse(read(endpoint).toString().contains("PRIVATE_SENTINEL"),endpoint)
        }
        assertTrue(read("$url/13").toString().contains("Keterangan baru"))
        read("$url/11",expected=404)
    }

    @Test fun `C12 selective revert keeps newer image and rejects later conflicting value`() {
        val pid = plant()
        approve(submit(edit(pid)))
        val image="https://example.test/a.png"
        val data=edit(pid,"/json/thumbnail",image,13)
        (data.at("/references/0") as tools.jackson.databind.node.ObjectNode).put("creator","Uji").put("permission","CC0")
        approve(submit(data))
        val url="/api/admin/plants/$pid/reverts"
        val command=mapOf("version" to 13,"paths" to listOf("/ecocrop/PHMIN"),"reason" to "Sumber dikoreksi",
            "expectedHeadVersion" to 14,"references" to edit(pid).path("references"))
        val id=send(url,command,"admin",201).text("id")
        decide(id,"claim",expected=403)
        approve(id,"second")
        val result=read("/api/plants/by-id/$pid")
        assertEquals(15,result.path("version").asInt())
        assertEquals("5",result.at("/ecocrop/PHMIN").asString())
        assertEquals(image,result.at("/json/thumbnail").asString())
        approve(submit(edit(pid,value="5.8",version=15)))
        assertEquals("FIELD_CONFLICT",send(url,command+("expectedHeadVersion" to 16),"admin",409).text("code"))
    }
    @Test fun `C13 public projections only expose accepted fields and credit`() {
        val pid=plant()
        val proposal=edit(pid)
        (proposal.at("/references/0") as tools.jackson.databind.node.ObjectNode)
            .put("url","https://example.test/PRIVATE_SENTINEL")
        val id=submit(proposal)
        send("/api/contributions/$id/comments",mapOf("message" to "PRIVATE_SENTINEL","attempt" to 1))
        approve(id)
        val rename=edit(pid,PlantFields.name,"Testa renamed",13).put("confirmSpecies",true)
        approve(submit(rename))
        val rejected=submit(edit(pid,"/json/common_name","PRIVATE_SENTINEL",14))
        decide(rejected,"claim")
        decide(rejected,"reject")
        val row=read("/api/plants?query=renamed").single()
        assertEquals(3,row.path("revisionCount").asInt())
        assertEquals(1,row.path("contributorCount").asInt())
        assertEquals("Kontributor komunitas",row.text("lastContributorLabel"))
        val url="/api/plants/by-id/$pid"
        assertEquals("Testa renamed",read(url).at("/ecocrop/ScientificName").asString())
        for (endpoint in listOf("/api/plants",url,"$url/revisions","$url/revisions/13","$url/contributors","/api/plant-database/export.json")) {
            val body=read(endpoint).toString()
            assertFalse(body.contains("PRIVATE_SENTINEL") || body.contains("@example.test"),endpoint)
        }
        val html=mvc.perform(get("/")).andReturn().response
        assertEquals(200,html.status)
        assertFalse(html.contentAsString.contains("PRIVATE_SENTINEL"))
        val archive=mvc.perform(get("/api/plant-database/export.csv.zip")).andReturn().response
        assertEquals(200,archive.status)
        ZipInputStream(archive.contentAsByteArray.inputStream()).use { zip ->
            for (filename in listOf("plants.csv","ecocrop.csv")) {
                assertEquals(filename,zip.nextEntry.name)
                val body=zip.readBytes().decodeToString()
                assertTrue("Testa renamed" in body)
                assertFalse("PRIVATE_SENTINEL" in body || "@example.test" in body)
            }
        }
        assertEquals("'  =A1",safeCell("  =A1"))
        assertEquals("-12.1",safeCell("-12.1"))
        assertTrue(read("/api/admin/contributions/export.json","admin").toString().contains("PRIVATE_SENTINEL"))
    }
}
