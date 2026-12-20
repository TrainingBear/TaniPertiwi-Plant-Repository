package com.trbear.tanipertiwi

import jakarta.servlet.Filter
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.test.web.server.LocalServerPort
import org.springframework.boot.web.servlet.FilterRegistrationBean
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken
import org.springframework.security.oauth2.core.user.DefaultOAuth2User
import org.springframework.security.web.context.HttpSessionSecurityContextRepository
import java.util.UUID
import kotlin.test.assertEquals

@EnabledIfEnvironmentVariable(named="GECKODRIVER",matches=".+")
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties=["server.address=127.0.0.1"])
@Import(BrowserWalkthroughTests.Sessions::class)
class BrowserWalkthroughTests : PostgresFixture() {
    @LocalServerPort var port: Int=0
    companion object { val token=UUID.randomUUID().toString() }

    @TestConfiguration
    class Sessions {
        @Bean
        fun sessions() = FilterRegistrationBean<Filter>().apply {
            order = Int.MIN_VALUE
            addUrlPatterns("/fixture/$token/*")
            setFilter(Filter { req,res,_ ->
                val request = req as HttpServletRequest
                val response = res as HttpServletResponse
                val user = request.requestURI.substringAfterLast('/')
                val roles = listOf(SimpleGrantedAuthority(if (user=="admin") "ROLE_ADMIN" else "ROLE_USER"))
                val account = DefaultOAuth2User(roles,mapOf("sub" to user,"email" to "$user@example.test"),"sub")
                val context = SecurityContextHolder.createEmptyContext()
                context.authentication = OAuth2AuthenticationToken(account,roles,"google")
                HttpSessionSecurityContextRepository().saveContext(context,request,response)
                response.sendRedirect(if(user=="admin") "/admin" else "/")
            })
        }
    }

    @Test fun `community review walkthrough`() {
        val widths=if (System.getenv("FIREFOX_MOBILE")=="1") listOf("desktop","360") else listOf("desktop")
        for (width in widths) {
            val process=ProcessBuilder("python3","src/test/browser/walkthrough.py","http://127.0.0.1:$port",token,width)
                .inheritIO().start()
            assertEquals(0,process.waitFor(),width)
        }
    }
}
