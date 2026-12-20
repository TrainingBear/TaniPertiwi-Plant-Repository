package com.trbear.tanipertiwi

import org.apache.commons.csv.CSVFormat
import org.apache.commons.csv.CSVPrinter
import org.springframework.stereotype.Service
import tools.jackson.databind.node.ObjectNode
import org.springframework.jdbc.core.JdbcTemplate
import java.io.StringWriter

@Service
class ContributionExportService(private val jdbc: JdbcTemplate) {
    private val headers = listOf(
        "id", "plantId", "contributorSubject", "contributorEmail", "status", "baseVersion",
        "proposedRecord", "reviewerSubject", "reviewNote", "submittedAt", "reviewedAt", "attempts", "reviews", "references", "comments", "activity", "revisionId", "title", "description", "kind", "quarantine", "revertTarget"
    )

    fun json(actor: Actor): List<ObjectNode> {
        actor.requireAdmin()
        return jdbc.query("""select jsonb_build_object('id',c.id,'plantId',plant_id,'status',status,'baseVersion',base_version,
        'title',title,'description',description,'kind',kind,'quarantine',quarantine,'revertTarget',revert_target,
        'contributorSubject',contributor_subject,'contributorEmail',contributor_email,'proposedRecord',proposed_record,
        'reviewerSubject',reviewer_subject,'reviewNote',review_note,'submittedAt',submitted_at,'reviewedAt',reviewed_at,
        'attempts',(select jsonb_agg(v order by attempt) from contributions.contribution_version v where contribution_id=c.id),
        'reviews',(select jsonb_agg(r order by created_at) from contributions.review r where contribution_id=c.id),
        'references',(select jsonb_agg(f) from contributions.reference f where contribution_id=c.id),
        'comments',(select jsonb_agg(m) from contributions.comment m where contribution_id=c.id),
        'activity',(select jsonb_agg(a order by a.id) from contributions.activity a where contribution_id=c.id),
        'revisionId',(select id from plant_data.plant_revision where contribution_id=c.id))
        from contributions.plant_contribution c order by submitted_at,id""") { r,_ -> obj(r.getString(1)) }

    }

    fun csv(actor: Actor): ByteArray = StringWriter().use { writer ->
        CSVPrinter(writer, CSVFormat.DEFAULT.builder().setHeader(*headers.toTypedArray()).build()).use { printer ->
            json(actor).forEach { row ->
                printer.printRecord(headers.map { key ->
                    val value = row.path(key)
                    safeCell(if (value.isContainer) encode(value) else value.asString(""))
                })
            }
        }
        writer.toString().toByteArray(Charsets.UTF_8)
    }
}


internal fun safeCell(value: String): String =
    if (value.trimStart().firstOrNull() in listOf('=', '+', '-', '@') && value.toBigDecimalOrNull()==null) "'$value" else value
