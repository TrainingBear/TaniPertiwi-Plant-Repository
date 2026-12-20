package com.trbear.tanipertiwi

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.boot.context.event.ApplicationReadyEvent
import org.springframework.context.event.EventListener
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter

/** The web server can bind before ApplicationRunner has reconciled the catalog. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
class CatalogReadiness : OncePerRequestFilter() {
    @Volatile private var ready = false

    @EventListener(ApplicationReadyEvent::class)
    fun reconciled() { ready = true }

    override fun doFilterInternal(request: HttpServletRequest,response: HttpServletResponse,chain: FilterChain) {
        if (ready) chain.doFilter(request,response)
        else response.sendError(503)
    }
}
