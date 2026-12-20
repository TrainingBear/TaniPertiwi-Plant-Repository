package com.trbear.tanipertiwi

import org.apache.commons.csv.CSVFormat
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.ObjectMapper
import tools.jackson.databind.node.ArrayNode
import tools.jackson.databind.node.ObjectNode
import tools.jackson.module.kotlin.jsonMapper
import java.nio.charset.StandardCharsets

/** One-time, lossless import of the repository's original JSON and CSV datasets. */
@Component
class LegacyPlantDataImporter(
    private val database: PlantDatabase,
    private val datasets: DatasetService,
    private val backfill: ContributionBackfill
) : ApplicationRunner {
    private val mapper: ObjectMapper = jsonMapper {}

    @Transactional
    override fun run(args: ApplicationArguments) {
        backfill.lock()
        val fresh = !database.wasImported("plants.json + EcoCrop_DB.csv")
        if (fresh) importFiles()
        backfill.run(fresh)
    }

    private fun importFiles() {
        val plants = mapper.readTree(datasets.resolve("plants.json").toFile()) as? ArrayNode
            ?: error("plants.json must contain an array")
        plants.forEach { database.importPlant(it as ObjectNode) }

        val csvPath = datasets.resolve("EcoCrop_DB.csv")
        val ecoRows = java.nio.file.Files.newBufferedReader(csvPath, StandardCharsets.UTF_8).use { reader ->
            CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).build().parse(reader).use { parser ->
                parser.map { record ->
                    mapper.createObjectNode().also { row -> parser.headerNames.forEach { row.put(it, record.get(it)) } }
                }
            }
        }
        ecoRows.forEach(database::importEco)
        database.markImported("plants.json + EcoCrop_DB.csv", plants.size() + ecoRows.size)
    }
}
