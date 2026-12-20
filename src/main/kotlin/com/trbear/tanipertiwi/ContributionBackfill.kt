package com.trbear.tanipertiwi

import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

@Component
class ContributionBackfill(private val jdbc: JdbcTemplate) {
    fun lock() = jdbc.execute("SELECT pg_advisory_xact_lock(941265)")

    @Transactional
    fun run(fresh: Boolean = false) {
        lock()
        val sql = ClassPathResource("db/baseline.sql").getContentAsString(Charsets.UTF_8)
        jdbc.execute(if (fresh) sql.replace("'BASELINE'", "'IMPORT'") else sql)
    }
}
