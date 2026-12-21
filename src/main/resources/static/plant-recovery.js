import {node,button,compare,session,confirmDialog,choose,value} from './shared.js'
import {byPath,rawValue} from './plant-fields.js'
import {draftStore} from './plant-drafts.js'
import {reconcile} from './plant-editor-state.js'

export function recover({data,content,pid,id,prior},start) {
    const status = node('span','Belum ada perubahan','subtle')
    status.id = 'draftStatus'
    const store = draftStore({account:session.account,pid,id,prior},text=>status.textContent=text)
    const saved = store.load()
    const last = prior?.attempts.at(-1)
    function begin(draft) {
        const state = {
            rawByPath:{},removed:[],references:prior?.references || [],originals:{},version:last?.baseVersion,
            section:pid?'ecocrop':'profile',title:prior?.title,description:prior?.description,
            ...draft,base:data,errors:{},operations:[]
        }
        if (!draft && last) {
            for (const change of last.changes) {
                if (change.path==='/ecocrop/ScientificName') continue
                state.originals[change.path] = change.before ?? null
                if (change.op==='REMOVE') state.removed.push(change.path)
                else state.rawByPath[change.path] = rawValue(change.path,change.value)
            }
        }
        state.conflicts = reconcile(data,state)
        if (draft && state.version!==data.version || Object.keys(state.conflicts).length)
            content.append(node('p','Versi terbit berubah. Bandingkan kembali perubahan dengan data terbaru.','warning'))
        if (draft?.needsReselect?.length)
            content.append(node('p','Berkas tidak disimpan dalam draf. Pilih ulang foto pada bagian Foto.','warning'))
        if (draft?.uncertainKey)
            content.append(node('p','Status pengiriman belum diketahui. Periksa Usulan saya sebelum mencoba lagi.','warning'))
        if (prior) {
            const note = node('div',null,'warning')
            note.append(node('h2','Perbaikan usulan · Percobaan '+prior.attempt))
            for (const item of prior.activity.filter(e=>e.attempt===prior.attempt && e.event==='CHANGES_REQUESTED'))
                note.append(node('p',item.reason))
            for (const c of prior.comments.filter(c=>c.attempt===prior.attempt && !c.private))
                note.append(node('p',[byPath.get(c.path)?.title,c.message].filter(Boolean).join(' · ')))
            content.append(note)
        }
        return start(state,store,status)
    }
    if (!saved) return begin()
    const panel = node('div',null,'stack')
    const diff = node('div')
    diff.hidden = true
    const actions = node('div',null,'actions')
    let instance
    function open(saved) {
        panel.remove()
        instance = begin(saved)
        content.focus()
    }
    actions.append(button('Lanjutkan draf','resumeDraft',()=>open(saved),'primary'),
        button('Lihat perbedaan',null,()=>{diff.hidden=!diff.hidden}),
        button('Hapus draf',null,async ()=>{
            if (await confirmDialog('Hapus draf?','Semua perubahan lokal akan hilang.','Hapus draf')) {
                store.clear()
                open()
            }
        },'danger'))
    for (const [path,before] of Object.entries(saved.originals)) {
        diff.append(compare(path,{'Saat mulai':before,'Terbit sekarang':value(data,path),
            'Usulan Anda':saved.removed.includes(path)?'Dihapus':saved.rawByPath[path]}))
    }
    panel.append(node('h2','Draf tersedia di tab ini'),node('p',saved.title),actions,diff)
    content.append(panel)
    return {leave:logout=>instance ? instance.leave(logout) : true,dispose:()=>instance ? instance.dispose() : store.dispose()}
}

export function guardDraft(state,store,images) {
    let dirty = false
    const pending = ()=>[...images].filter(([,x])=>x.pending()).map(([p])=>p)
    function save() {
        if (state.accepted) return
        const paths = [...Object.keys(state.rawByPath),...state.removed]
        const needsReselect = pending()
        dirty = !!(paths.length || needsReselect.length || state.references.length ||
            state.title || state.description || state.uncertainKey)
        if (!dirty) return store.clear()
        const originals = {}
        for (const path of paths) originals[path] = state.conflicts[path] ?
            state.conflicts[path].before : value(state.base,path) ?? null
        store.save({...state,originals,version:state.base.version,needsReselect})
    }
    function unload(event) {
        if (dirty && (!store.saved() || pending().length || state.sending)) {
            event.preventDefault()
            event.returnValue = true
        }
    }
    window.addEventListener('beforeunload',unload)
    return {
        save,
        async leave(logout) {
            if (state.sending) return false
            if (!dirty || state.accepted) return true
            store.flush()
            const text = pending().length ? 'Foto lokal harus dipilih ulang.' :
                logout ? 'Keluar akan menghapus draf di tab ini.' : 'Data terbit belum berubah.'
            const action = await choose('Tinggalkan formulir?',text,'Buang draf',
                store.saved() && !logout ? 'Simpan draf dan kembali' : null)
            if (!action) return false
            dirty = false
            if (action==='accept') store.clear()
            return true
        },
        dispose() {
            window.removeEventListener('beforeunload',unload)
            store.dispose()
        }
    }
}
