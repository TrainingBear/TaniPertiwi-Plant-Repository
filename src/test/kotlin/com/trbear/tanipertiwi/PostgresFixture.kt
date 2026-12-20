package com.trbear.tanipertiwi

import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.testcontainers.postgresql.PostgreSQLContainer
import java.net.ServerSocket
import java.nio.file.Files
import java.util.UUID

/** Never take datasource or OAuth settings from a developer's environment. */
open class PostgresFixture {
    companion object {
        val pg by lazy {
            val bin = System.getenv("TEST_PG_BIN")
            if (bin == null) {
                val db = PostgreSQLContainer("postgres:17").apply { start() }
                Triple(db.jdbcUrl, db.username, db.password)
            } else {
                val dir = Files.createTempDirectory("tani-test-")
                val password = UUID.randomUUID().toString()
                val pass = Files.writeString(dir.resolve("password"), password)
                val port = ServerSocket(0).use { it.localPort }
                fun run(vararg args: String) {
                    val cmd = listOf("$bin/${args.first()}") + args.drop(1)
                    check(ProcessBuilder(cmd).directory(dir.toFile()).inheritIO().start().waitFor() == 0)
                }
                run("initdb", "-D", "db", "-U", "tester", "-A", "scram-sha-256", "--pwfile=$pass", "--locale=C", "-E", "UTF8")
                run("pg_ctl", "-D", "db", "-l", "server.log", "-o", "-k $dir -h 127.0.0.1 -p $port -F", "-w", "start")
                Runtime.getRuntime().addShutdownHook(Thread {
                    run("pg_ctl", "-D", "db", "-m", "fast", "-w", "stop")
                    dir.toFile().deleteRecursively()
                })
                Triple("jdbc:postgresql://127.0.0.1:$port/postgres", "tester", password)
            }
        }

        @JvmStatic
        @DynamicPropertySource
        fun properties(registry: DynamicPropertyRegistry) {
            registry.add("spring.flyway.url") { pg.first }
            registry.add("spring.flyway.user") { pg.second }
            registry.add("spring.flyway.password") { pg.third }
            registry.add("spring.datasource.hikari.jdbc-url") { pg.first }
            registry.add("spring.datasource.url") { pg.first }
            registry.add("spring.datasource.username") { pg.second }
            registry.add("spring.datasource.password") { pg.third }
            registry.add("spring.security.oauth2.client.registration.google.client-id") { "test-client" }
            registry.add("spring.security.oauth2.client.registration.google.client-secret") { "test-secret" }
            registry.add("tani.admin-emails") { "admin@example.test,second@example.test" }
            registry.add("tani.data-directory") { "src/test/resources/synthetic" }
        }
    }
}
