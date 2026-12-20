package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode
import java.util.UUID

@Repository
class FieldEvidence(private val jdbc: JdbcTemplate) {
    private val origins = setOf("FAO_ECOCROP","RESEARCH","GOVERNMENT","EXTENSION","FIELD_OBSERVATION","AI_GENERATED","COMMUNITY","UNKNOWN")
    private val supported = origins - setOf("AI_GENERATED","UNKNOWN","COMMUNITY")

    fun save(id: UUID,attempt: Int,paths: Set<String>,refs: JsonNode) {
        if (!refs.isMissingNode && (!refs.isArray || refs.size()>40)) invalid("/references","Maksimal 40 sumber.")
        val covered = mutableSetOf<String>()
        for (ref in refs) {
            val fields = ref.path("fieldPaths")
            val kind = ref.text("kind")
            if (kind !in origins || !fields.isArray || fields.size() !in 1..100 || fields.any { it.asString("") !in paths })
                invalid("/references","Pilih sumber dan kolom yang diubah.")
            val url = ref.text("url").takeIf { it.isNotBlank() }
            if (url!=null && (url.length>2048 || !PlantFields.safeUrl(url))) invalid("/references/url","Periksa alamat sumber.")
            val title = ref.requiredText("title",300)
            val locator = ref.requiredText("locator",500)
            val context = ref.requiredText("context")
            val publisher = ref.text("publisher")
            val notes = ref.text("privateNotes")
            val year = ref.path("year").takeUnless { it.isMissingNode || it.isNull }?.asInt(0)
            if (publisher.length>300 || notes.length>2000 || year!=null && year !in 1..2100) invalid("/references","Periksa metadata sumber.")
            if (kind=="FIELD_OBSERVATION") ref.requiredText("method")
            if (fields.any { it.asString() in PlantFields.images }) {
                ref.requiredText("creator")
                ref.requiredText("permission")
            }
            if (kind in supported) fields.forEach { covered.add(it.asString()) }
            val citation = mapOf("title" to title,"publisher" to publisher,"year" to year,"locator" to locator,"kind" to kind,
                "creator" to ref.text("creator"))
            val privateContext = encode(mapOf("context" to context,"permission" to ref.text("permission"),"method" to ref.text("method")))
            jdbc.update("""insert into contributions.reference(contribution_id,attempt,kind,title,publisher,year,url,locator,
                context,private_notes,field_paths,citation) values (?,?,?,?,?,?,?,?,?,?,?::jsonb,?::jsonb)""",
                id,attempt,kind,title,publisher,year,url,locator,privateContext,notes,encode(fields),encode(citation))
        }
        (paths - PlantFields.editorial - covered).firstOrNull()?.let { invalid(it,"Cantumkan sumber pendukung, lokasi dan konteks.") }
    }

    fun references(id: UUID,attempt: Int) = jdbc.query("""select citation || jsonb_build_object('id',id,'fieldPaths',field_paths,
        'url',url,'privateNotes',private_notes) || context::jsonb from contributions.reference
        where contribution_id=? and attempt=? order by id""",{ r,_ -> obj(r.getString(1)) },id,attempt)

    fun decisions(changes: List<ObjectNode>,refs: List<ObjectNode>,fields: JsonNode): Map<String,ObjectNode> {
        val paths = changes.map { it.text("path") }.toSet() - PlantFields.derived
        if (!fields.isArray || fields.size()!=paths.size || fields.toList().map { it.text("path") }.toSet()!=paths)
            invalid("/fields","Beri keputusan untuk setiap perubahan yang akan diterbitkan.")
        return fields.associate { field ->
            val path = field.text("path")
            val ids = field.path("evidenceIds")
            val matching = refs.filter { ref -> ref.path("fieldPaths").any { it.asString()==path } }
            if (!ids.isMissingNode && (!ids.isArray || ids.size()>40 || ids.any { id -> matching.none { it.path("id")==id } }))
                invalid(path,"Pilih bukti untuk kolom ini.")
            val source = matching.firstOrNull { ref -> ref.text("kind") in supported && ids.any { it==ref.path("id") } }
            val decision = field.text("decision")
            if (decision=="VERIFIED" && (source==null || path in PlantFields.editorial) ||
                decision!="VERIFIED" && (path !in PlantFields.editorial || decision !in setOf("UNVERIFIED","REVIEWED","DISPUTED","NEEDS_REVIEW")))
                invalid(path,"Periksa bukti dan keputusan verifikasi.")
            val origin = if (matching.any { it.text("kind")=="AI_GENERATED" }) "AI_GENERATED" else source?.text("kind") ?: "COMMUNITY"
            path to json.createObjectNode().put("origin",origin).put("decision",decision)
                .set("evidenceIds",if (ids.isArray) ids else json.createArrayNode())
        }
    }
}
