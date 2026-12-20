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
    private val plants: PlantDatabase
) {
    private val mapper: ObjectMapper = jsonMapper {}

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

}
