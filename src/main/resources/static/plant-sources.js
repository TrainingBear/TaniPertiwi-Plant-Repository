import {input,check,node,evidence,button,value} from './shared.js'
import {byPath,format} from './plant-fields.js'
import {safeImage} from './plant-editor-state.js'

const trustedKinds = ['FAO_ECOCROP','RESEARCH','GOVERNMENT','EXTENSION','FIELD_OBSERVATION']
const species = '/json/nama_ilmiah'

function complete(ref) {
    return ref.title && ref.locator && ref.context && (ref.kind!=='FIELD_OBSERVATION' || ref.method) &&
        (!ref.fieldPaths.some(p=>byPath.get(p)?.type==='image') || ref.creator && ref.permission) &&
        (!ref.url || (/^https?:/.test(ref.url) && safeImage(ref.url) && ref.url.length<=2048)) &&
        (!ref.year || (/^\d{1,4}$/.test(ref.year) && +ref.year>0 && +ref.year<=2100))
}

export function difference(base,{path,op,value:next}) {
    return format(path,value(base,path))+' → '+(op==='REMOVE' ? 'Dihapus' : format(path,next))
}

export function sourcesForm(form,state,changed) {
    const root = node('div',null,'stack')
    const title = input('Judul usulan','title',state.title)
    const reason = input('Alasan perubahan','description',state.description,'long')
    const confirm = check('Saya sudah mencocokkan spesies dan sumber untuk nama ini.','species')
    confirm.firstChild.checked = !!state.confirmSpecies
    const list = node('div')
    const refs = evidence(state.references)
    title.firstElementChild.maxLength = 180
    root.append(title,reason,confirm,node('h3','Kolom yang diubah'),list,
        node('p','Jelaskan perbaikan ejaan nama umum. Untuk perubahan lain, pilih kolom yang didukung tiap sumber. Hasil AI memerlukan sumber asli.','subtle'),refs)
    root.classList.add('source-form')
    form.panels.sources.append(root)
    form.panels.sources.closest('#editor').addEventListener('sectionchange',()=>{
        if (state.section==='sources' && !form.panels.sources.contains(root))
            form.panels.sources.firstChild.after(root)
    })
    root.oninput = ()=>changed()
    function add(path) {
        // Keep the citation fields alive across both layouts and the Sumber section.
        const target = form.controls.get(path).box
        form.focus(path)
        const group = target.closest('fieldset,details') || target
        group.after(root)
        refs.add(path)
    }
    function update() {
        const paths = state.operations.map(o=>o.path)
        confirm.hidden = !state.base.json.id || !paths.includes(species)
        refs.setPaths(paths)
        Object.assign(state,{title:title.firstElementChild.value,description:reason.firstElementChild.value,
            confirmSpecies:!confirm.hidden && confirm.firstChild.checked,references:refs.values()})
        const mapped = refs.references()
        const missing = paths.filter(path=>byPath.get(path).requiredEvidence &&
            !mapped.some(ref=>ref.fieldPaths.includes(path) && trustedKinds.includes(ref.kind) && complete(ref)))
        const issues = {}
        if (!state.title.trim()) issues.title = 'Isi judul usulan.'
        if (!state.description.trim()) issues.description = 'Jelaskan alasan perubahan.'
        if (!confirm.hidden && !state.confirmSpecies) issues.species = 'Konfirmasikan kecocokan spesies.'
        if (mapped.some(ref=>!complete(ref))) issues.source = 'Periksa judul, lokasi, konteks dan rincian sumber.'
        if (missing.length) issues.addReference = 'Cantumkan sumber asli untuk '+missing.map(p=>byPath.get(p).title).join(', ')+'.'
        list.replaceChildren()
        for (const path of paths) {
            const row = node('div',null,'actions')
            const required = byPath.get(path).requiredEvidence
            row.append(button(byPath.get(path).title,null,()=>form.focus(path),'text'),
                node('small',missing.includes(path)?'Sumber diperlukan':required?'Sumber dicantumkan':'Cukup dengan alasan'))
            list.append(row)
        }
        if (!paths.length) list.append(node('p','Belum ada perubahan. Pilih kolom yang ingin diperbaiki.'))
        return {issues,mapped,missing}
    }
    return {update,add}
}
