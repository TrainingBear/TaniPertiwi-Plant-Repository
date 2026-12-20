package com.trbear.tanipertiwi

import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.Authentication
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.bind.annotation.*
import org.springframework.web.multipart.MultipartFile
import java.io.ByteArrayOutputStream
import java.nio.file.Files
import java.util.UUID
import javax.imageio.ImageIO

@Service
class ContributionImages(private val jdbc: JdbcTemplate,private val ledger: ContributionLedger,private val data: DatasetService) {
    @Transactional
    fun upload(actor: Actor,key: String?,bytes: ByteArray) =
        ledger.once(actor,"upload",key,json.createObjectNode().put("content",digest(bytes))) {
            val png = runCatching {
                ImageIO.createImageInputStream(bytes.inputStream()).use { stream ->
                    val reader = ImageIO.getImageReaders(stream).next()
                    try {
                        reader.input = stream
                        require(reader.formatName.uppercase() in setOf("PNG","JPEG"))
                        require(reader.getWidth(0).toLong()*reader.getHeight(0) in 1..8_000_000L)
                        ByteArrayOutputStream().also { ImageIO.write(reader.read(0),"png",it) }.toByteArray()
                    } finally { reader.dispose() }
                }
            }.getOrElse { invalid("/file","Gunakan PNG atau JPEG hingga 8 megapiksel.") }
            val id = UUID.randomUUID()
            jdbc.update("insert into contributions.image(id,owner_id,content) values (?,?,?)",id,actor.id,png)
            mapOf("path" to "/api/images/$id.png")
        }

    private fun published(path: String) = jdbc.queryForObject("""select exists(select from plant_data.plant_revision
        where snapshot->'json'->>'thumbnail'=? or snapshot->'json'->>'fullsize'=?)""",Boolean::class.java,path,path)==true

    fun check(path: String,owner: UUID) {
        if (!path.startsWith("/api/images/") || published(path)) return
        if (jdbc.queryForObject("select count(*) from contributions.image where id::text||'.png'=? and owner_id=?",
                Int::class.java,path.substringAfterLast('/'),owner)!=1) invalid(path,"Pilih gambar milik Anda.")
    }

    fun image(filename: String,actor: Actor?): ResponseEntity<ByteArray> {
        val visible = published("/api/images/$filename")
        val bytes = jdbc.query("select content from contributions.image where id::text||'.png'=? and (? or owner_id=?)",
            { r,_ -> r.getBytes(1) },filename,visible || actor?.admin==true,actor?.id).firstOrNull()
        if (bytes!=null) return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(bytes)
        if (visible && filename.matches(Regex("[A-Za-z0-9._ -]+"))) {
            val file = data.resolve("images/$filename")
            if (Files.isRegularFile(file) && !Files.isSymbolicLink(file)) {
                val type = Files.probeContentType(file)
                if (type=="image/png" || type=="image/jpeg" || type=="image/webp")
                    return ResponseEntity.ok().contentType(MediaType.parseMediaType(type)).body(Files.readAllBytes(file))
            }
        }
        return ResponseEntity.notFound().build()
    }
}

@RestController
class ImageController(private val images: ContributionImages,private val ledger: ContributionLedger) {
    @PostMapping("/api/images",consumes=[MediaType.MULTIPART_FORM_DATA_VALUE])
    fun upload(@RequestParam file: MultipartFile,authentication: Authentication,
               @RequestHeader("Idempotency-Key",required=false) key: String?) = images.upload(ledger.actor(authentication),key,file.bytes)

    @GetMapping("/api/images/{filename:.+}")
    fun image(@PathVariable filename: String,authentication: Authentication?) = images.image(filename,authentication?.let(ledger::actor))
}
