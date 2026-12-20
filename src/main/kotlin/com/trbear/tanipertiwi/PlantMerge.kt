package com.trbear.tanipertiwi

import tools.jackson.databind.JsonNode
import tools.jackson.databind.node.ObjectNode

data class MergePreview(val candidate: ObjectNode, val changes: List<ObjectNode>, val conflicts: List<ObjectNode>,
                        val validation: List<Finding>) {
    val status get() = when {
        conflicts.isNotEmpty() -> "FIELD_CONFLICT"
        changes.isEmpty() -> "ALREADY_APPLIED"
        validation.any { it.level=="ERROR" } -> "INVALID_CANDIDATE"
        else -> "READY"
    }
}

object PlantMerge {
    fun preview(base: ObjectNode,head: ObjectNode,proposal: ObjectNode): MergePreview {
        val candidate = head.deepCopy()
        val conflicts = mutableListOf<ObjectNode>()
        val identity = "/json/id"
        if (base.at(identity)!=head.at(identity) || base.at(identity)!=proposal.at(identity)) {
            conflicts.add(json.createObjectNode().put("path",identity))
            return MergePreview(candidate,emptyList(),conflicts,emptyList())
        }
        for (change in PlantFields.diff(base,proposal)) {
            val path = change.text("path")
            val before = base.at(path)
            val current = head.at(path)
            val value = proposal.at(path)
            val parent = path.substringBeforeLast('/')
            val unsafe = (base.at(parent).isObject && !head.at(parent).isObject) ||
                (!head.at(parent).isMissingNode && !head.at(parent).isObject)
            if (!unsafe && PlantFields.equivalent(path,current,value)) continue
            if (!unsafe && PlantFields.equivalent(path,before,current)) {
                PlantFields.write(candidate,path,value)
            } else {
                val conflict = json.createObjectNode().put("path",path)
                fun add(key: String,v: JsonNode) {
                    if (!v.isMissingNode) conflict.set(key,v)
                }
                add("base",before)
                add("current",current)
                add("proposed",value)
                conflicts.add(conflict)
            }
        }
        if (conflicts.isNotEmpty()) return MergePreview(head.deepCopy(),emptyList(),conflicts,emptyList())
        val changes = PlantFields.diff(head,candidate)
        return MergePreview(candidate,changes,conflicts,PlantValidation.check(candidate,changes.map { it.text("path") }.toSet()))
    }
}
