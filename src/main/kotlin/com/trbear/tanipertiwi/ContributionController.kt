package com.trbear.tanipertiwi

import org.springframework.http.HttpStatus
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.Authentication
import org.springframework.security.oauth2.core.user.OAuth2User
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode

@RestController
class ContributionController(
    private val contributions: PlantContributionService,
    private val exports: ContributionExportService
) {
    @GetMapping("/api/admin/contributions")
    fun queue() = contributions.queue()

    @GetMapping("/api/admin/contributions/export.json")
    fun exportJson() = exports.json()

    @GetMapping("/api/admin/contributions/export.csv")
    fun exportCsv(): ResponseEntity<ByteArray> = ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=plant-contributions.csv")
        .contentType(MediaType.parseMediaType("text/csv"))
        .body(exports.csv())

}
