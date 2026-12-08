package com.trbear.tanipertiwi

import org.apache.commons.csv.CSVFormat
import org.apache.commons.csv.CSVPrinter
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper
import tools.jackson.databind.node.ArrayNode
import tools.jackson.databind.node.ObjectNode
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption

@Service
class PlantManagerService(private val datasetService: DatasetService) {
    private val mapper: ObjectMapper = ObjectMapper()
    private val plantsFile = "plants.json"
    private val ecoCropFile = "EcoCrop_DB.csv"

    fun list(query: String?): List<Map<String, String?>> {
        val term = query?.trim()?.lowercase().orEmpty()
        return plants().map { plant -> summary(plant) }
            .filter { term.isBlank() || it.values.any { value -> value?.lowercase()?.contains(term) == true } }
            .sortedBy { it["scientificName"]?.lowercase() }
    }

    fun detailCommon(name: String): Map<String, Any> {
        val result = findPlant(name) { it.path("common_name").asString() == name }
        val scienceName = result.path("nama_ilmiah").asString("Unknown")
        return detailResponse(
            result,
            if (scienceName != "Unknown") findEcoCrop(scienceName) ?: emptyEcoCrop() else emptyEcoCrop()
        )
    }

    fun detail(scientificName: String): Map<String, Any> {
        val plant = findPlant(scientificName)
        return detailResponse(plant, findEcoCrop(scientificName) ?: emptyEcoCrop())
    }

    fun template(): Map<String, Any> {
        val plant = mapper.createObjectNode().also { plant ->
            plant.put("difficulty", "MEDIUM")
            plant.set("plant_care", mapper.createObjectNode())
            plant.set("product_system", mapper.createObjectNode())
        }
        return detailResponse(plant, emptyEcoCrop())
    }

    fun create(payload: JsonNode): Map<String, Any> = save(payload, null)

    fun updateCommon(commonName: String, payload: JsonNode): Map<String, Any> {
        return save(payload, commonName) {
            it.path("common_name").asString() == commonName
        }
    }

    fun update(scientificName: String, payload: JsonNode): Map<String, Any> {
        return save(payload, scientificName)
    }

    fun delete(scientificName: String) {
        val plantEntries = plants()
        val plant = findPlant(scientificName, plantEntries)
        val ecoRows = ecoCrops()
        val remainingPlants = mapper.createArrayNode().also { output ->
            plantEntries.filter { it !== plant }.forEach(output::add)
        }
        val remainingEco = ecoRows.filter { it["ScientificName"]?.asText() != scientificName }
        writeBoth(remainingPlants, remainingEco)
    }

