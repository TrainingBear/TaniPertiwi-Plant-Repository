package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository

@Repository
class ContributionQueue(private val jdbc: JdbcTemplate) {
    fun list(actor: Actor,params: Map<String,String>,admin: Boolean): Map<String,Any?> {
        if (admin) actor.requireAdmin()
        val conditions = mutableListOf("true")
        val args = mutableListOf<Any>()
        fun filter(sql: String,value: Any?) {
            if (value!=null && value!="") {
                conditions.add(sql)
                args.add(value)
            }
        }
        if (!admin) filter("author_id=?",actor.id)
        if (admin && params["status"].isNullOrBlank()) conditions.add("status in ('PENDING','IN_REVIEW','CHANGES_REQUESTED')")
        else if (params["status"]!="ALL") filter("status=?",params["status"])
        filter("plant_id::text=?",params["plant"])
        filter("author_id::text=?",params["author"])
        filter("kind=?",params["category"])
        filter("gap=?",params["evidenceGap"]?.toBooleanStrict())
        filter("conflicted=?",params["conflicts"]?.toBooleanStrict())
        when (params["assignment"]) {
            "mine" -> filter("assigned_to=?",actor.id)
            "free" -> conditions.add("assigned_to is null")
            "legacy" -> conditions.add("quarantine is not null")
        }
        val order = if (admin) "submitted_at" else "updated_at"
        val direction = if (admin) "asc" else "desc"
        val compare = if (admin) ">" else "<"
        val cursor = params["cursor"]?.takeIf { it.isNotBlank() }
        if (cursor!=null) {
            filter("($order,id) $compare (select $order,id from contributions.plant_contribution where id=?)",java.util.UUID.fromString(cursor))
        }
        val rows = jdbc.query("""with summary as (
            select c.id,c.submitted_at,c.updated_at,c.status,c.title,c.kind,c.plant_id,c.author_id,c.assigned_to,
            c.current_attempt,c.sequence,c.quarantine,
            (select event from contributions.activity a where a.contribution_id=c.id and not private order by a.id desc limit 1) last_event,
            (select reason from contributions.activity a where a.contribution_id=c.id and not private and event in ('REJECTED','CHANGES_REQUESTED') order by a.id desc limit 1) feedback,
            v.legacy or exists(select from jsonb_array_elements(v.changes) d where d->>'path' not in
                ('/json/common_name','/json/common_names','/ecocrop/ScientificName') and not exists
                (select from contributions.reference f where f.contribution_id=c.id and f.attempt=c.current_attempt
                and jsonb_exists(f.field_paths,d->>'path'))) gap,
            array(select distinct split_part(d->>'path','/',2) from jsonb_array_elements(v.changes) d) sections,
            exists(select from jsonb_array_elements(v.changes) d
                cross join lateral (select h.snapshot #> string_to_array(substr(d->>'path',2),'/') as x) val
                where h.version>v.base_version and x is distinct from d->'before' and x is distinct from d->'value') conflicted
            from contributions.plant_contribution c join contributions.contribution_version v on (c.id,c.current_attempt)=(v.contribution_id,v.attempt)
            left join plant_data.plant p on p.id=c.plant_id left join plant_data.plant_revision h on (h.plant_id,h.version)=(p.id,p.version))
            select jsonb_build_object('id',id,'title',title,'status',status,'kind',kind,'plantId',plant_id,'authorId',author_id,
                'attempt',current_attempt,'sequence',sequence,'updatedAt',updated_at,'submittedAt',submitted_at,'quarantine',quarantine,
                'lastEvent',last_event,'feedback',feedback,'sections',sections,'conflicted',conflicted,'evidenceGap',gap,
                'assigned',assigned_to is not null,'total',count(*) over())
            from summary where ${conditions.joinToString(" and ")} order by $order $direction,id $direction limit 26""",
            { r,_ -> obj(r.getString(1)) },*args.toTypedArray())
        return mapOf("items" to rows.take(25),"count" to (rows.firstOrNull()?.path("total")?.asInt() ?: 0),
            "next" to if(rows.size>25) rows[24].text("id") else null)
    }
}
