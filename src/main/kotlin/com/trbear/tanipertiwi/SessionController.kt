package com.trbear.tanipertiwi

import org.springframework.security.core.Authentication
import org.springframework.security.oauth2.core.user.OAuth2User
import org.springframework.security.web.csrf.CsrfToken
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class SessionController(private val ledger: ContributionLedger) {
    @GetMapping("/api/session")
    fun session(authentication: Authentication?, csrfToken: CsrfToken): Map<String, Any?> {
        val user = authentication?.principal as? OAuth2User
        return mapOf(
            "account" to authentication?.let { ledger.actor(it).id },
            "authenticated" to (user != null),
            // Supported protocols. Role and assignment checks still apply to each command.
            "capabilities" to mapOf(
                "typedContributions" to (user != null),
                "privateImages" to (user != null),
                "review" to (user != null)
            ),
            "email" to user?.attributes?.get("email"),
            "name" to user?.attributes?.get("name"),
            "admin" to (authentication?.authorities?.any { it.authority == "ROLE_ADMIN" } == true),
            "csrfToken" to csrfToken.token
        )
    }
}
