package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode
import java.util.UUID

@Service
class PlantContributionService(
    private val jdbc: JdbcTemplate, private val ledger: ContributionLedger, private val history: PlantRevisionStore,
    private val evidence: FieldEvidence, private val images: ContributionImages
) {
    @Transactional
    fun submit(actor: Actor,key: String?,body: ObjectNode): JsonNode {
        if ((body.has("json") || body.has("ecocrop")) && !body.has("dirtyPaths")) refresh()
        return ledger.once(actor,"submit",key,body) { submitNew(actor,body.deepCopy()) }
    }

    private fun submitNew(actor: Actor,body: ObjectNode): Map<String,Any?> {
        if (body.has("json")) {
            if (!body.has("kind")) body.put("kind","UPDATE")
            if (!body.has("plantId")) body.set("plantId",body.at("/json/id"))
            if (!body.has("baseVersion")) body.set("baseVersion",body.at("/json/version"))
        }
        val kind = body.text("kind")
        if (kind !in setOf("CREATE","UPDATE")) invalid("/kind","Pilih CREATE atau UPDATE.")
        val plant = if (kind=="UPDATE") body.uuid("plantId") else null
        return record(actor,body,kind,plant)
    }

    @Transactional
    fun author(actor: Actor,key: String?,id: UUID,op: String,body: ObjectNode) =
        ledger.once(actor,"$id/$op",key,body) {
            val item = ledger.item(id,actor,true)
            if (op=="comments") {
                comment(actor,item,body)
            } else {
                if (item.author!=actor.id) fail(403,"NOT_OWNER","Hanya penulis yang dapat melanjutkan.")
                item.checkVersion(body)
                if (op=="withdraw") {
                    item.requireState("PENDING","IN_REVIEW","CHANGES_REQUESTED")
                    ledger.transition(item,actor,"WITHDRAWN","WITHDRAWN")
                } else {
                    item.requireState("CHANGES_REQUESTED")
                    record(actor,body,item.kind!!,item.plant,item,item.target)
                }
            }
        }

    private fun comment(actor: Actor,item: Item,body: JsonNode): Map<String,Any> {
        item.requireState("PENDING","IN_REVIEW","CHANGES_REQUESTED")
        val attempt = body.path("attempt").asInt(-1)
        val path = body.text("path").takeIf(String::isNotBlank)
        val message = body.requiredText("message")
        val private = body.path("private").asBoolean(false)
        if (private) actor.requireAdmin()
        if (!body.path("attempt").isIntegralNumber || attempt!=item.attempt)
            fail(409,"STALE_VIEW","Buka percobaan terbaru.")
        if (path!=null && jdbc.queryForObject("""select count(*) from contributions.contribution_version
            where contribution_id=? and attempt=? and changes @> jsonb_build_array(jsonb_build_object('path',?::text))""",
                Int::class.java,item.id,attempt,path)!=1) invalid(path,"Pilih kolom yang berubah.")
        jdbc.update("insert into contributions.comment(contribution_id,attempt,actor,message,path,private) values (?,?,?,?,?,?)",
            item.id,attempt,actor.id,message,path,private)
        ledger.event(item.id,attempt,actor,"COMMENT",private=private)
        jdbc.update("update contributions.plant_contribution set updated_at=clock_timestamp() where id=?",item.id)
        return mapOf("id" to item.id,"attempt" to attempt)
    }

    private fun refresh(): Nothing = fail(409,"CLIENT_REFRESH_REQUIRED","Muat ulang editor untuk memilih perubahan.")

    private fun operations(body: ObjectNode,base: ObjectNode): JsonNode {
        if (!body.has("json") && !body.has("ecocrop")) return body.path("operations")
        if (!body.path("dirtyPaths").isArray || body.has("operations") || !body.has("baseVersion")) refresh()
        if (body.at("/json/id")!=base.at("/json/id") || body.at("/json/version")!=base.at("/json/version")) refresh()
        val suppliedName = body.at(PlantFields.derived)
        val intendedName = if (body.path("dirtyPaths").any { it.asString("")==PlantFields.name })
            body.at(PlantFields.name) else base.at(PlantFields.name)
        if (!suppliedName.isMissingNode && suppliedName!=intendedName)
            invalid(PlantFields.derived,"Nama ilmiah EcoCrop harus sesuai dengan nama tanaman.")
        return json.createArrayNode().also { list ->
            body.path("dirtyPaths").forEach {
                val path = it.asString("")
                if (path !in PlantFields.paths || body.at(path).isMissingNode) refresh()
                list.add(json.createObjectNode().put("op","SET").put("path",path).set("value",body.at(path)))
            }
        }
    }

    private fun record(actor: Actor,body: ObjectNode,kind: String,plant: UUID?,prior: Item?=null,target: UUID?=null): Map<String,Any?> {
        val allowed = setOf("kind","title","description","baseVersion","plantId","operations","references","attempt","sequence",
            "json","ecocrop","dirtyPaths","confirmSpecies")
        if (body.properties().any { it.key !in allowed } || (body.has("kind") && kind!=body.text("kind")))
            invalid("/","Metadata usulan tidak sesuai.")
        if (kind=="CREATE" && (body.has("baseVersion") || body.has("plantId")) ||
            plant!=null && plant.toString()!=body.text("plantId")) invalid("/plantId","Sasaran tidak sesuai.")
        if (plant!=null && !body.path("baseVersion").isIntegralNumber) invalid("/baseVersion","Versi dasar wajib berupa bilangan bulat.")
        val base = plant?.let { history.revision(it,body.path("baseVersion").asLong(-1)) }
        if (base!=null) {
            val head = history.lock(plant)
            if (prior!=null && base.id!=head.id) fail(409,"HEAD_CHANGED","Gunakan versi terbaru.")
            if (base.ambiguous || base.eco!=head.eco) fail(409,"SOURCE_MISMATCH","Periksa pemetaan EcoCrop.")
        }
        val title = body.requiredText("title",180)
        val description = body.requiredText("description")
        val source = base?.snapshot ?: PlantFields.template
        val proposed = PlantFields.propose(source,operations(body,source))
        val changes = PlantFields.diff(source,proposed)
        val paths = changes.map { it.text("path") }.toSet() - PlantFields.derived
        for (path in paths.intersect(PlantFields.images)) images.check(proposed.at(path).asString(""),actor.id)
        if (prior?.target!=null) {
            val original = jdbc.queryForObject("""select changes from contributions.contribution_version
                where contribution_id=? and attempt=1""",String::class.java,prior.id)!!
            val inverse = json.readTree(original)
            for (change in changes) {
                val old = inverse.firstOrNull { it.path("path")==change.path("path") }
                if (old==null || old.path("value")!=change.path("value") || old.path("before")!=change.path("before"))
                    invalid(change.text("path"),"Perubahan baru memerlukan usulan pemulihan baru.")
            }
        }
        if (base!=null && PlantFields.name in paths && !(body.path("confirmSpecies").isBoolean && body.path("confirmSpecies").asBoolean()))
            invalid(PlantFields.name,"Pastikan spesies dan sumber tetap sama.")
        PlantValidation.check(proposed,paths).firstOrNull { it.level=="ERROR" }?.let { invalid(it.path,it.message) }
        val id = prior?.id ?: UUID.randomUUID()
        val attempt = (prior?.attempt ?: 0)+1
        if (prior==null) jdbc.update("""insert into contributions.plant_contribution
            (id,plant_id,contributor_subject,contributor_email,author_id,kind,title,description,current_attempt,base_version,proposed_record,revert_target)
            values (?,?,?,?,?,?,?,?,1,?,?::jsonb,?)""",id,plant,actor.subject,actor.email,actor.id,kind,title,description,
            base?.version,encode(proposed),target)
        jdbc.update("""insert into contributions.contribution_version
            (contribution_id,attempt,plant_id,base_revision_id,base_version,snapshot,changes,message)
            values (?,?,?,?,?,?::jsonb,?::jsonb,?)""",id,attempt,plant,base?.id,base?.version,encode(proposed),encode(changes),description)
        evidence.save(id,attempt,paths,body.path("references"))
        if (prior!=null) {
            jdbc.update("update contributions.plant_contribution set title=?,description=?,quarantine=null where id=?",title,description,id)
            return ledger.transition(prior,actor,"PENDING","RESUBMIT",attempt=attempt)
        }
        ledger.event(id,attempt,actor,"SUBMIT")
        return mapOf("id" to id,"status" to "PENDING","attempt" to 1,"sequence" to 1,"plantId" to plant)
    }

    @Transactional
    fun revert(actor: Actor,key: String?,plant: UUID,body: ObjectNode): JsonNode {
        actor.requireAdmin()
        return ledger.once(actor,"$plant/revert",key,body) {
            val head = history.lock(plant)
            if (!body.path("expectedHeadVersion").isIntegralNumber || head.version!=body.path("expectedHeadVersion").asLong(-1))
                fail(409,"HEAD_CHANGED","Muat ulang riwayat.")
            if (!body.path("version").isIntegralNumber) invalid("/version","Pilih nomor revisi.")
            val target = history.revision(plant,body.path("version").asLong(-1))
            if (target.parent==null || target.eco!=head.eco) invalid("/version","Revisi ini tidak dapat dipulihkan otomatis.")
            val paths = body.path("paths")
            if (!paths.isArray || paths.size() !in 1..100 || paths.toList().distinct().size!=paths.size())
                invalid("/paths","Pilih setiap kolom satu kali.")
            val inverse = target.snapshot.deepCopy()
            for (path in paths.toList().map { it.asString("") }.toSet()) {
                val change = target.changes.firstOrNull { it.text("path")==path && path in PlantFields.paths }
                    ?: invalid(path,"Pilih perubahan dari revisi tersebut.")
                PlantFields.write(inverse,path,change.path("before"))
            }
            val preview = PlantMerge.preview(target.snapshot,head.snapshot,inverse)
            if (preview.status!="READY") fail(409,preview.status,"Periksa perubahan setelah revisi ini.",
                mapOf("conflicts" to preview.conflicts,"validation" to preview.validation))
            val ops = preview.changes.map { it.deepCopy().also { op -> op.remove("before") } }
            val data = json.createObjectNode().put("plantId",plant.toString()).put("baseVersion",head.version)
                .put("title","Pulihkan pilihan dari v${target.version}").put("description",body.requiredText("reason"))
                .put("confirmSpecies",body.path("confirmSpecies").asBoolean(false))
                .set("references",body.path("references")).set("operations",json.valueToTree(ops))
            record(actor,data,"REVERT",plant,target=target.id)
        }
    }
}
