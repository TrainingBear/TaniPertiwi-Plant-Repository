package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import kotlin.test.*

class ContributionConcurrencyTests : ReviewFixture() {
    private fun command(url:String,data:Any,who:String="admin",key:String=UUID.randomUUID().toString()) = {
        mvc.perform(post(url).with(user(who)).with(csrf()).header("Idempotency-Key",key)
            .contentType("application/json").content(encode(data))).andReturn().response.status
    }

    private fun approval(id:String): ()->Int {
        decide(id,"claim")
        return command("/api/admin/contributions/$id/approve",decision(detail(id)))
    }

    private fun race(a:()->Int,b:()->Int) = Executors.newFixedThreadPool(2).use { pool ->
        val start=CyclicBarrier(2)
        pool.invokeAll(listOf(a,b).map { action -> Callable { start.await(); action() } }).map { it.get() }.sorted()
    }

    @Test fun `C09 competing decisions serialize and receipts replay`() {
        for (op in listOf("approve","withdraw","resubmit","replay","sameHead")) {
            val pid=plant()
            val id=submit(edit(pid))
            val a=approval(id)
            val b=when(op) {
                "approve" -> command("/api/admin/contributions/$id/approve",decision(detail(id)))
                "replay" -> a
                "sameHead" -> approval(submit(edit(pid,"/ecocrop/TMIN","12")))
                else -> command("/api/contributions/$id/$op",edit(pid).put("attempt",1).put("sequence",2),"author")
            }
            assertEquals(if (op=="replay") listOf(200,200) else listOf(200,409),race(a,b),op)
            val version=read("/api/plants/by-id/$pid").path("version").asInt()
            assertEquals(if (detail(id).text("status")=="WITHDRAWN") 12 else 13,version)
        }
    }

    @Test fun `C10 publication failure rolls back and case-insensitive creates compete`() {
        val pid=plant()
        val id=submit(edit(pid))
        val approve=approval(id)
        val before=detail(id)
        jdbc.execute("""create function plant_data.inject_failure() returns trigger language plpgsql as $$
            begin raise exception 'fixture'; end $$;
            create trigger inject before insert on plant_data.plant_revision for each row
            when (new.plant_id='$pid') execute function plant_data.inject_failure()""")
        try {
            assertFails { approve() }
            assertEquals(12,read("/api/plants/by-id/$pid").path("version").asInt())
            assertEquals("IN_REVIEW",detail(id).text("status"))
            assertEquals(before.path("activity"),detail(id).path("activity"))
            assertEquals("5",read("/api/plant-database/export.json").path("ecocrop")
                .single { it.path("ScientificName")==before.at("/head/json/nama_ilmiah") }.text("PHMIN"))
            assertEquals(1,read("/api/plants/by-id/$pid/revisions").path("items").size())
        } finally {
            jdbc.execute("drop trigger inject on plant_data.plant_revision")
        }
        assertEquals(200,approve())
        fun create(name:String): String {
            val data=edit(pid,PlantFields.name,name).put("kind","CREATE")
            data.remove(listOf("plantId","baseVersion"))
            return submit(data)
        }
        assertEquals(listOf(200,409),race(approval(create("Testa unique")),approval(create("TESTA UNIQUE"))))
        assertEquals(1,read("/api/plants?query=unique").size())
    }
}
