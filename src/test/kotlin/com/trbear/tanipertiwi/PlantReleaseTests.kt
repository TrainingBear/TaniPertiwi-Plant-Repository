package com.trbear.tanipertiwi

import org.flywaydb.core.Flyway
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.transaction.TransactionDefinition
import java.nio.file.Files
import java.nio.file.Path
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.test.*

class PlantReleaseTests : ReviewFixture() {
    @Test fun `C14 fixture captures one cut and holds discrepancies without overwriting previous output`() {
        jdbc.execute("create database release_test")
        val source=DriverManagerDataSource(pg.first.substringBeforeLast("/")+"/release_test",pg.second,pg.third)
        Flyway.configure().dataSource(source).load().migrate()
        val db=JdbcTemplate(source)
        val pid=UUID.fromString("00000000-0000-0000-0000-000000000012")
        val eco=UUID.fromString("00000000-0000-0000-0000-000000000013")
        val tx=TransactionTemplate(DataSourceTransactionManager(source))
        tx.isolationLevel=TransactionDefinition.ISOLATION_REPEATABLE_READ
        db.update("""insert into plant_data.plant(id,scientific_name,legacy_payload) values (?,'Testa prima',
            '{"nama_ilmiah":"Testa prima","common_names":"Contoh","plant_care":{"watering":"Pagi"},"private":"PRIVATE_SENTINEL"}')""",pid)
        val row=obj("""{"ScientificName":"Testa prima","COMNAME":"Contoh","PHMIN":"5","PHMAX":"7.5","TMIN":"10","TMAX":"30",
            "RMIN":"200","RMAX":"1000","GMIN":"30","GMAX":"120","ALTMX":"1500","LATMN":"0","LATMX":"80",
            "TEXT":"medium","TEXTR":"medium","DRAR":"well (dry spells)","CLIZ":"tropical wet & dry (Aw)"}""")
        db.update("insert into plant_data.ecocrop_record(id,plant_id,source_payload) values (?,?,?::jsonb)",eco,pid,encode(row))
        tx.execute { ContributionBackfill(db).run(true) }
        val builder=PlantRelease(db)
        fun cut()=builder.capture("demo",Instant.EPOCH,setOf(pid))
        val ledger=ContributionLedger(db)
        val store=PlantRevisionStore(db,PlantDatabase(db))
        val evidence=FieldEvidence(db)
        val images=ContributionImages(db,ledger,DatasetService("src/test/resources/synthetic"))
        val proposals=PlantContributionService(db,ledger,store,evidence,images)
        val review=ContributionReviewService(db,ledger,store,evidence)
        fun account(subject:String,admin:Boolean): Actor {
            val actor=Actor(UUID.randomUUID(),subject,null,admin)
            db.update("insert into contributions.user_profile(id,provider,subject) values (?,'google',?)",actor.id,subject)
            return actor
        }
        val author=account("writer",false)
        val admin=account("reviewer",true)
        val pending=edit(pid,"/json/common_name","PRIVATE_SENTINEL",1)
        val pendingId=tx.execute { proposals.submit(author,"pending",pending) }.uuid("id")
        val unnamed=tx.execute { builder.capture(" ",Instant.EPOCH,setOf(pid)) }
        assertEquals(listOf("DATASET_VERSION"),unnamed.problems)
        assertTrue(unnamed.files.isEmpty())
        // Allowing imported values must never extend to a contributor's unverified addition.
        tx.executeWithoutResult { status ->
            review.decide(admin,"claim-pending",pendingId,"claim",obj("""{"attempt":1,"sequence":1}"""))
            val view=obj(encode(review.detail(admin,pendingId,true)))
            val unverified=obj(encode(decision(view)))
            (unverified.at("/fields/0") as tools.jackson.databind.node.ObjectNode).put("decision","UNVERIFIED")
            review.decide(admin,"approve-pending",pendingId,"approve",unverified)
            val blocked=cut()
            assertEquals(listOf("VERIFICATION $pid"),blocked.problems)
            assertTrue(blocked.files.isEmpty())
            status.setRollbackOnly()
        }
        val rename=edit(pid,PlantFields.name,"Testa secunda",1).put("confirmSpecies",true)
        val id=tx.execute { proposals.submit(author,"rename",rename) }.uuid("id")
        tx.execute { review.decide(admin,"claim",id,"claim",obj("""{"attempt":1,"sequence":1}""")) }
        val preview=tx.execute { review.detail(admin,id,true) }
        val command=obj(encode(decision(obj(encode(preview)))))
        val first=tx.execute { cut() }
        val held=tx.execute { builder.capture("demo",Instant.EPOCH,emptySet()) }
        assertEquals(listOf("VERIFICATION $pid"),held.problems)
        assertTrue(held.files.isEmpty())
        val release=tx.execute {
            db.queryForObject("select version from plant_data.plant where id=?",Long::class.java,pid)
            Executors.newSingleThreadExecutor().use { pool ->
                pool.submit { tx.execute { review.decide(admin,"approval",id,"approve",command) } }.get()
            }
            cut()
        }
        assertTrue(release.problems.isEmpty(),release.problems.toString())
        assertTrue(release.files.getValue("plants.json").contains("Pagi"))
        val mobile=json.readTree(release.files.getValue("plants.json")).single()
        assertFalse(mobile.has("id") || mobile.has("version") || mobile.has("needs_scientific_name"))
        val manifest=obj(release.files.getValue("manifest.json"))
        val head=manifest.path("heads").path(pid.toString())
        assertEquals(mobile.text("nama_ilmiah"),head.text("scientificName"))
        assertEquals(1,head.path("version").asInt())
        assertEquals(store.revision(pid,1).id.toString(),head.text("revision"))
        for (part in manifest.path("artifacts")) {
            val bytes=release.files.getValue(part.text("name")).toByteArray()
            assertEquals(bytes.size,part.path("size").asInt())
            assertEquals(digest(bytes),part.text("sha256"))
        }
        assertFalse(release.files.values.any { it.contains("PRIVATE_SENTINEL") })
        assertEquals(first.files,release.files)
        assertTrue(release.files.getValue("EcoCrop_DB.csv").contains("Testa prima"))
        val later=tx.execute { cut() }
        assertTrue(later.problems.any { it.contains("VERIFICATION") })
        assertEquals("Testa secunda",store.revision(pid).snapshot.at("/ecocrop/ScientificName").asString())
        assertTrue(later.files.isEmpty())
        // A projection rewound to a real but older version must not become a release.
        tx.executeWithoutResult { status ->
            db.update("""update plant_data.plant p set version=1,scientific_name='Testa prima',
                legacy_payload=r.snapshot->'json' from plant_data.plant_revision r
                where r.plant_id=p.id and r.version=1""")
            db.update("update plant_data.ecocrop_record set source_payload=?::jsonb where id=?",encode(row),eco)
            val stale=cut()
            assertTrue("HEAD $pid" in stale.problems)
            assertTrue(stale.files.isEmpty())
            status.setRollbackOnly()
        }
        val malformed=UUID.randomUUID()
        db.update("""insert into plant_data.plant(id,scientific_name,legacy_payload)
            values (?,'Testa bad','{"nama_ilmiah":"Testa bad"}')""",malformed)
        db.update("insert into plant_data.ecocrop_record(plant_id,source_payload) values (?,?::jsonb)",
            malformed,encode(row.put("ScientificName","Testa bad").put("RMIN","bad")))
        tx.execute { ContributionBackfill(db).run() }
        assertTrue(tx.execute { cut() }.problems.any { it.contains("RMIN") })
        db.update("insert into plant_data.ecocrop_record(source_payload) values ('{}')")
        assertTrue(tx.execute { cut() }.problems.any { it.contains("ORPHAN") })
        val output=Files.createDirectories(Path.of("build","compatibility"))
        release.files.forEach { (name,content) -> Files.writeString(output.resolve(name),content) }
    }
}
