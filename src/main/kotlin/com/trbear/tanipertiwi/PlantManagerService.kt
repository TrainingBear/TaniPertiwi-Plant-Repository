package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import tools.jackson.databind.node.ObjectNode
import java.util.UUID

internal const val CREDIT = "case when u.attribution then coalesce(nullif(u.moderated_alias,''),'Kontributor komunitas') else 'Kontributor komunitas' end"

@Service
class PlantManagerService(private val jdbc: JdbcTemplate,private val history: PlantRevisionStore) {
    fun list(query: String?): List<ObjectNode> {
        val term = "%${query?.trim().orEmpty()}%"
        return jdbc.query("""with counts as (
            select plant_id,count(*) revisions,count(distinct author_id) filter(where contribution_id is not null) authors
            from plant_data.plant_revision group by plant_id
        ), verified as (
            select revision_id,count(*) eligible,count(*) filter(where verification='VERIFIED') verified,
            bool_or(verification='DISPUTED') disputed,bool_or(verification='NEEDS_REVIEW') incomplete
            from plant_data.field_provenance where jsonb_exists(?::jsonb,path) group by revision_id
        )
        select jsonb_build_object('id',p.id,'version',p.version,'scientificName',p.scientific_name,
            'commonName',h.snapshot->'json'->>'common_name','family',p.family,'difficulty',p.difficulty,
            'image',p.thumbnail,'needsScientificName',p.scientific_name_missing,'revisionCount',c.revisions,
            'contributorCount',c.authors,'lastApprovedAt',case when h.contribution_id is not null then h.published_at end,
            'lastContributorLabel',case when h.contribution_id is not null then $CREDIT end,
            'verificationSummary',jsonb_build_object('verified',coalesce(v.verified,0),'eligible',coalesce(v.eligible,0),
            'disputed',coalesce(v.disputed,false),'incomplete',coalesce(v.incomplete,false) or h.candidates is not null))
        from plant_data.plant p join counts c on c.plant_id=p.id join plant_data.plant_revision h
        on (h.plant_id,h.version)=(p.id,p.version) join contributions.user_profile u on u.id=h.author_id
        left join verified v on v.revision_id=h.id
        where ?='%%' or p.scientific_name ilike ? or p.family ilike ? or p.difficulty ilike ? or p.thumbnail ilike ?
        or exists(select from plant_data.common_name n where n.plant_id=p.id and n.name ilike ?)
        order by lower(coalesce(p.scientific_name,'')),p.id""",{ r,_ -> obj(r.getString(1)).also { row ->
            if (!PlantFields.safeImage(row.text("image"))) row.putNull("image")
        } },
            encode(PlantFields.paths),term,term,term,term,term,term)
    }

    fun detail(id: UUID): ObjectNode {
        val head = history.revision(id)
        return PlantFields.publicSnapshot(head.snapshot).put("headId",head.id.toString()).put("version",head.version)
            .put("ambiguous",head.ambiguous)
    }

    fun detail(name: String,common: Boolean=false): ObjectNode {
        val query = if(common) "select plant_id from plant_data.common_name where name=? order by is_primary desc,plant_id limit 1"
            else "select id from plant_data.plant where lower(scientific_name)=lower(?)"
        return detail(jdbc.queryForList(query,UUID::class.java,name).firstOrNull()
            ?: fail(404,"NOT_FOUND","Tanaman tidak ditemukan."))
    }

    fun template() = PlantFields.template
}
