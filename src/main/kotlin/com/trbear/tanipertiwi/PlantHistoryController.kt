package com.trbear.tanipertiwi

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.web.bind.annotation.*
import java.util.UUID

@RestController
@RequestMapping("/api/plants/by-id/{pid}")
class PlantHistoryController(private val jdbc: JdbcTemplate,private val history: PlantRevisionStore) {
    @GetMapping("/revisions")
    fun timeline(@PathVariable pid: UUID,@RequestParam(required=false) before: Long?): Map<String,Any?> {
        val rows = jdbc.query("""select jsonb_build_object('id',r.id,'version',version,'type',type,
            'publishedAt',published_at,'label',case when r.contribution_id is null then 'Riwayat dimulai di sini' else $CREDIT end,
            'changes',changes,'reverts',c.revert_target) from plant_data.plant_revision r
            join contributions.user_profile u on u.id=r.author_id left join contributions.plant_contribution c on c.id=r.contribution_id
            where r.plant_id=? and r.version<? order by r.version desc limit 26""",
            { r,_ -> obj(r.getString(1)).also { row ->
                row.set("changes",PlantFields.publicChanges(row.path("changes")))
            } },pid,before ?: Long.MAX_VALUE)
        return mapOf("items" to rows.take(25),"next" to if(rows.size>25) rows[24].path("version") else null)
    }

    @GetMapping("/revisions/{number}")
    fun revision(@PathVariable pid: UUID,@PathVariable number: Long): Map<String,Any?> {
        val rev = history.revision(pid,number,missingStatus=404)
        val fields = jdbc.query("""select jsonb_build_object('path',path,'verification',verification,'origin',origin,
            'sourceVersion',r.version,'label',case when r.contribution_id is not null then $CREDIT end,
            'citations',coalesce((select jsonb_agg(f.citation order by f.id) from contributions.reference f
            where f.contribution_id=r.contribution_id and f.attempt=r.attempt and jsonb_exists(p.evidence_ids,f.id::text)),'[]'))
            from plant_data.field_provenance p join plant_data.plant_revision r on r.id=p.source_revision_id
            join contributions.user_profile u on u.id=r.author_id where p.revision_id=? and jsonb_exists(?::jsonb,path)
            order by path""",{ r,_ -> obj(r.getString(1)) },rev.id,encode(PlantFields.paths))
        return mapOf("snapshot" to PlantFields.publicSnapshot(rev.snapshot),"changes" to PlantFields.publicChanges(rev.changes),
            "version" to rev.version,"id" to rev.id,"fields" to fields)
    }

    @GetMapping("/contributors")
    fun contributors(@PathVariable pid: UUID) = jdbc.query("""select jsonb_build_object('label',$CREDIT,'count',count(*))
        from plant_data.plant_revision r join contributions.user_profile u on u.id=r.author_id
        where plant_id=? and contribution_id is not null group by u.id order by max(version) desc""",
        { r,_ -> obj(r.getString(1)) },pid)
}
