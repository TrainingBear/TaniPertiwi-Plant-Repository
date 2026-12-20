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
            rules.requestMatchers("/api/me/**", "/api/contributions", "/api/contributions/**", "/me").authenticated()
            rules.requestMatchers(HttpMethod.GET, "/", "/api/session", "/api/plants", "/api/plants/**",
                "/api/plant-database/export.json", "/api/plant-database/export.csv.zip", "/api/images/*",
                "/api/id/complete/*", "/api/origin/complete/*", "/*.css", "/*.js", "/favicon.ico").permitAll()
            rules.requestMatchers(HttpMethod.POST, "/api/images").authenticated()
            rules.requestMatchers(HttpMethod.POST, "/api/plants/**").denyAll()
            rules.requestMatchers(HttpMethod.PUT, "/api/plants/**").denyAll()
            rules.requestMatchers(HttpMethod.DELETE, "/api/plants/**").denyAll()
            rules.requestMatchers("/oauth2/**", "/login/**", "/error").permitAll()
            rules.anyRequest().denyAll()
        }
        http.exceptionHandling { errors ->
            errors.accessDeniedHandler { request,response,error ->
                if (request.servletPath.startsWith("/api/") || request.requestURI.startsWith("/api/")) {
                    response.status = 403
                    response.contentType = "application/json"
                    response.writer.write(if (error is org.springframework.security.web.csrf.CsrfException)
                        """{"code":"CSRF_REQUIRED","message":"Muat ulang halaman untuk memperbarui sesi."}"""
                    else """{"code":"FORBIDDEN","message":"Anda tidak memiliki izin untuk tindakan ini."}""")
                } else response.sendError(403)
            }
            errors.defaultAuthenticationEntryPointFor({ _, response, _ ->
                response.status = 401
                response.contentType = "application/json"
                response.writer.write("""{"code":"SESSION_REQUIRED","message":"Masuk untuk melanjutkan."}""")
            },
                org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher.withDefaults().matcher("/api/**"))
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
        val verifiedAdmin = authorities.filterIsInstance<OAuth2UserAuthority>().any {
            val email = it.attributes["email"] as? String
            it.attributes["email_verified"] == true && email != null && email.lowercase() in adminEmails
        }
        if (verifiedAdmin) {
            mapped += SimpleGrantedAuthority("ROLE_ADMIN")
        }
        mapped
    }
}
