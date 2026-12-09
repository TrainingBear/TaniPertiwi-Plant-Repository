package com.trbear.tanipertiwi

import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import tools.jackson.databind.node.ObjectNode
import tools.jackson.module.kotlin.jsonMapper
import java.nio.file.Files
import java.nio.file.Path

@Service
class PlantManagerService(
    private val database: PlantDatabase,
    private val datasetService: DatasetService
) {
    private val mapper: ObjectMapper = jsonMapper {}

    fun list(query: String?): List<Map<String, Any?>> {
        return database.searchPlants(query).map(::summary)
    }

    fun detailCommon(name: String): Map<String, Any> {
        val plant = database.plantByCommonName(name)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
        return detailResponse(plant, database.ecoFor(plant) ?: database.emptyEcoCrop())
    }

    fun detail(scientificName: String): Map<String, Any> {
        val plant = database.plant(scientificName)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
        return detailResponse(plant, database.ecoFor(plant) ?: database.emptyEcoCrop())
    }

    fun template(): Map<String, Any> {
        val plant = mapper.createObjectNode().also {
            it.put("difficulty", "MEDIUM")
            it.set("plant_care", mapper.createObjectNode())
            it.set("product_system", mapper.createObjectNode())
        }
        return detailResponse(plant, database.emptyEcoCrop())
    }

    fun create(payload: JsonNode): Map<String, Any> = save(payload, null)

    fun updateCommon(commonName: String, payload: JsonNode): Map<String, Any> {
        val current = database.plantByCommonName(commonName)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
        return save(payload, current)
    }

    fun update(scientificName: String, payload: JsonNode): Map<String, Any> {
        val current = database.plant(scientificName)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
        return save(payload, current)
    }

    fun delete(scientificName: String) {
        try {
            database.delete(scientificName)
        } catch (_: NoSuchElementException) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
        }
    }

    fun uploadImage(fileName: String, bytes: ByteArray): String {
        val safeName = Path.of(fileName).fileName.toString().replace(Regex("[^A-Za-z0-9._ -]"), "_")
        if (safeName.isBlank()) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "An image filename is required")
        val directory = datasetService.resolve("images")
        Files.createDirectories(directory)
        Files.write(directory.resolve(safeName), bytes)
        return "/api/images/$safeName"
    }

    fun findPlantByIndex(idx: Int, source: List<ObjectNode> = database.plants()): ObjectNode =
        source.getOrNull(idx) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")

    private fun save(payload: JsonNode, originalPlant: ObjectNode?): Map<String, Any> {
        val json = payload.path("json") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "json must be an object")
        val eco = payload.path("ecocrop") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "ecocrop must be an object")
        if (json.path("nama_ilmiah").asString("").isBlank()) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Scientific name is required")
        }
        try {
            val saved = database.save(json, eco, originalPlant)
            return detailResponse(saved, database.ecoFor(saved) ?: database.emptyEcoCrop())
        } catch (e: DataIntegrityViolationException) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "A plant with this scientific name already exists", e)
        } catch (e: IllegalArgumentException) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, e.message ?: "Invalid plant data", e)
        }
    }

    private fun detailResponse(plant: ObjectNode, ecocrop: ObjectNode): Map<String, Any> = mapOf(
        "json" to mapper.convertValue(plant, Map::class.java),
        "ecocrop" to mapper.convertValue(ecocrop, Map::class.java)
    )

    private fun summary(plant: ObjectNode): Map<String, Any?> = mapOf(
        "id" to plant.path("id").asString(null),
        "scientificName" to plant.path("nama_ilmiah").asString(""),
        "needsScientificName" to plant.path("needs_scientific_name").asBoolean(false),
        "commonName" to plant.path("common_name").asString(null),
        "family" to plant.path("family").asString(null),
        "difficulty" to plant.path("difficulty").asString(null),
        "image" to plant.path("thumbnail").asString(null)
    )
}
