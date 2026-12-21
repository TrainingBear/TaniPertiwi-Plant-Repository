package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode
import java.util.UUID

@Service
class ContributionReviewService(
    private val jdbc: JdbcTemplate, private val ledger: ContributionLedger,
    private val history: PlantRevisionStore, private val evidence: FieldEvidence
) {
    private fun compare(item: Item,head: Revision?,attempt: JsonNode): MergePreview? {
        if (attempt.path("legacy").asBoolean(false) || head?.ambiguous==true) return null
        val base = if (head==null) null else history.revision(head.plant,attempt.path("baseVersion").asLong())
        if (base?.eco!=head?.eco || base?.ambiguous==true) return null
        val preview = PlantMerge.preview(base?.snapshot ?: PlantFields.template,head?.snapshot ?: PlantFields.template,
            attempt.path("snapshot") as ObjectNode)
        val warnings = mutableListOf<Finding>()
        if (base!=null && head!=null && base.snapshot.at(PlantFields.name)!=head.snapshot.at(PlantFields.name))
            warnings.add(Finding("WARNING",PlantFields.name,"Nama ilmiah telah berubah. Periksa kecocokan semua sumber."))
        if (item.target!=null) {
            val reverted = jdbc.query("""select distinct d->>'path' from plant_data.plant_revision r
                join plant_data.plant_revision t on t.plant_id=r.plant_id and r.version>t.version
                cross join lateral jsonb_array_elements(r.changes) d where t.id=?""",{ r,_ -> r.getString(1) },item.target)
            for (change in preview.changes) if (change.text("path") in reverted)
                warnings.add(Finding("WARNING",change.text("path"),"Nilai sempat berubah setelah revisi yang dipulihkan."))
        }
        return preview.copy(validation=preview.validation+warnings)
    }

    private fun attempts(item: Item) = jdbc.query("""select jsonb_build_object('attempt',attempt,'baseVersion',base_version,
        'message',message,'legacy',legacy,'snapshot',snapshot,'changes',changes,'submittedAt',submitted_at)
        from contributions.contribution_version where contribution_id=? order by attempt""",
        { r,_ -> obj(r.getString(1)) },item.id)

    @Transactional
    fun detail(actor: Actor,id: UUID,admin: Boolean): Map<String,Any?> {
        if (admin) actor.requireAdmin()
        val item = ledger.item(id,actor,true)
        val versions = attempts(item)
        val current = versions.last()
        versions.forEach { version ->
            version.set("references",json.valueToTree(evidence.references(id,version.path("attempt").asInt())))
        }
        val head = item.plant?.let { history.revision(it) }
        val preview = if (item.status=="APPROVED" && item.kind=="CREATE") null else compare(item,head,current)
        val base = if (item.plant!=null && !current.path("legacy").asBoolean() && item.kind!="CREATE")
            history.revision(item.plant,current.path("baseVersion").asLong()) else null
        val mergeStatus = when {
            preview==null -> "BASE_UNAVAILABLE"
            preview.conflicts.isNotEmpty() -> "CONFLICTED"
            head?.id==base?.id -> "UP_TO_DATE"
            else -> "AUTO_MERGEABLE"
        }
        val mine = item.assigned==actor.id
        val token = if (admin && mine && item.status=="IN_REVIEW" && preview?.status=="READY") {
            jdbc.update("delete from contributions.preview where expires_at<=now()")
            jdbc.queryForObject("""insert into contributions.preview(actor,contribution_id,attempt,sequence,head,candidate)
                values (?,?,?,?,?,?::jsonb) returning id""",UUID::class.java,actor.id,id,item.attempt,item.sequence,head?.id,encode(preview.candidate))
        } else null
        val meta = jdbc.queryForMap("""
            select c.title, c.description, r.version as "approvedVersion"
            from contributions.plant_contribution c
            left join plant_data.plant_revision r on r.contribution_id=c.id
            where c.id=?
        """, id)
        val comments = jdbc.query("""select jsonb_build_object('attempt',attempt,'path',path,'message',message,'private',private,
            'author',actor=?,'createdAt',created_at) from contributions.comment where contribution_id=? and (not private or ?)
            order by created_at,id""",{ r,_ -> obj(r.getString(1)) },item.author,id,admin)
        val activity = jdbc.query("""select jsonb_build_object('attempt',attempt,'event',event,'reason',reason,'createdAt',created_at)
            from contributions.activity where contribution_id=? and (not private or ?) order by id""",{ r,_ -> obj(r.getString(1)) },id,admin)
        return meta + mapOf(
            "id" to id,"kind" to item.kind,"plantId" to item.plant,"attempt" to item.attempt,"sequence" to item.sequence,
            "status" to item.status,"mine" to (actor.id==item.author),"assignedToMe" to mine,"quarantine" to item.blocked,
            "mergeStatus" to mergeStatus,"result" to preview?.status,"headVersion" to head?.version,"reviewToken" to token,
            "attempts" to versions,"activity" to activity,"comments" to comments,"references" to current.path("references"),
            "base" to base?.snapshot,"head" to head?.snapshot,"proposed" to current.path("snapshot"),"candidate" to preview?.candidate,
            "changes" to preview?.changes,"conflicts" to preview?.conflicts,"validation" to preview?.validation
        )
    }

    @Transactional
    fun decide(actor: Actor,key: String?,id: UUID,op: String,body: ObjectNode): JsonNode {
        actor.requireAdmin()
        return ledger.once(actor,"$id/$op",key,body) {
            val item = ledger.item(id,actor,true)
            if (item.author==actor.id) fail(403,"SELF_REVIEW","Perlu pengelola lain untuk meninjau.")
            item.checkVersion(body)
            if (op=="claim") {
                item.requireState("PENDING")
                return@once ledger.transition(item,actor,"IN_REVIEW","CLAIM",assigned=actor.id)
            }
            item.requireState("IN_REVIEW")
            if (op=="reassign" && item.assigned!=actor.id)
                return@once ledger.transition(item,actor,"IN_REVIEW","REASSIGN",body.requiredText("note"),actor.id)
            if (item.assigned!=actor.id) fail(403,"NOT_ASSIGNED","Ambil alih peninjauan dengan alasan.")
            if (op=="release") return@once ledger.transition(item,actor,"PENDING","RELEASE")
            val head = item.plant?.let { history.lock(it) }
            val preview = compare(item,head,attempts(item).last())
            val status = when(op) {
                "approve" -> "APPROVED"
                "request-changes" -> "CHANGES_REQUESTED"
                "reject" -> "REJECTED"
                else -> fail(409,"INVALID_STATE","Tindakan tidak tersedia.")
            }
            val approving = status=="APPROVED"
            if (approving) {
                if (preview==null) fail(409,"BASE_UNAVAILABLE","Ajukan ulang dari versi terbaru.")
                checkApproval(item,actor,body,head,preview)
            }
            val note = if (!approving || preview?.validation?.any { it.level=="WARNING" }==true)
                body.requiredText("note") else body.text("note").take(2000)
            var plant = item.plant
            if (approving) {
                checkNotNull(preview)
                val decisions = evidence.decisions(preview.changes,evidence.references(id,item.attempt),body.path("fields"))
                plant = history.publish(item,actor,head,preview,decisions,note)
            }
            jdbc.update("""insert into contributions.review(contribution_id,attempt,actor,decision,reason,observed_head,validation,fields)
                values (?,?,?,?,?,?,?::jsonb,?::jsonb)""",id,item.attempt,actor.id,status,note,head?.id,
                encode(preview?.validation),if (approving) encode(body.path("fields")) else "[]")
            val result = ledger.transition(item,actor,status,status,note,plant=plant)
            if (approving) {
                ledger.event(id,item.attempt,actor,"MERGE")
                val revision = history.revision(plant!!)
                result + mapOf("revisionId" to revision.id,"version" to revision.version)
            } else result
        }
    }

    private fun checkApproval(item: Item,actor: Actor,body: JsonNode,head: Revision?,preview: MergePreview) {
        val version = body.path("expectedHeadVersion").takeIf { it.isIntegralNumber }?.asLong()
        if (version!=head?.version) fail(409,"HEAD_CHANGED","Tanaman berubah. Periksa perbandingan terbaru.")
        if (preview.status!="READY") fail(409,preview.status,"Perubahan belum dapat diterbitkan.",
            mapOf("conflicts" to preview.conflicts,"headVersion" to head?.version,"validation" to preview.validation))
        if (jdbc.queryForObject("""select count(*) from contributions.preview where id::text=? and actor=? and contribution_id=?
            and attempt=? and sequence=? and head is not distinct from ? and candidate=?::jsonb and expires_at>clock_timestamp()""",
            Int::class.java,body.text("reviewToken"),actor.id,item.id,item.attempt,item.sequence,head?.id,encode(preview.candidate))!=1)
            fail(409,"PREVIEW_EXPIRED","Muat ulang dan periksa perubahan sebelum menyetujui.")
    }
}
