package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.Authentication
import org.springframework.security.oauth2.core.user.OAuth2User
import org.springframework.stereotype.Repository
import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode
import java.security.MessageDigest
import java.util.UUID

data class Actor(val id: UUID, val subject: String, val email: String?, val admin: Boolean) {
    fun requireAdmin() {
        if (!admin) fail(403,"FORBIDDEN","Akses khusus pengelola.")
    }
}

data class Item(val id: UUID, val plant: UUID?, val kind: String?, val author: UUID?, val assigned: UUID?,
                val status: String, val attempt: Int, val sequence: Long, val blocked: String?, val target: UUID?) {
    fun checkVersion(body: JsonNode) {
        if (!body.path("attempt").isIntegralNumber || !body.path("sequence").isIntegralNumber ||
            body.path("attempt").asInt(-1)!=attempt || body.path("sequence").asLong(-1)!=sequence)
            fail(409,"STALE_VIEW","Usulan berubah. Muat ulang sebelum melanjutkan.")
    }
    fun requireState(vararg allowed: String) {
        if (blocked!=null || status !in allowed) fail(409,"INVALID_STATE","Status usulan tidak mengizinkan tindakan ini.")
    }
}

fun JsonNode.requiredText(key: String, max: Int=2000): String {
    val value = text(key).trim()
    if (!path(key).isString || value.isBlank() || value.length>max || '\u0000' in value)
        invalid("/$key","Isi $key hingga $max karakter.")
    return value
}

internal fun digest(bytes: ByteArray) = java.util.HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes))

@Repository
class ContributionLedger(private val jdbc: JdbcTemplate) {
    fun actor(auth: Authentication): Actor {
        val user = auth.principal as OAuth2User
        val subject = user.attributes["sub"] as? String ?: fail(403,"FORBIDDEN","Identitas akun tidak tersedia.")
        val id = jdbc.queryForList("select id from contributions.user_profile where provider='google' and subject=?",UUID::class.java,subject)
            .firstOrNull() ?: jdbc.queryForObject("""insert into contributions.user_profile(provider,subject) values ('google',?)
                on conflict(provider,subject) do update set subject=excluded.subject returning id""",UUID::class.java,subject)!!
        return Actor(id,subject,user.attributes["email"] as? String,auth.authorities.any { it.authority=="ROLE_ADMIN" })
    }

    fun once(actor: Actor,operation: String,key: String?,body: JsonNode,run: ()->Any): JsonNode {
        if (key.isNullOrBlank() || key.length>120) fail(400,"KEY_REQUIRED","Sertakan Idempotency-Key.")
        val hash = digest(encode(body).toByteArray())
        val inserted = jdbc.update("""insert into contributions.command_receipt(actor,operation,request_key,digest)
            values (?,?,?,?) on conflict do nothing""",actor.id,operation,key,hash)
        if (inserted==0) {
            return jdbc.query("""select result from contributions.command_receipt where actor=? and operation=? and request_key=? and digest=?""",
                { r,_ -> json.readTree(r.getString(1)) },actor.id,operation,key,hash).firstOrNull()
                ?: fail(409,"KEY_REUSED","Gunakan kunci baru untuk perubahan lain.")
        }
        val result = encode(run())
        jdbc.update("update contributions.command_receipt set result=?::jsonb where actor=? and operation=? and request_key=?",
            result,actor.id,operation,key)
        return json.readTree(result)
    }

    fun item(id: UUID,actor: Actor,lock: Boolean=false): Item {
        val row = jdbc.query("""select id,plant_id,kind,author_id,assigned_to,status,current_attempt,sequence,quarantine,revert_target
            from contributions.plant_contribution where id=? ${if(lock) "for update" else ""}""", { r,_ ->
            fun uuid(k: String) = r.getObject(k,UUID::class.java)
            Item(id,uuid("plant_id"),r.getString("kind"),uuid("author_id"),uuid("assigned_to"),r.getString("status"),
                r.getInt("current_attempt"),r.getLong("sequence"),r.getString("quarantine"),uuid("revert_target"))
        },id).firstOrNull()
        return row?.takeIf { actor.admin || it.author==actor.id } ?: fail(404,"NOT_FOUND","Usulan tidak ditemukan.")
    }

    fun event(id: UUID,attempt: Int,actor: Actor,type: String,reason: String?=null,private: Boolean=false) {
        jdbc.update("""insert into contributions.activity(contribution_id,attempt,actor,event,reason,private)
            values (?,?,?,?,?,?)""",id,attempt,actor.id,type,reason,private)
    }

    fun transition(item: Item,actor: Actor,status: String,event: String,reason: String?=null,assigned: UUID?=null,
                   attempt: Int=item.attempt, plant: UUID?=item.plant): Map<String,Any?> {
        val decision = status in setOf("APPROVED","REJECTED","CHANGES_REQUESTED") && event!="COMMENT"
        jdbc.update("""update contributions.plant_contribution set status=?,sequence=sequence+1,assigned_to=?,
            updated_at=clock_timestamp(),current_attempt=?,plant_id=?,
            reviewer_subject=case when ? then ? else reviewer_subject end,
            review_note=case when ? then ? else review_note end,reviewed_at=case when ? then now() else reviewed_at end
            where id=?""",status,assigned,attempt,plant,decision,actor.subject,decision,reason,decision,item.id)
        event(item.id,attempt,actor,event,reason)
        return mapOf("id" to item.id,"status" to status,"attempt" to attempt,"sequence" to item.sequence+1,"plantId" to plant)
    }
}
