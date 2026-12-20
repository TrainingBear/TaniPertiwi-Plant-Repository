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

    fun plant(name: String = "Testa ${UUID.randomUUID()}", source: Boolean = true): UUID {
        val id = UUID.randomUUID()
        jdbc.update("""insert into plant_data.plant(id,scientific_name,version,legacy_payload)
            values (?,?,12,jsonb_build_object('nama_ilmiah',?::text,'private','PRIVATE_SENTINEL'))""",id,name,name)
        if (source) jdbc.update("""insert into plant_data.ecocrop_record(plant_id,scientific_name,source_payload)
             values (?,?,jsonb_build_object('ScientificName',?::text,'PHMIN','5','PHOPMN','6','TMIN','10','TOPMN','18'))""",id,name,name)
        backfill.run()
        return id
    }

    fun read(url:String, who:String?=null, expected:Int=200): tools.jackson.databind.JsonNode {
        val request = get(url)
        if (who!=null) request.with(user(who))
        val response = mvc.perform(request).andReturn().response
        assertEquals(expected,response.status,response.contentAsString.take(400))
        return mapper.readTree(response.contentAsString)
    }

    fun send(url:String, data:Any, who:String="author", expected:Int=200, key:String=UUID.randomUUID().toString()): tools.jackson.databind.JsonNode {
        val response = mvc.perform(post(url).with(user(who)).with(csrf()).header("Idempotency-Key",key)
            .contentType("application/json").content(mapper.writeValueAsString(data))).andReturn().response
        assertEquals(expected,response.status,response.contentAsString.take(400))
        return mapper.readTree(response.contentAsString)
    }

    fun edit(id:UUID,path:String="/ecocrop/PHMIN",value:String="5.5",version:Int=12) = obj("""
        {"kind":"UPDATE","plantId":"$id","baseVersion":$version,"title":"Koreksi","description":"Keterangan",
         "operations":[{"op":"SET","path":"$path","value":"$value"}],
         "references":[{"kind":"RESEARCH","title":"Uji","context":"Kultivar","locator":"Tabel 1","fieldPaths":["$path"],"privateNotes":"PRIVATE_SENTINEL"}]}""")

    fun submit(data:Any,who:String="author") = send("/api/contributions",data,who,201).text("id")
}
