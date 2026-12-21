package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.security.core.authority.mapping.GrantedAuthoritiesMapper
import org.springframework.security.oauth2.core.user.OAuth2UserAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*
import kotlin.test.*

class ContributionSecurityTests : ReviewFixture() {
    @Autowired lateinit var roles: GrantedAuthoritiesMapper

    @Test fun `T02 editor capabilities are available to signed in accounts only`() {
        for (who in listOf(null, "author", "admin")) {
            val session = read("/api/session", who)
            for (feature in listOf("typedContributions", "privateImages", "review")) {
                assertEquals(who != null, session.at("/capabilities/$feature").asBoolean(false), "$who $feature")
            }
            assertEquals(who == "admin", session.path("admin").asBoolean())
        }
    }

    @Test fun `C08 denied API calls carry a JSON error and no shared cache permissions`() {
        val denied=read("/api/admin/contributions","other",403)
        assertEquals("FORBIDDEN",denied.text("code"))
        val csrfFailure=mvc.perform(post("/api/contributions").with(user("author"))).andReturn().response
        assertEquals(403,csrfFailure.status)
        assertEquals("CSRF_REQUIRED",obj(csrfFailure.contentAsString).text("code"))
        val response=mvc.perform(get("/api/me/contributions").with(user("author"))).andReturn().response
        assertTrue(response.getHeader("Cache-Control").orEmpty().contains("no-store"))
    }

    @Test fun `C08 public and private access follows identity and verified allowlist`() {
        val data=edit(plant())
        val id=submit(data)
        read("/api/me/contributions",expected=401)
        read("/api/contributions/$id",expected=401)
        read("/api/contributions/$id","other",404)
        read("/api/admin/contributions/export.json","other",403)
        read("/api/admin/contributions/export.csv",expected=401)
        read("/api/admin/contributions/$id/diff","admin")
        assertEquals(403,mvc.perform(post("/api/contributions").with(user("author"))).andReturn().response.status)
        assertEquals(403,mvc.perform(put("/api/plants/Testa").with(user("admin")).with(csrf())).andReturn().response.status)
        send("/api/contributions",data.deepCopy().put("author","admin"),expected=422)
        send("/api/contributions",obj("""{"json":{},"ecocrop":{}}"""),expected=409)
        decide(submit(data,"admin"),"claim",expected=403)
        for ((email,verified) in listOf("admin" to false,"other" to true,"admin" to true)) {
            val authority=OAuth2UserAuthority(mapOf("email" to "$email@example.test","email_verified" to verified))
            assertEquals(email=="admin" && verified,roles.mapAuthorities(listOf(authority)).any { it.authority=="ROLE_ADMIN" })
        }
        send("/api/contributions/$id/comments",mapOf("private" to true,"message" to "SECRET","attempt" to 1),"admin")
        assertFalse(read("/api/contributions/$id","author").toString().contains("SECRET"))
        assertTrue(detail(id).toString().contains("SECRET"))
    }

    @Test fun `a pending image is private until publication`() {
        val bytes = java.io.ByteArrayOutputStream()
        javax.imageio.ImageIO.write(java.awt.image.BufferedImage(2,2,1),"png",bytes)
        val result = mvc.perform(multipart("/api/images").file("file",bytes.toByteArray())
            .header("Idempotency-Key","img").with(user("author")).with(csrf())).andReturn().response
        assertEquals(200,result.status)
        val path = obj(result.contentAsString).text("path")
        assertEquals(404,mvc.perform(get(path)).andReturn().response.status)
        assertEquals(404,mvc.perform(get(path).with(user("other"))).andReturn().response.status)
        assertEquals(200,mvc.perform(get(path).with(user("author"))).andReturn().response.status)
        val data=edit(plant(),"/json/thumbnail",path)
        (data.at("/references/0") as tools.jackson.databind.node.ObjectNode).put("creator","Contoh").put("permission","CC0")
        send("/api/contributions",data,"other",422)
        approve(submit(data))
        assertEquals(200,mvc.perform(get(path)).andReturn().response.status)
    }
}
