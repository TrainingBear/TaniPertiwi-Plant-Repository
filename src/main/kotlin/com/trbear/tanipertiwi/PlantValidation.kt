package com.trbear.tanipertiwi

import com.trbear.tanipertiwi.enumerates.*
import tools.jackson.databind.JsonNode
import java.math.BigDecimal
import kotlin.math.absoluteValue

data class Finding(val level: String, val path: String, val message: String)

object PlantValidation {
    private fun eco(keys: String) = keys.split(' ').map { "/ecocrop/$it" }
    private val groups = listOf(eco("PHMIN PHOPMN PHOPMX PHMAX"),eco("TMIN TOPMN TOPMX TMAX"),
        eco("RMIN ROPMN ROPMX RMAX"),eco("GMIN GMAX"),listOf("/json/min_panen","/json/max_panen"),
        eco("LATMN LATOPMN LATOPMX LATMX"),eco("ALTMX"),eco("KTMP"),eco("KTMPR"))
    val numbers = groups.flatten().toSet()
    private val integers = groups[3] + groups[4]
    private val categories = buildMap<String,Set<String>> {
        fun codes(fields: String,entries: List<TranslatableEnum>) {
            eco(fields).forEach { path -> put(path,entries.map { it.origin }.toSet()) }
        }
        codes("TEXT TEXTR",Texture.entries)
        codes("DEP DEPR",Depth.entries)
        codes("DRA DRAR",Drainase.entries)
        codes("FER FERR",Kesuburan.entries)
        codes("SAL SALR",Salinitas.entries)
        codes("CAT",Category.entries)
        codes("HABI",Habit.entries)
        codes("LISPA",Lifespan.entries)
        codes("PHOTO",Fotosintetis.entries)
        codes("CLIZ",Climate.entries)
        codes("PLAT",PlantAttribute.entries)
        codes("LIMN LIMX LIOPMN LIOPMX",Pencahayaan.entries)
        put("/json/difficulty",setOf("EASY","MEDIUM","HARD"))
        put("/json/kategori",Category.entries.map { it.origin }.toSet())
    }

    private fun number(path: String,raw: String): BigDecimal? {
        val value = raw.takeIf { it.length <= 64 }?.toBigDecimalOrNull() ?: return null
        if (value.scale().absoluteValue > 50 || !value.toFloat().isFinite()) return null
        if ((path in groups[2] || path in integers) && value.signum()<0) return null
        if (path in groups[0] && value !in BigDecimal.ZERO..BigDecimal(14)) return null
        if (path in groups[5] && value.abs()>BigDecimal(90)) return null
        if (path in integers && runCatching { value.intValueExact() }.isFailure) return null
        return value
    }

    fun normalize(path: String,raw: String): JsonNode {
        val value = number(path,raw) ?: invalid(path,"Periksa batas dan format angka.")
        return if (path.startsWith("/json")) json.valueToTree(value.intValueExact())
            else json.valueToTree(value.stripTrailingZeros().toPlainString())
    }

    fun check(plant: JsonNode, touched: Set<String>): List<Finding> = buildList {
        if (plant.at(PlantFields.name).asString("").isBlank()) add(Finding("ERROR",PlantFields.name,"Nama ilmiah wajib diisi."))
        for (group in groups) {
            val level = if (group.any(touched::contains)) "ERROR" else "WARNING"
            val paired = group.first() in integers && group.any { !plant.at(it).isMissingNode }
            var previous: BigDecimal? = null
            for (path in group) {
                val node = plant.at(path)
                if (node.isMissingNode) {
                    if (paired) add(Finding(level,path,"Lengkapi batas minimum dan maksimum."))
                    continue
                }
                val n = number(path,node.asString(""))
                if (n==null) {
                    add(Finding(level,path,"Angka kosong atau di luar batas."))
                    continue
                }
                val ordered = if (group==groups[5]) n.abs() else n
                if (previous != null && previous > ordered) add(Finding(level,path,"Urutan batas minimum dan maksimum tidak sesuai."))
                previous = ordered
            }
        }
        for ((path,allowed) in categories) {
            val v = plant.at(path)
            if (!v.isMissingNode && v.asString("").split(',').any { it.trim() !in allowed })
                add(Finding(if(path in touched) "ERROR" else "WARNING",path,"Kode tidak dikenal. Periksa nilai sumber."))
        }
        for ((key,group) in listOf("ph" to groups[0],"temp" to groups[1])) {
            val display = plant.at("/json/$key").asString("")
            if (display.isNotBlank() && group.any { !plant.at(it).isMissingNode } &&
                ("/json/$key" in touched || group.any(touched::contains)))
                add(Finding("WARNING","/json/$key","Cocokkan teks tampilan dengan batas EcoCrop."))
        }
        if (plant.has("ecocrop") && plant.at(PlantFields.name)!=plant.at(PlantFields.derived))
            add(Finding(if (touched.any { it.startsWith("/ecocrop/") }) "ERROR" else "WARNING",PlantFields.derived,"Periksa kecocokan spesies."))
    }
}
