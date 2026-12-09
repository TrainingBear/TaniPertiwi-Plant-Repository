package com.trbear.tanipertiwi

import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.authority.mapping.GrantedAuthoritiesMapper
import org.springframework.security.oauth2.core.user.OAuth2UserAuthority
import org.springframework.security.web.SecurityFilterChain
import org.springframework.security.web.csrf.CookieCsrfTokenRepository
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler

@Configuration
class SecurityConfig(
    @Value("${'$'}{tani.admin-emails:}") adminEmailSetting: String
) {
    private val adminEmails = adminEmailSetting.split(',').map(String::trim).filter(String::isNotBlank).map(String::lowercase).toSet()

    @Bean
    fun securityFilterChain(http: HttpSecurity, authoritiesMapper: GrantedAuthoritiesMapper): SecurityFilterChain {
        http.authorizeHttpRequests { rules ->
            rules.requestMatchers("/api/admin/**", "/admin", "/admin/**").hasRole("ADMIN")
            rules.requestMatchers(HttpMethod.GET, "/**").permitAll()
            rules.requestMatchers(HttpMethod.POST, "/api/contributions", "/api/images").authenticated()
            rules.requestMatchers(HttpMethod.POST, "/api/plants/**").denyAll()
            rules.requestMatchers(HttpMethod.PUT, "/api/plants/**").denyAll()
            rules.requestMatchers(HttpMethod.DELETE, "/api/plants/**").denyAll()
            rules.requestMatchers("/oauth2/**", "/login/**", "/error").permitAll()
            rules.anyRequest().denyAll()
        }
        http.oauth2Login { oauth ->
            oauth.userInfoEndpoint { userInfo -> userInfo.userAuthoritiesMapper(authoritiesMapper) }
        }
        http.csrf { csrf ->
            csrf.csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
            csrf.csrfTokenRequestHandler(CsrfTokenRequestAttributeHandler())
        }
        return http.build()
    }

    @Bean
    fun authoritiesMapper(): GrantedAuthoritiesMapper = GrantedAuthoritiesMapper { authorities ->
        val mapped = authorities.toMutableSet()
        val email = authorities.filterIsInstance<OAuth2UserAuthority>()
            .firstNotNullOfOrNull { it.attributes["email"] as? String }
        val verified = authorities.filterIsInstance<OAuth2UserAuthority>()
            .any { it.attributes["email_verified"] == true }
        if (email != null && verified && email.lowercase() in adminEmails) {
            mapped += SimpleGrantedAuthority("ROLE_ADMIN")
        }
        mapped
    }
}
