package com.trbear.tanipertiwi

import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode
import java.net.URI

object PlantFields {
    const val name = "/json/nama_ilmiah"
    const val derived = "/ecocrop/ScientificName"
    val images = setOf("/json/thumbnail","/json/fullsize")
    val editorial = setOf("/json/common_name","/json/common_names")
    val paths = buildSet {
        "nama_ilmiah common_name common_names family genus kingdom taxon kategori difficulty description ph temp min_panen max_panen fullsize thumbnail prune_guide"
            .split(' ').forEach { add("/json/$it") }
        "watering pruning fertilization sunlight pest_disease_management".split(' ').forEach { add("/json/plant_care/$it") }
        "komersial rumah_tangga industri".split(' ').forEach { add("/json/product_system/$it") }
        PlantDatabase.ECO_HEADERS.drop(2).forEach { add("/ecocrop/$it") }
    }
    private val published = paths + setOf(derived,"/ecocrop/EcoPortCode","/json/id","/json/version","/json/needs_scientific_name")
    val template get() = obj("""{"json":{"difficulty":"MEDIUM","plant_care":{},"product_system":{}}}""")

    fun publicSnapshot(source: JsonNode): ObjectNode {
        val target = obj("""{"json":{}}""")
        for (path in published) {
            val value = source.at(path)
            if (visible(path,value)) write(target,path,value)
        }
        return target
    }

    private fun visible(path:String,value:JsonNode) =
        value.isValueNode && (path !in images || safeImage(value.asString("")))

    fun publicChanges(changes:JsonNode) = json.createArrayNode().also { output ->
        for (change in changes) {
            val path=change.text("path")
            if (path !in paths && path!=derived) continue
            val entry=output.addObject().put("path",path).put("op",change.text("op"))
            for (key in listOf("before","value")) {
                val value=change.path(key)
                if (visible(path,value)) entry.set(key,value)
            }
        }
    }

    fun safeUrl(value: String) = runCatching {
        val uri = URI(value)
        uri.scheme in setOf("http","https") && uri.host != null && uri.userInfo == null
    }.getOrDefault(false)

    fun safeImage(value: String) = safeUrl(value) || value.matches(Regex("/api/images/[A-Za-z0-9._ -]+"))

    fun equivalent(path: String, a: JsonNode, b: JsonNode): Boolean {
        if (a == b) return true
        if (path !in PlantValidation.numbers) return false
        val left = a.asString("").toBigDecimalOrNull() ?: return false
        val right = b.asString("").toBigDecimalOrNull() ?: return false
        return left.compareTo(right)==0
    }

    fun propose(base: ObjectNode, operations: JsonNode): ObjectNode {
        if (!operations.isArray || operations.size() !in 1..100) invalid("/operations","Pilih 1 sampai 100 perubahan.")
        val seen = mutableSetOf<String>()
        val proposed = base.deepCopy()
        operations.forEach { op ->
            val path = op.text("path")
            if (path !in paths || !seen.add(path) || op.properties().any { it.key !in setOf("op","path","value") })
                invalid(path,"Kolom dilindungi, tidak dikenal, atau berulang.")
            val value = op.path("value")
            when (op.text("op")) {
                "REMOVE" -> {
                    if (path == name || path in PlantValidation.numbers || !value.isMissingNode)
                        invalid(path,"Kolom ini tidak dapat dihapus.")
                    write(proposed,path,value)
                }
                "SET" -> {
                    if (!value.isString && !(path in PlantValidation.numbers && value.isNumber))
                        invalid(path,"Tipe nilai tidak sesuai.")
                    val raw = value.asString()
                    if (raw.isBlank() || raw.length > 4000 || '\u0000' in raw) invalid(path,"Isi nilai, atau hapus kolom opsional.")
                    if (path in images && !safeImage(raw)) invalid(path,"Gunakan alamat gambar HTTP atau HTTPS.")
                    val normalized = when {
                        path in PlantValidation.numbers -> PlantValidation.normalize(path,raw)
                        path == name -> json.valueToTree<JsonNode>(raw.trim())
                        else -> value
                    }
                    if (!equivalent(path,base.at(path),normalized)) write(proposed,path,normalized)
                }
                else -> invalid(path,"Pilih SET atau REMOVE.")
            }
        }
        if (proposed.at(name).asString("").isBlank()) invalid(name,"Lengkapi nama ilmiah.")
        if (proposed.path("ecocrop").isObject && (base.at(name)!=proposed.at(name) || !base.has("ecocrop")))
            write(proposed,derived,proposed.at(name))
        if (diff(base,proposed).isEmpty()) invalid("/operations","Belum ada perubahan.")
        return proposed
    }

    fun write(target: ObjectNode,path: String,value: JsonNode) {
        val keys = path.drop(1).split('/')
        var parent = target
        for (key in keys.dropLast(1)) {
            val child = parent.get(key)
            parent = if (child == null) parent.putObject(key) else child as? ObjectNode
                ?: invalid(path,"Struktur data berubah. Muat ulang tanaman.")
        }
        if (value.isMissingNode) parent.remove(keys.last()) else parent.set(keys.last(),value)
    }

    fun diff(from: JsonNode,to: JsonNode): List<ObjectNode> = (paths + derived).mapNotNull { path ->
        val a = from.at(path)
        val b = to.at(path)
        if (equivalent(path,a,b)) null else json.createObjectNode().also {
            it.put("path",path)
            it.put("op",if (b.isMissingNode) "REMOVE" else "SET")
            if (!a.isMissingNode) it.set("before",a)
            if (!b.isMissingNode) it.set("value",b)
        }
    }
}
