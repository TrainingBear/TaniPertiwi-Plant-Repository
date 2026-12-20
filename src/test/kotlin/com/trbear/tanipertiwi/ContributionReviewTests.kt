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
    @Autowired lateinit var backfill: ContributionBackfill

}
