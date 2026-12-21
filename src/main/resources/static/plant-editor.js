import {recover,guardDraft} from './plant-recovery.js'
import {sourcesForm,difference} from './plant-sources.js'
import {node,button,value,link,compare,loginLink} from './shared.js'
import {byPath} from './plant-fields.js'
import {evaluate} from './plant-editor-state.js'
import {plantForm} from './plant-form.js'
import {imageTools} from './plant-images.js'
import {api} from './contribution-api.js'

function freeze(data) {
    if (data && typeof data==='object') {
        Object.values(data).forEach(freeze)
        Object.freeze(data)
    }
    return data
}
export function openEditor(options) {
    freeze(options.data)
    return recover(options,(state,store,status)=>start(options,state,store,status))
}

function start({content,data,pid,prior,navigate,reloadHead},state,store,draft) {
    const editor = node('div')
    editor.id = 'editor'
    const summaryErrors = node('section',null,'notice')
    summaryErrors.id = 'errorSummary'
    summaryErrors.setAttribute('aria-labelledby','errorSummaryTitle')
    summaryErrors.tabIndex = -1
    summaryErrors.hidden = true
    const form = plantForm(editor,state,changed)
    const images = new Map()
    for (const [path,{box,control}] of form.controls) {
        const field = byPath.get(path)
        if (field.type !== 'image') continue
        const tools = imageTools(field,control,!!state.rawByPath[path])
        box.append(tools.element)
        images.set(path,tools)
    }
    const guard = guardDraft(state,store,images)
    editor.addEventListener('pendingphoto',guard.save)
    editor.addEventListener('focusout',store.flush)
    editor.addEventListener('sectionchange',guard.save)
    const bar = node('div',null,'editor-actions')
    const actions = node('div',null,'wrap actions')
    const cancel = button('Batal','cancel',()=>navigate(pid?'#plant/'+pid:''),'text')
    const count = node('span')
    const review = button('Tinjau perubahan','reviewChanges',()=>preview(),'primary')
    actions.append(draft,count,cancel,review)
    bar.append(actions)
    content.append(summaryErrors,editor,bar)
    const touched = new Set()
    const view = node('section',null,'stack')
    view.id = 'preview'
    view.hidden = true
    content.append(view)
    let lastControl, checked = false, evidence
    let locked
    async function send(submit) {
        if (state.sending || state.accepted) return
        const result = evaluate(data,state.rawByPath,state.removed)
        evidence = sources.update()
        if (Object.keys(result.errors).length || Object.keys(evidence.issues).length ||
            Object.keys(state.conflicts).length || !result.operations.length) return back()
        const body = {kind:prior?.kind || (pid?'UPDATE':'CREATE'),title:state.title,
            description:state.description,operations:result.operations,references:evidence.mapped}
        if (pid) Object.assign(body,{plantId:pid,baseVersion:data.version})
        if (state.confirmSpecies) body.confirmSpecies = true
        if (prior) Object.assign(body,{attempt:prior.attempt,sequence:prior.sequence})
        const signature = JSON.stringify(body)
        if (locked?.signature!==signature) {
            locked = {signature,key:!locked && state.uncertainKey && state.version===data.version ?
                state.uncertainKey : crypto.randomUUID(),body}
        }
        const url = '/api/contributions'+(prior?'/'+prior.id+'/resubmit':'')
        const feedback = node('div',null,'notice')
        feedback.tabIndex = -1
        view.querySelector('.notice')?.remove()
        view.lastChild.before(feedback)
        view.querySelector('#backToForm').disabled = submit.disabled = state.sending = true
        state.uncertainKey = locked.key
        guard.save()
        store.flush()
        feedback.textContent = 'Mengirim usulan…'
        try {
            const receipt = await api(url,locked.body,{key:locked.key})
            if (receipt.status!=='PENDING' || !receipt.id) {
                feedback.textContent = receipt.status==='STALE' ? 'Usulan kedaluwarsa. Periksa versi terbaru.' :
                    'Status pengiriman belum diketahui. Periksa Usulan saya.'
                feedback.focus()
                return
            }
            state.accepted = true
            store.clear()
            const success = node('h2','Usulan diterima untuk ditinjau. Data terbit belum berubah.','success')
            success.tabIndex = -1
            view.replaceChildren(success,link('Lihat usulan saya','/me#'+encodeURIComponent(receipt.id),'receiptLink'))
            success.focus()
        } catch (error) {
            if (!error.uncertain) state.uncertainKey = null
            if (error.status===422) {
                const path = byPath.has(error.path) ? error.path :
                    ({'/title':'title','/description':'description','/references/url':'url'})[error.path] || 'addReference'
                back(path)
                form.update(state.operations,{[path]:error.message})
                errorsFor({[path]:error.message},true)
                return
            }
            feedback.textContent = error.uncertain ?
                'Status pengiriman belum diketahui. Periksa Usulan saya atau coba lagi dengan perubahan yang sama.' : error.message
            if (error.status===401) feedback.append(' ',loginLink('Masuk kembali'))
            if (error.status===409) {
                feedback.append(' ',button('Periksa versi terbaru',null,async ()=>{
                    store.flush()
                    if (store.saved()) await reloadHead()
                    else feedback.textContent = 'Salin perubahan Anda sebelum memuat ulang halaman.'
                }))
            }
            feedback.focus()
        } finally {
            state.sending = false
            submit.disabled = false
            const previous = view.querySelector('#backToForm')
            if (previous) previous.disabled = false
            if (!state.accepted) {guard.save(); store.flush()}
        }
    }
    const sources = sourcesForm(form,state,changed)
    editor.addEventListener('focusin',e=>{
        if (e.target.matches('input,textarea,select') && e.target.id!=='jump') lastControl = e.target
    })
    function changed(path,blur) {
        if (blur) touched.add(path)
        if (!state.sending) {
            if (!blur) state.uncertainKey = null
            images.get(path)?.refresh()
            refresh()
            guard.save()
            if (blur) store.flush()
        }
    }
    function errorsFor(entries,focus) {
        summaryErrors.hidden = !Object.keys(entries).length
        const heading = node('h2','Periksa kembali isian')
        heading.id = 'errorSummaryTitle'
        summaryErrors.replaceChildren(heading)
        for (const [path,text] of Object.entries(entries)) {
            const a = link([byPath.get(path)?.title,text].filter(Boolean).join(' · '),'#'+(form.controls.get(path)?.control.id || path))
            a.onclick = e=>{ e.preventDefault(); form.focus(path) }
            summaryErrors.append(a)
        }
        if (focus) summaryErrors.focus()
    }
    function refresh() {
        const {operations,errors} = evaluate(state.base,state.rawByPath,state.removed)
        for (const path in state.conflicts) errors[path] = 'Bandingkan perubahan dan pilih nilai.'
        Object.assign(state,{operations,errors})
        evidence = sources.update()
        const visible = Object.fromEntries(Object.entries(errors).filter(([path])=>checked || touched.has(path)))
        for (const path in state.conflicts) visible[path]=errors[path]
        form.update(operations,visible)
        if (checked) errorsFor(visible)
        count.textContent = operations.length+' perubahan'
        const signature = JSON.stringify([operations,evidence.missing])
        if (signature===state.signature) return
        state.signature = signature
        form.summary.replaceChildren(node('h3','Ringkasan usulan'),node('p',operations.length+' kolom diubah','subtle'))
        for (const operation of operations) {
            const row = node('div',null,'change')
            row.append(node('strong',byPath.get(operation.path).title),node('span',difference(data,operation)))
            form.summary.append(row)
        }
        if (evidence.missing.length) {
            const need = node('div',null,'warning')
            need.append(node('strong','Sumber diperlukan'),node('p','Cantumkan tabel atau halaman.'),
                button('Tambah sumber',null,()=>sources.add(evidence.missing[0]),'text'))
            form.summary.append(need)
        }
    }
    function back(target) {
        view.hidden = true
        editor.hidden = bar.hidden = false
        if (target) form.focus(target)
        else if (lastControl?.isConnected) {
            if (lastControl.name) form.focus(lastControl.name)
            else if (lastControl.closest('[hidden]')) form.focus(lastControl.id)
            else lastControl.focus()
        } else form.select(state.section)
    }
    function preview() {
        checked = true
        refresh()
        const issues = {...state.errors}
        if (!state.operations.length && !Object.keys(issues).length) issues.jump = 'Ubah setidaknya satu kolom.'
        for (const [path,tools] of images) if (tools.pending()) issues[path]='Simpan foto pribadi atau batalkan pilihan.'
        if (Object.keys(issues).length) return errorsFor(issues,true)
        const heading = node('h2','Tinjau perubahan')
        heading.tabIndex = -1
        view.replaceChildren(heading,node('p','Data terbit tetap sama hingga peninjau menyetujui usulan ini.','subtle'))
        if (state.title) view.append(node('h3',state.title))
        if (state.description) view.append(node('p',state.description))
        for (const op of state.operations) {
            const field = byPath.get(op.path)
            const row = node('div',null,'preview-change')
            if (field.type==='textarea') {
                row.append(compare(op.path,{'Terbit sekarang':value(data,op.path),'Usulan Anda':op.op==='REMOVE'?'Dihapus':op.value}))
            } else row.append(node('strong',field.title+' · '+difference(data,op)+(field.unit?' '+field.unit:'')))
            for (const ref of evidence.mapped.filter(r=>r.fieldPaths.includes(op.path))) {
                row.append(node('p',[ref.title,ref.locator,ref.context,ref.publisher,ref.year,ref.method,
                    ref.creator,ref.permission,ref.url].filter(Boolean).join(' · ')))
            }
            view.append(row)
        }
        const incomplete = Object.entries(evidence.issues)
        if (incomplete.length) {
            const missing = node('div',null,'warning')
            for (const [key,text] of incomplete) missing.append(button(text,null,()=>back(key),'text'))
            view.append(missing)
        }
        const submit = button(prior?'Kirim ulang':'Kirim usulan','submit',()=>send(submit),'primary')
        submit.disabled = !!incomplete.length
        const buttons = node('div',null,'actions')
        buttons.append(button('Kembali ke formulir','backToForm',()=>back()),submit)
        view.append(buttons)
        editor.hidden = bar.hidden = true
        view.hidden = false
        heading.focus()
    }
    for (const [path,{before,current,proposed}] of Object.entries(state.conflicts)) {
        const field = form.controls.get(path)
        if (!field) continue
        const conflict = node('div',null,'warning')
        const keep = button('Pakai nilai terbit',null,()=>field.undo.click())
        const propose = button('Ajukan lagi dengan sumber',null,()=>{
            delete state.conflicts[path]
            conflict.remove()
            changed(path,true)
            field.control.focus()
        })
        const choices = node('div',null,'actions')
        choices.append(keep,propose)
        field.undo.addEventListener('click',()=>conflict.remove())
        conflict.append(compare(path,{'Saat mulai':before,'Terbit sekarang':current,'Usulan Anda':proposed}),choices)
        field.box.append(conflict)
        const parent = field.box.closest('details')
        if (parent) parent.open = true
    }
    refresh()
    guard.save()
    function measure() {
        const h = bar.offsetHeight
        const short = (visualViewport?.height || innerHeight)<560 || h>125
        bar.classList.toggle('flow',short)
        document.documentElement.style.setProperty('--bar',short?'0px':h+'px')
    }
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    visualViewport?.addEventListener('resize',measure)
    return {
        leave:guard.leave,
        dispose() {
            guard.dispose()
            observer.disconnect()
            visualViewport?.removeEventListener('resize',measure)
            document.documentElement.style.removeProperty('--bar')
            form.dispose()
            images.forEach(t=>t.dispose())
        }
    }
}
