package com.trbear.tanipertiwi

import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.security.core.Authentication
import org.springframework.web.bind.annotation.*
import tools.jackson.databind.node.ObjectNode
import java.util.UUID

@RestController
class ContributionController(
    private val ledger: ContributionLedger,private val contributions: PlantContributionService,
    private val review: ContributionReviewService,private val queue: ContributionQueue,
    private val exports: ContributionExportService
) {
    @PostMapping("/api/contributions")
    @ResponseStatus(org.springframework.http.HttpStatus.CREATED)
    fun submit(authentication: Authentication,@RequestHeader("Idempotency-Key",required=false) key: String?,
               @RequestBody body: ObjectNode) = contributions.submit(ledger.actor(authentication),key,body)

    @GetMapping("/api/me/contributions")
    fun mine(authentication: Authentication,@RequestParam params: Map<String,String>) =
        queue.list(ledger.actor(authentication),params,false)

    @GetMapping("/api/admin/contributions")
    fun queue(authentication: Authentication,@RequestParam params: Map<String,String>) =
        queue.list(ledger.actor(authentication),params,true)

    @GetMapping("/api/contributions/{id}")
    fun detail(authentication: Authentication,@PathVariable id: UUID) = review.detail(ledger.actor(authentication),id,false)

    @GetMapping("/api/admin/contributions/{id}/diff")
    fun diff(authentication: Authentication,@PathVariable id: UUID) = review.detail(ledger.actor(authentication),id,true)

    @PostMapping("/api/contributions/{id}/{op:comments|withdraw|resubmit}")
    fun author(authentication: Authentication,@PathVariable id: UUID,@PathVariable op: String,
               @RequestHeader("Idempotency-Key",required=false) key: String?,@RequestBody body: ObjectNode) =
        contributions.author(ledger.actor(authentication),key,id,op,body)

    @PostMapping("/api/admin/contributions/{id}/{op:claim|release|reassign|request-changes|approve|reject}")
    fun decide(authentication: Authentication,@PathVariable id: UUID,@PathVariable op: String,
               @RequestHeader("Idempotency-Key",required=false) key: String?,@RequestParam params: Map<String,String>,
               @RequestBody(required=false) data: ObjectNode?): Any {
        if ("approveStale" in params || data?.has("approveStale")==true)
            fail(409,"CLIENT_REFRESH_REQUIRED","Persetujuan paksa dinonaktifkan. Muat ulang halaman.")
        return review.decide(ledger.actor(authentication),key,id,op,data ?: json.createObjectNode())
    }

    @PostMapping("/api/admin/plants/{pid}/reverts")
    @ResponseStatus(org.springframework.http.HttpStatus.CREATED)
    fun revert(authentication: Authentication,@PathVariable pid: UUID,
               @RequestHeader("Idempotency-Key",required=false) key: String?,@RequestBody body: ObjectNode) =
        contributions.revert(ledger.actor(authentication),key,pid,body)

    @GetMapping("/api/admin/contributions/export.json")
    fun exportJson(authentication: Authentication) = exports.json(ledger.actor(authentication))

    @GetMapping("/api/admin/contributions/export.csv")
    fun exportCsv(authentication: Authentication): ResponseEntity<ByteArray> = ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=plant-contributions.csv")
        .contentType(MediaType.parseMediaType("text/csv"))
        .body(exports.csv(ledger.actor(authentication)))
}
