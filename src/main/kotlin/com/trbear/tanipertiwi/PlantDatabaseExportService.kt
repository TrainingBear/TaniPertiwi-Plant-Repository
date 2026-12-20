package com.trbear.tanipertiwi

import org.apache.commons.csv.CSVFormat
import org.apache.commons.csv.CSVPrinter
import org.springframework.stereotype.Service
import tools.jackson.databind.ObjectMapper
import tools.jackson.module.kotlin.jsonMapper
import java.io.ByteArrayOutputStream
import java.io.StringWriter
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

@Service
@org.springframework.transaction.annotation.Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
class PlantDatabaseExportService(private val database: PlantDatabase) {
    private val mapper: ObjectMapper = jsonMapper {}

    fun json(): Map<String, Any> = mapOf(
        "plants" to database.publicPlants(),
        "ecocrop" to database.publicEcoCrop()
    )

    fun csvZip(): ByteArray {
        val plants = database.publicPlants()
        val ecoRows = database.publicEcoCrop()
        val plantCsv = csv(
            listOf("id", "scientific_name", "common_names", "care", "product_system", "record_json"),
            plants.map { plant -> listOf(
                plant.path("id").asString(""),
                plant.path("nama_ilmiah").asString(""),
                plant.path("common_names").asString(""),
                mapper.writeValueAsString(plant.path("plant_care")),
                mapper.writeValueAsString(plant.path("product_system")),
                mapper.writeValueAsString(plant)
            ) }
        )
        val ecoCsv = csv(
            PlantDatabase.ECO_HEADERS,
            ecoRows.map { row -> PlantDatabase.ECO_HEADERS.map { row.path(it).asString("") } }
        )
        return ByteArrayOutputStream().use { bytes ->
            ZipOutputStream(bytes).use { zip ->
                zip.putNextEntry(ZipEntry("plants.csv")); zip.write(plantCsv.toByteArray(Charsets.UTF_8)); zip.closeEntry()
                zip.putNextEntry(ZipEntry("ecocrop.csv")); zip.write(ecoCsv.toByteArray(Charsets.UTF_8)); zip.closeEntry()
            }
            bytes.toByteArray()
        }
    }

    private fun csv(headers: List<String>, rows: List<List<String>>): String = StringWriter().use { writer ->
        CSVPrinter(writer, CSVFormat.DEFAULT.builder().setHeader(*headers.toTypedArray()).build()).use { printer ->
            rows.forEach { printer.printRecord(it.map(::safeCell)) }
        }
        writer.toString()
    }
}
