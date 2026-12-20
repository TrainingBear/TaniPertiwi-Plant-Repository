package com.trbear9.internal

import com.fasterxml.jackson.databind.ObjectMapper
import com.trbear9.plants.Evaluator
import com.trbear9.plants.parameters.SoilParameters
import com.trbear9.plants.parameters.blob.Plant
import com.trbear9.ui.model.PlantRepository
import com.trbear9.ui.model.Searcher
import com.trbear9.ui.model.plantRepository
import com.trbear9.ui.viewmodel.geo
import com.trbear9.ui.viewmodel.soil
import org.apache.commons.csv.CSVFormat
import org.junit.jupiter.api.Test
import java.io.File

class CompatibilityTest {
    @Test fun demo() {
        val dir = File("fixture")
        val mapper = ObjectMapper()
        val plants = mapper.readValue(File(dir,"plants.json"), Array<Plant>::class.java)
        val csv = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).build()
        val record = File(dir,"EcoCrop_DB.csv").reader().use { csv.parse(it).records.single() }
        val plant = plants.associateBy { it.nama_ilmiah.lowercase() }.getValue(record["ScientificName"].lowercase())
        check(plant.common_names=="Contoh")
        check(plant.plantCare.watering=="Pagi")
        plantRepository = PlantRepository.newInstance()
        plant.load(record)
        check(Searcher.search(plantRepository.plant.values,"TESTA").single() === plant)
        check(Searcher.search(plantRepository.plant.values,"contoh").single() === plant)
        soil=SoilParameters.ALLUVIAL
        geo.rainfall=600f
        geo.min=15f
        geo.max=25f
        geo.latitude=-7.0
        geo.altitude=200.0
        check(Evaluator.evaluate(plant)==9)
        soil=SoilParameters.LATERITE
        check(Evaluator.evaluate(plant)==7)
    }
}
