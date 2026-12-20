package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import kotlin.test.assertEquals

class ContributionIntentTests : HttpFixture() {
    @Test fun `C03 old clients must refresh and explicit legacy changes respect the base`() {
        val pid=plant("Testa intent")
        val envelope=obj("""{"json":{"id":"$pid","version":12,"nama_ilmiah":"Testa intent","common_name":"Baru"},
            "ecocrop":{"ScientificName":"Other"},"title":"Nama","description":"Penjelasan"}""")
        val old=mvc.perform(post("/api/contributions").with(user("author")).with(csrf())
            .contentType("application/json").content(encode(envelope))).andReturn().response
        assertEquals(409,old.status)
        assertEquals("CLIENT_REFRESH_REQUIRED",obj(old.contentAsString).text("code"))
        envelope.putArray("dirtyPaths").add("/json/common_name")
        send("/api/contributions",envelope,expected=422)
        envelope.remove("ecocrop")
        val id=submit(envelope)
        assertEquals("PENDING",read("/api/me/contributions","author").path("items").single { it.text("id")==id }.text("status"))
        assertEquals(12,read("/api/plants/by-id/$pid").path("version").asInt())
    }
}
