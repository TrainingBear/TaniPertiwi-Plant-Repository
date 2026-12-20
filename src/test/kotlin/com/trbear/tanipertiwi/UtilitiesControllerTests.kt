package com.trbear.tanipertiwi

import tools.jackson.databind.ObjectMapper
import com.trbear.tanipertiwi.enumerates.Bentuk
import com.trbear.tanipertiwi.enumerates.Category
import com.trbear.tanipertiwi.enumerates.Climate
import com.trbear.tanipertiwi.enumerates.Depth
import com.trbear.tanipertiwi.enumerates.Drainase
import com.trbear.tanipertiwi.enumerates.Fotosintetis
import com.trbear.tanipertiwi.enumerates.Habit
import com.trbear.tanipertiwi.enumerates.Kesuburan
import com.trbear.tanipertiwi.enumerates.Lifespan
import com.trbear.tanipertiwi.enumerates.Pencahayaan
import com.trbear.tanipertiwi.enumerates.PlantAttribute
import com.trbear.tanipertiwi.enumerates.Salinitas
import com.trbear.tanipertiwi.enumerates.Texture
import com.trbear.tanipertiwi.enumerates.TranslatableEnum
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@SpringBootTest
@AutoConfigureMockMvc
class UtilitiesControllerTests(
    @Autowired private val mockMvc: MockMvc,
    @Autowired private val objectMapper: ObjectMapper
) : PostgresFixture() {
    @Test
    fun `all utility enum endpoints return their corresponding values`() {
        val resources = listOf(
            "categories" to Category.entries,
            "climates" to Climate.entries,
            "depths" to Depth.entries,
            "drainases" to Drainase.entries,
            "bentuks" to Bentuk.entries,
            "fotosintetises" to Fotosintetis.entries,
            "habits" to Habit.entries,
            "kesuburans" to Kesuburan.entries,
            "lifespans" to Lifespan.entries,
            "pencahayaans" to Pencahayaan.entries,
            "plantattributes" to PlantAttribute.entries,
            "salinitases" to Salinitas.entries,
            "textures" to Texture.entries
        )

        resources.forEach { (resource, entries) ->
            assertResponse("/api/id/complete/$resource", entries.map { it.translation })
            assertResponse("/api/origin/complete/$resource", entries.map { mapOf("first" to it.translation,"second" to it.origin) })
        }
    }

    private fun assertResponse(path: String, expected: List<*>) {
        mockMvc.perform(get(path))
            .andExpect(status().isOk)
            .andExpect(content().json(objectMapper.writeValueAsString(expected)))
    }
}
