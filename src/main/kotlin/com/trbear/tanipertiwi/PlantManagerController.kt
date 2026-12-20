package com.trbear.tanipertiwi

import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.stereotype.Controller
import java.util.UUID
import org.springframework.web.bind.annotation.*

@Controller
class PlantManagerController(
    private val plants: PlantManagerService,
    private val exports: PlantDatabaseExportService
) {
    @GetMapping("/") fun index() = "plant-manager"

    @GetMapping("/me") fun mine() = "admin-review"

    @GetMapping("/api/plants/by-id/{pid}") @ResponseBody
    fun byId(@PathVariable pid: UUID) = plants.detail(pid)

    @GetMapping("/admin") fun admin() = "admin-review"

    @GetMapping("/api/plants") @ResponseBody
    fun list(@RequestParam(required = false) query: String?) = plants.list(query)

    @GetMapping("/api/plants/{scientificName}") @ResponseBody
    fun detail(@PathVariable scientificName: String) = plants.detail(scientificName)

    @GetMapping("/api/plants/common/{commonName}") @ResponseBody
    fun detailByCommon(@PathVariable commonName: String) = plants.detail(commonName,true)

    @GetMapping("/api/plants/template") @ResponseBody
    fun template() = plants.template()

    @GetMapping("/api/plant-database/export.json") @ResponseBody
    fun exportJson() = exports.json()

    @GetMapping("/api/plant-database/export.csv.zip")
    fun exportCsv(): ResponseEntity<ByteArray> = ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=plant-database-csv.zip")
        .contentType(MediaType.parseMediaType("application/zip"))
        .body(exports.csvZip())

}