    fun uploadImage(fileName: String, bytes: ByteArray): String {
        val safeName = Path.of(fileName).fileName.toString().replace(Regex("[^A-Za-z0-9._ -]"), "_")
        if (safeName.isBlank()) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "An image filename is required")
        val directory = datasetService.resolve("images")
        Files.createDirectories(directory)
        Files.write(directory.resolve(safeName), bytes)
        return "/api/images/$safeName"
    }

    private fun save(
        payload: JsonNode, originalName: String?,
        filter: (ObjectNode) -> Boolean = { it.path("nama_ilmiah").asString() == originalName }
    ): Map<String, Any> {
        val json = payload.path("json") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "json must be an object")
        val eco = payload.path("ecocrop") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "ecocrop must be an object")
        val scientificName = json.path("nama_ilmiah").asText().trim()
        if (scientificName.isBlank()) throw ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            "Scientific name is required"
        )

        json.put("nama_ilmiah", scientificName)
        eco.put("ScientificName", scientificName)
        val currentPlants = plants()
        val oldPlant = originalName?.let { findPlant(it, currentPlants, filter) }
        if (currentPlants.any { it !== oldPlant && it.path("nama_ilmiah").asText() == scientificName }) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "A plant with this scientific name already exists")
        }
        val updatedPlants = mapper.createArrayNode().also { output ->
            currentPlants.forEach { output.add(if (it === oldPlant) json else it) }
            if (oldPlant == null) output.add(json)
        }
        writePlants(updatedPlants)
        val currentEco = ecoCrops()
        val updatedEco = currentEco.toMutableList()
        val oldIndex =
            originalName?.let { name -> updatedEco.indexOfFirst { it["ScientificName"]?.asString() == name } } ?: -1
        if (oldIndex >= 0) updatedEco[oldIndex] = eco
        else if (updatedEco.none { it["ScientificName"]?.asString() == scientificName }) updatedEco.add(eco)
        else throw ResponseStatusException(HttpStatus.CONFLICT, "EcoCrop already has this scientific name")
        writeEco(updatedEco)
        return detail(scientificName)
    }

    private fun plants(): List<ObjectNode> {
        val root = mapper.readTree(datasetService.resolve(plantsFile).toFile()) as? ArrayNode
            ?: throw IllegalStateException("plants.json must contain an array")
        "Successfully loaded ${root.size()} identified plants!".info()
//        return root.asSequence().map { (it as ObjectNode).deepCopy() }.toList()
        return root.toList().map { (it as ObjectNode).deepCopy() }
    }

    private fun ecoCrops(): List<ObjectNode> {
        val path = datasetService.resolve(ecoCropFile)
        Files.newBufferedReader(path, StandardCharsets.UTF_8).use { reader ->
            CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).build().parse(reader).use { parser ->
                val result = parser.map { record ->
                    mapper.createObjectNode()
                        .also { node -> parser.headerNames.forEach { node.put(it, record.get(it)) } }
                }
                "Successfully loaded ${result.size} ecocrop plants!".info()
                return result
            }
        }
    }

    private fun headers(): List<String> =
        Files.newBufferedReader(datasetService.resolve(ecoCropFile), StandardCharsets.UTF_8).use { reader ->
            CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).build().parse(reader)
                .use { it.headerNames }
        }

    private fun writePlants(plantData: ArrayNode) {
        val jsonPath = datasetService.resolve(plantsFile)
        val jsonTemp = Files.createTempFile(jsonPath.parent, "plants-", ".json")
        try {
            mapper.writerWithDefaultPrettyPrinter().writeValue(jsonTemp.toFile(), plantData)
            Files.move(jsonTemp, jsonPath, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        } finally {
            Files.deleteIfExists(jsonTemp)
        }
    }

    private fun writeEco(ecoData: List<ObjectNode>) {
        val csvPath = datasetService.resolve(ecoCropFile)
        val csvTemp = Files.createTempFile(csvPath.parent, "ecocrop-", ".csv")
        try {
            val headerNames = headers()
            Files.newBufferedWriter(csvTemp, StandardCharsets.UTF_8).use { writer ->
                CSVPrinter(
                    writer,
                    CSVFormat.DEFAULT.builder().setHeader(*headerNames.toTypedArray()).build()
                ).use { printer ->
                    ecoData.forEach { row -> printer.printRecord(headerNames.map { row.path(it).asText("") }) }
                }
            }
            Files.move(csvTemp, csvPath, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        } finally {
            Files.deleteIfExists(csvTemp)
        }
    }

    private fun writeBoth(plantData: ArrayNode, ecoData: List<ObjectNode>) {
        writePlants(plantData)
        writeEco(ecoData)
    }

    private fun findPlant(
        scientificName: String,
        source: List<ObjectNode> = plants(),
        filter: (ObjectNode) -> Boolean = { it.path("nama_ilmiah").asString() == scientificName }
    ): ObjectNode {
        val result = source.firstOrNull { filter(it) }
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
        return result
    }

    fun findPlantByIndex(idx: Int, source: List<ObjectNode> = plants()): ObjectNode {
        return source.getOrNull(idx) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
    }

    private fun findEcoCrop(scientificName: String): ObjectNode? = ecoCrops()
        .firstOrNull { it.path("ScientificName").asText() == scientificName }

    private fun emptyEcoCrop(): ObjectNode =
        mapper.createObjectNode().also { row -> headers().forEach { row.put(it, "") } }

    /**
     * Spring Boot 4 uses Jackson 3 for HTTP responses, while this repository
     * reads its files with Jackson 2 nodes.  Returning those nodes directly
     * makes Jackson 3 serialize their Java bean properties instead of their
     * JSON contents.  Convert them to standard maps at the HTTP boundary.
     */
    private fun detailResponse(plant: ObjectNode, ecocrop: ObjectNode): Map<String, Any> = mapOf(
        "json" to mapper.convertValue(plant, Map::class.java),
        "ecocrop" to mapper.convertValue(ecocrop, Map::class.java)
    )

    private fun summary(plant: ObjectNode) = mapOf(
        "scientificName" to plant.path("nama_ilmiah").asString(),
        "commonName" to plant.path("common_name").asString(null),
        "family" to plant.path("family").asString(null),
        "difficulty" to plant.path("difficulty").asString(null),
        "image" to plant.path("thumbnail").asString(null)
    )
}
