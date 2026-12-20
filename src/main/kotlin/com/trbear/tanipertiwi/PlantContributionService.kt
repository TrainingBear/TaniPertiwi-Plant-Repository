package com.trbear.tanipertiwi

import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.ObjectMapper
import tools.jackson.databind.node.ObjectNode
import tools.jackson.module.kotlin.jsonMapper
import java.util.UUID

@Service
class PlantContributionService(
    private val jdbc: JdbcTemplate,
    private val plants: PlantDatabase,
    @org.springframework.beans.factory.annotation.Value("\${tani.legacy-review-enabled:false}") private val reviewEnabled: Boolean
) {
    private val mapper: ObjectMapper = jsonMapper {}

    @Transactional
    fun submit(proposed: ObjectNode, contributor: String, contributorEmail: String?): Map<String, Any?> {
        val plant = proposed.path("json") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "json must be an object")
        val eco = proposed.path("ecocrop") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "ecocrop must be an object")
        if (plant.path("nama_ilmiah").asString("").isBlank()) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Scientific name is required")
        }
        val plantId = plant.path("id").asString("").takeIf(String::isNotBlank)
        val current = plantId?.let(plants::plantById)
        if (plantId != null && current == null) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Plant not found")
        }
        val currentVersion = plantId?.let(plants::plantVersion)
        val baseVersion = plantId?.let {
            plant.path("version").asLong(0).takeIf { version -> version > 0 }
                ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The plant version is missing; reload the record")
        }
        val initialStatus = if (plantId != null && currentVersion != baseVersion) "STALE" else "PENDING"
        val snapshot = mapper.createObjectNode().also { root ->
            root.set("json", plant.deepCopy())
            root.set("ecocrop", eco.deepCopy())
        }
        val id = UUID.randomUUID()
        jdbc.update(
            """INSERT INTO contributions.plant_contribution
               (id, plant_id, contributor_subject, contributor_email, status, base_version, proposed_record)
               VALUES (?::uuid, ?::uuid, ?, ?, ?, ?, ?::jsonb)""",
            id.toString(), plantId, contributor, contributorEmail, initialStatus, baseVersion, mapper.writeValueAsString(snapshot)
        )
        return mapOf("id" to id.toString(), "status" to initialStatus)
    }

    fun queue(): List<Map<String, Any?>> = jdbc.query(
        """SELECT id, plant_id, contributor_subject, contributor_email, status, base_version, proposed_record::text AS proposal,
                  submitted_at::text AS submitted_at
           FROM contributions.plant_contribution WHERE status IN ('PENDING', 'STALE') ORDER BY submitted_at, id"""
    ) { rs, _ ->
        val plantId = rs.getString("plant_id")
        val current = plantId?.let(plants::plantById)
        mapOf(
            "id" to rs.getString("id"),
            "plantId" to plantId,
            "contributor" to rs.getString("contributor_subject"),
            "contributorEmail" to rs.getString("contributor_email"),
            "status" to rs.getString("status"),
            "baseVersion" to rs.getObject("base_version")?.let { (it as Number).toLong() },
            "submittedAt" to rs.getString("submitted_at"),
            "proposedRecord" to mapper.readTree(rs.getString("proposal")),
            "currentRecord" to current,
            "currentEcoCrop" to current?.let(plants::ecoFor)
        )
    }

    fun exportRecords(): List<Map<String, Any?>> = jdbc.query(
        """SELECT id, plant_id, contributor_subject, contributor_email, status, base_version,
                  proposed_record::text AS proposal, reviewer_subject, review_note,
                  submitted_at::text AS submitted_at, reviewed_at::text AS reviewed_at
           FROM contributions.plant_contribution ORDER BY submitted_at, id"""
    ) { rs, _ ->
        mapOf(
            "id" to rs.getString("id"),
            "plantId" to rs.getString("plant_id"),
            "contributorSubject" to rs.getString("contributor_subject"),
            "contributorEmail" to rs.getString("contributor_email"),
            "status" to rs.getString("status"),
            "baseVersion" to rs.getObject("base_version")?.let { (it as Number).toLong() },
            "proposedRecord" to mapper.readTree(rs.getString("proposal")),
            "reviewerSubject" to rs.getString("reviewer_subject"),
            "reviewNote" to rs.getString("review_note"),
            "submittedAt" to rs.getString("submitted_at"),
            "reviewedAt" to rs.getString("reviewed_at")
        )
    }

    @Transactional
    fun review(id: String, approve: Boolean, reviewer: String, note: String? = null): Map<String, Any?> {
        if (approve && !reviewEnabled) throw ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Review is paused during migration")
        val contributionId = try { UUID.fromString(id) } catch (_: IllegalArgumentException) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid contribution id")
        }
        val contribution = jdbc.query(
            """SELECT plant_id, status, base_version, proposed_record::text AS proposal
               FROM contributions.plant_contribution WHERE id=? FOR UPDATE""",
            { rs, _ ->
                val version = rs.getLong("base_version").let { if (rs.wasNull()) null else it }
                ContributionRow(rs.getString("plant_id"), rs.getString("status"), version, rs.getString("proposal"))
            }, contributionId
        ).firstOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Contribution not found")

        if (contribution.status !in setOf("PENDING", "STALE")) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Contribution has already been reviewed")
        }
        if (!approve) {
            jdbc.update(
                "UPDATE contributions.plant_contribution SET status='REJECTED', reviewer_subject=?, review_note=?, reviewed_at=now() WHERE id=?",
                reviewer, note, contributionId
            )
            return mapOf("id" to id, "status" to "REJECTED")
        }

        val current = contribution.plantId?.let(plants::plantForUpdate)
        val currentVersion = contribution.plantId?.let(plants::plantVersion)
        val isStale = (contribution.plantId != null && current == null) || currentVersion != contribution.baseVersion
        if (isStale) {
            jdbc.update("UPDATE contributions.plant_contribution SET status='STALE' WHERE id=?", contributionId)
            return mapOf("id" to id, "status" to "STALE")
        }

        val snapshot = mapper.readTree(contribution.proposal) as ObjectNode
        val plant = snapshot.path("json") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Contribution has no plant record")
        val eco = snapshot.path("ecocrop") as? ObjectNode
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Contribution has no EcoCrop record")
        val saved = try {
            plants.save(plant, eco, current)
        } catch (e: Exception) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Could not apply this contribution", e)
        }
        jdbc.update(
            """UPDATE contributions.plant_contribution SET status='APPROVED', plant_id=?::uuid,
               reviewer_subject=?, review_note=?, reviewed_at=now() WHERE id=?""",
            saved.path("id").asString(), reviewer, note, contributionId
        )
        return mapOf("id" to id, "status" to "APPROVED", "plantId" to saved.path("id").asString())
    }

    private data class ContributionRow(
        val plantId: String?,
        val status: String,
        val baseVersion: Long?,
        val proposal: String
    )
}
