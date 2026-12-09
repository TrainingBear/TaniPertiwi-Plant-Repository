package com.trbear.tanipertiwi

import org.apache.commons.csv.CSVFormat
import org.apache.commons.csv.CSVPrinter
import org.springframework.stereotype.Service
import tools.jackson.databind.ObjectMapper
import tools.jackson.module.kotlin.jsonMapper
import java.io.StringWriter

@Service
class ContributionExportService(private val contributions: PlantContributionService) {
    private val mapper: ObjectMapper = jsonMapper {}
    private val headers = listOf(
        "id", "plantId", "contributorSubject", "contributorEmail", "status", "baseVersion",
        "proposedRecord", "reviewerSubject", "reviewNote", "submittedAt", "reviewedAt"
    )

    fun json() = contributions.exportRecords()

    fun csv(): ByteArray = StringWriter().use { writer ->
        CSVPrinter(writer, CSVFormat.DEFAULT.builder().setHeader(*headers.toTypedArray()).build()).use { printer ->
            contributions.exportRecords().forEach { row ->
                printer.printRecord(headers.map { key ->
                    val value = row[key]
                    if (key == "proposedRecord") mapper.writeValueAsString(value) else value?.toString().orEmpty()
                })
            }
        }
        writer.toString().toByteArray(Charsets.UTF_8)
    }
}
