package com.trbear.tanipertiwi

import org.springframework.dao.DuplicateKeyException
import org.springframework.http.ResponseEntity
import org.springframework.http.converter.HttpMessageNotReadableException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException

class ContributionError(val status: Int, val code: String, override val message: String,
                        val details: Map<String,Any?> = emptyMap()) : RuntimeException(message)

fun fail(status: Int, code: String, message: String, details: Map<String,Any?> = emptyMap()): Nothing =
    throw ContributionError(status,code,message,details)

fun invalid(path: String, message: String): Nothing = fail(422,"INVALID_FIELD",message,mapOf("path" to path))

@RestControllerAdvice
class ContributionErrors {
    @ExceptionHandler(ContributionError::class)
    fun error(e: ContributionError) = ResponseEntity.status(e.status).body(
        mapOf("code" to e.code,"message" to e.message) + e.details)

    @ExceptionHandler(DuplicateKeyException::class)
    fun duplicate() = error(ContributionError(409,"DUPLICATE","Data sudah ada. Periksa nama ilmiah."))

    @ExceptionHandler(HttpMessageNotReadableException::class, MethodArgumentTypeMismatchException::class, IllegalArgumentException::class)
    fun malformed() = error(ContributionError(400,"MALFORMED","Periksa format permintaan."))
}
