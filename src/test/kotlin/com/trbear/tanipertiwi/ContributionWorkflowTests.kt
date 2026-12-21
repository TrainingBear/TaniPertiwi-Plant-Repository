package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import kotlin.test.*

open class ReviewFixture : HttpFixture() {
    fun detail(id:String,who:String="admin") = read("/api/admin/contributions/$id/diff",who)
    fun decide(id:String,op:String,who:String="admin",reason:String="Bukti diperiksa",expected:Int=200) =
        send("/api/admin/contributions/$id/$op",decision(detail(id,who),reason),who,expected)
    fun decision(view:tools.jackson.databind.JsonNode,reason:String="Bukti diperiksa") = mapOf(
        "attempt" to view.path("attempt"),"sequence" to view.path("sequence"),"note" to reason,
        "reviewToken" to view.path("reviewToken"),"expectedHeadVersion" to view.path("headVersion"),
        "fields" to view.path("changes").filter { it.text("path")!=PlantFields.derived }.map { change ->
            val path = change.text("path")
            mapOf("path" to path,"decision" to if(path in PlantFields.editorial) "REVIEWED" else "VERIFIED",
                "evidenceIds" to view.path("references").filter { ref -> ref.path("fieldPaths").any { it.asString()==path } }.map { it.text("id") })
        })
    fun approve(id:String,who:String="admin"): tools.jackson.databind.JsonNode {
        decide(id,"claim",who)
        return decide(id,"approve",who)
    }
}

class ContributionWorkflowTests : ReviewFixture() {
    @Test fun `T10 approved links follow the accepted revision even after another publication`() {
        val pid = plant()
        val id = submit(edit(pid))
        val url = "/api/contributions/$id"
        assertFalse(read(url, "author").hasNonNull("approvedVersion"))
        approve(id)
        approve(submit(edit(pid, "/ecocrop/TMIN", "12", 13), "other"))

        val receipt = read(url, "author")
        assertEquals(14, receipt.path("headVersion").asInt())
        assertEquals(13, receipt.path("approvedVersion").asInt(-1))
        assertEquals(13, detail(id).path("approvedVersion").asInt(-1))
    }

    @Test fun `C07 feedback belongs to one immutable attempt`() {
        val pid=plant()
        val data=edit(pid)
        val id=submit(data)
        decide(id,"claim")
        val stale=decision(detail(id))
        decide(id,"request-changes",reason="Sebutkan tabel")
        send("/api/contributions/$id/comments",mapOf("attempt" to 1,"path" to "/ecocrop/PHMIN","message" to "Tabel dua"))
        send("/api/contributions/$id/resubmit",data.put("attempt",1).put("sequence",3))
        decide(id,"claim")
        send("/api/admin/contributions/$id/approve",stale,"admin",409)
        decide(id,"approve")
        val d=read("/api/contributions/$id","author")
        assertEquals(2,d.path("attempts").size())
        assertEquals("APPROVED",d.text("status"))
        assertEquals(listOf("SUBMIT","CLAIM","CHANGES_REQUESTED","COMMENT","RESUBMIT","CLAIM","APPROVED","MERGE"),
            d.path("activity").toList().map { it.text("event") })
        send("/api/contributions/$id/withdraw",mapOf("attempt" to 2,"sequence" to 6),expected=409)
    }

    @Test fun `C15 reassignment rejection withdrawal and stale resubmission`() {
        val pid=plant()
        val data=edit(pid)
        val id=submit(data)
        decide(id,"claim")
        decide(id,"release")
        decide(id,"claim")
        decide(id,"reassign","second","",422)
        decide(id,"reassign","second")
        decide(id,"reject","admin",expected=403)
        decide(id,"reject","second","",422)
        decide(id,"reject","second")
        assertEquals(id,read("/api/admin/contributions?plant=$pid&status=REJECTED","admin").path("items").single().text("id"))
        val a=send("/api/contributions",data,expected=201,key="repeat")
        assertEquals(a,send("/api/contributions",data,expected=201,key="repeat"))
        send("/api/contributions",edit(pid,value="5.7"),expected=409,key="repeat")
        val other=a.text("id")
        decide(other,"claim")
        decide(other,"request-changes")
        approve(submit(edit(pid,"/ecocrop/TMIN","12")))
        send("/api/contributions/$other/resubmit",data.put("attempt",1).put("sequence",3),expected=409)
        send("/api/contributions/$other/withdraw",mapOf("attempt" to 1,"sequence" to 3))
        assertEquals(13,read("/api/plants/by-id/$pid").path("version").asInt())
    }
}
