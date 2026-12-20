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
    @PostMapping("/api/contributions")
    fun submit(@RequestBody proposal: JsonNode, authentication: Authentication): ResponseEntity<Map<String, Any?>> {
        val principal = authentication.principal as OAuth2User
        val result = contributions.submit(
            proposal as? ObjectNode ?: throw org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST, "Contribution must be an object"),
            principal.name,
            principal.attributes["email"] as? String
        )
        return ResponseEntity.status(HttpStatus.CREATED).body(result)
    }

    @GetMapping("/api/admin/contributions")
    fun queue() = contributions.queue()

    @GetMapping("/api/admin/contributions/export.json")
    fun exportJson() = exports.json()

    @GetMapping("/api/admin/contributions/export.csv")
    fun exportCsv(): ResponseEntity<ByteArray> = ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=plant-contributions.csv")
        .contentType(MediaType.parseMediaType("text/csv"))
        .body(exports.csv())

    @PostMapping("/api/admin/contributions/{id}/approve")
    fun approve(
        @PathVariable id: String,
        authentication: Authentication,
        @RequestParam(required = false) approveStale: String?,
        @RequestBody(required = false) body: ReviewRequest?
    ): ResponseEntity<Map<String, Any?>> {
        if (approveStale != null || body?.approveStale != null) return ResponseEntity.status(409).body(mapOf("code" to "CLIENT_REFRESH_REQUIRED"))
        val result = contributions.review(id, true, authentication.name, body?.note)
        return ResponseEntity.status(if (result["status"] == "STALE") HttpStatus.CONFLICT else HttpStatus.OK).body(result)
    }

    @PostMapping("/api/admin/contributions/{id}/reject")
    fun reject(
        @PathVariable id: String,
        authentication: Authentication,
        @RequestBody(required = false) body: ReviewRequest?
    ) = contributions.review(id, false, authentication.name, body?.note)
}

data class ReviewRequest(val note: String? = null, val approveStale: Boolean? = null)
