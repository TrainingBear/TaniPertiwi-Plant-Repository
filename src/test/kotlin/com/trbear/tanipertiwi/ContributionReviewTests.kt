package com.trbear.tanipertiwi

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import tools.jackson.module.kotlin.jsonMapper
import java.util.UUID
import kotlin.test.assertEquals

@SpringBootTest
@AutoConfigureMockMvc
open class HttpFixture : PostgresFixture() {
    @Autowired lateinit var mvc: MockMvc
    @Autowired lateinit var jdbc: JdbcTemplate
    val mapper = jsonMapper {}
    fun user(name: String) = oauth2Login().attributes { it["sub"] = name; it["email"] = "$name@example.test" }
        .authorities(SimpleGrantedAuthority(if (name in setOf("admin","second")) "ROLE_ADMIN" else "ROLE_USER"))
}

@org.springframework.test.context.TestPropertySource(properties = ["tani.legacy-review-enabled=true"])
class ContributionReviewTests : HttpFixture() {
    @Test fun `C01 stale approval cannot replace a newer correction`() {
        val pid = UUID.randomUUID()
        jdbc.update("""insert into plant_data.plant(id,scientific_name,version,legacy_payload)
            values (?, 'Testa stale',12,'{"nama_ilmiah":"Testa stale"}')""",pid)
        fun propose(field: String): String {
            val response = mvc.perform(post("/api/contributions").with(user(field)).with(csrf()).contentType("application/json")
                .content("""{"json":{"id":"$pid","version":12,"nama_ilmiah":"Testa stale","$field":"edited"},"ecocrop":{}}"""))
                .andExpect(status().isCreated).andReturn().response
            return mapper.readTree(response.contentAsString).path("id").asString()
        }
        val a = propose("common_name")
        val b = propose("common_names")
        fun approve(id: String) = mvc.perform(post("/api/admin/contributions/$id").with(user("admin")).with(csrf()))
        approve("$a/approve").andExpect(status().isOk)
        approve("$b/approve?approveStale=true").andExpect(status().isConflict)
        approve("$b/approve").andExpect(status().isConflict)
        val plant = mvc.perform(get("/api/plants/Testa stale")).andReturn().response
        assertEquals("edited",mapper.readTree(plant.contentAsString).at("/json/common_name").asString())
    }
}
