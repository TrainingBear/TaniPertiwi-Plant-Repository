package com.trbear.tanipertiwi

import org.flywaydb.core.Flyway
import org.junit.jupiter.api.Test
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.UUID
import kotlin.test.*

class ContributionMigrationTests : ReviewFixture() {
    @Test fun `C05 C06 upgrade is repeatable and refuses projection drift`() {
        assertEquals("IMPORT",jdbc.queryForObject("select type from plant_data.plant_revision where snapshot->'json'->>'nama_ilmiah'='Testa prima' and version=1",String::class.java))
        jdbc.execute("create database legacy_test")
        val source = DriverManagerDataSource(pg.first.substringBeforeLast("/")+"/legacy_test",pg.second,pg.third)
        val db = JdbcTemplate(source)
        Flyway.configure().dataSource(source).target("1").load().migrate()
        db.execute(ClassPathResource("upgrade.sql").getContentAsString(Charsets.UTF_8))
        Flyway.configure().dataSource(source).load().migrate()
        val runner = ContributionBackfill(db)
        val tx = TransactionTemplate(DataSourceTransactionManager(source))
        fun reconcile() = tx.executeWithoutResult { runner.run() }
        repeat(2) { reconcile() }
        fun count(table:String) = db.queryForObject("select count(*) from $table",Int::class.java)
        assertEquals(3,count("plant_data.plant_revision"))
        assertEquals(1,count("plant_data.plant_revision where type='BASELINE' and version=12 and parent_id is null"))
        assertEquals(1,count("plant_data.plant_revision where jsonb_array_length(candidates)=2"))
        val store = PlantRevisionStore(db,PlantDatabase(db))
        val ambiguous = UUID.fromString("00000000-0000-0000-0000-000000000013")
        assertTrue(store.revision(ambiguous).ambiguous)
        val error = assertFailsWith<ContributionError> { tx.execute { store.lock(ambiguous) } }
        assertEquals("SOURCE_MISMATCH",error.code)
        assertEquals(1,count("plant_data.plant_revision where snapshot->'ecocrop' is null"))
        assertEquals(5,count("contributions.contribution_version where legacy and base_revision_id is null"))
        assertEquals(8,count("contributions.activity"))
        assertEquals(2,count("contributions.review"))
        assertEquals(3,count("contributions.plant_contribution where status='CHANGES_REQUESTED'"))
        assertEquals(1,count("contributions.plant_contribution where quarantine='TARGET_UNKNOWN'"))
        // An unrelated root at another version would make a numeric base lookup unsafe.
        assertFailsWith<org.springframework.dao.DataIntegrityViolationException> {
            db.update("""insert into plant_data.plant_revision(plant_id,version,type,author_id,snapshot,changes)
                select plant_id,13,'BASELINE',author_id,snapshot,changes from plant_data.plant_revision where version=12""")
        }
        assertFailsWith<org.springframework.dao.DataIntegrityViolationException> {
            db.update("""insert into contributions.contribution_version
                (contribution_id,attempt,plant_id,base_revision_id,base_version,snapshot,changes,message)
                select c.id,2,c.plant_id,r.id,r.version,'{}','[]','Wrong plant'
                from contributions.plant_contribution c cross join plant_data.plant_revision r
                where c.plant_id is not null and c.plant_id<>r.plant_id limit 1""")
        }
        assertFails { db.update("update plant_data.plant_revision set type='IMPORT'") }
        db.update("update plant_data.plant set legacy_payload='{}' where version=12")
        assertFails { reconcile() }
        db.update("""update plant_data.plant p set legacy_payload=r.snapshot->'json' from plant_data.plant_revision r
            where (p.id,p.version)=(r.plant_id,r.version) and p.version=12""")
        reconcile()
    }

    @Test fun `C06 care alone never creates a source and publishing targets the linked source`() {
        val pid=plant(source=false)
        approve(submit(edit(pid,"/json/plant_care/watering","Pagi")))
        val url="/api/plants/by-id/$pid"
        assertFalse(read(url).has("ecocrop"))
        approve(submit(edit(pid,version=13)))
        assertEquals("5.5",read(url).at("/ecocrop/PHMIN").asString())
        val eco = jdbc.queryForObject("select id from plant_data.ecocrop_record where plant_id=?",java.util.UUID::class.java,pid)
        approve(submit(edit(pid,value="5.6",version=14)))
        assertEquals(eco,jdbc.queryForObject("select id from plant_data.ecocrop_record where plant_id=?",java.util.UUID::class.java,pid))
    }
}
