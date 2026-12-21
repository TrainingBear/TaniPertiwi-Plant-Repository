import { $, session, node, input, link, button, check, fold, compare, show, value, date,
    status, report, api, boot, evidence, loginLink } from './shared.js'
import {supported} from './contribution-api.js'
import {fields, format, byPath} from './plant-fields.js'

const content = $('#content')
const catalog = $('#catalog')
const search = $('#search')
const list = $('#plantList')
let searchRequest = 0, searchTimer, searchController, routeRequest = 0, routeController
let activeHash = '', selected, listScroll = 0, editor

function photo(src) {
    const box = node('div',null,'photo')
    box.setAttribute('aria-hidden','true')
    if (src && /^(https?:\/\/|\/api\/images\/)/.test(src)) {
        const img = node('img')
        img.alt = ''
        img.loading = 'lazy'
        img.referrerPolicy = 'no-referrer'
        img.onerror = ()=>img.remove()
        img.src = src
        box.append(img)
    }
    return box
}

function findPlants(delay = 0) {
    searchController?.abort()
    clearTimeout(searchTimer)
    const request = ++searchRequest
    const count = $('#count')
    count.textContent = 'Mencari…'
    searchTimer = setTimeout(async ()=>{
        searchController = new AbortController()
        try {
            const plants = await api('/api/plants?query='+encodeURIComponent(search.value),null,{signal:searchController.signal})
            if (request !== searchRequest) return
            list.replaceChildren()
            count.textContent = plants.length ? plants.length+' tanaman' : 'Tidak ada tanaman yang cocok'
            if (!plants.length) list.append(button('Hapus pencarian',null,()=>{
                search.value = ''
                search.focus()
                findPlants()
            }))
            for (const item of plants) {
                const row = node('div',null,'row')
                const identity = link('','#plant/'+encodeURIComponent(item.id))
                identity.dataset.plant = item.id
                identity.append(node('strong',item.commonName || item.scientificName || 'Tanpa nama'),
                    node('i',item.scientificName || 'Nama ilmiah belum tersedia'))
                const info = node('div')
                const stats = item.verificationSummary
                if (item.revisionCount != null) info.append(link(item.revisionCount+' revisi · '+
                    item.contributorCount+' kontributor','#history/'+item.id))
                if (stats) info.append(node('small',stats.verified+'/'+stats.eligible+' kolom terverifikasi'+
                    (stats.disputed ? ' · Disengketakan' : '')+(stats.incomplete ? ' · Perlu tinjauan' : '')))
                if (item.lastApprovedAt) info.append(node('small',date(item.lastApprovedAt)+' · '+item.lastContributorLabel))
                row.append(photo(item.image),identity,info)
                list.append(row)
            }
        } catch (e) {
            if (request !== searchRequest) return
            count.textContent = navigator.onLine ? 'Daftar gagal dimuat.' : 'Anda sedang luring. Periksa jaringan.'
            list.replaceChildren(button('Coba lagi',null,()=>findPlants()))
        }
    },delay)
}

function identity(data,pid) {
    const title = data.json.common_name || data.json.nama_ilmiah || (pid ? 'Tanpa nama' : 'Tanaman baru')
    document.title = title+' · Tani Pertiwi'
    const head = node('div',null,'identity')
    const name = node('div')
    name.append(node('h1',title),node('i',data.json.nama_ilmiah || 'Nama ilmiah belum tersedia'))
    head.append(photo(data.json.thumbnail),name)
    if (pid) {
        const version = node('div',null,'version')
        version.append(node('strong','Versi dasar '+data.version),link('Lihat riwayat','#history/'+pid))
        head.append(version)
    }
    return head
}

function readPlant(data,pid) {
    const details = node('div',null,'reading')
    const actions = node('div',null,'actions')
    if (data.ambiguous) actions.append(node('p','Ada beberapa sumber EcoCrop. Pengelola perlu memeriksa tautan sebelum Anda menyunting.','warning'))
    else if (supported('typedContributions')) actions.append(button('Usulkan perubahan','editPlant',()=>navigate('#edit/'+pid),'primary'))
    else if (!session.authenticated && !session.unknown) actions.append(loginLink('Masuk untuk mengusulkan perubahan'))
    else actions.append(node('p','Penyuntingan belum tersedia. Periksa sesi Anda.'))
    const facts = node('dl',null,'fields')
    for (const field of fields) {
        const stored = value(data,field.path)
        if (stored == null || stored === '') continue
        const pair = node('div')
        pair.append(node('dt',field.title),node('dd',[format(field.path,stored),field.unit].filter(Boolean).join(' ')))
        facts.append(pair)
    }
    details.append(actions,node('h2','Data terbit'),facts)
    for (const [key,label] of [['ph','pH'],['temp','Suhu']]) {
        if (data.json[key]) details.append(node('p',label+' dalam deskripsi lama · '+data.json[key],'subtle'))
    }
    details.append(node('small','ID tanaman '+pid+' · '+(data.ecocrop ? 'Terhubung ke EcoCrop' : 'Belum terhubung ke EcoCrop')))
    content.append(details)
}

async function showPlant(mode,id,request,signal) {
    const editing = ['edit','new','resubmit'].includes(mode) && supported('typedContributions')
    if (!editing && ['new','resubmit'].includes(mode)) throw new Error('Masuk kembali untuk membuat usulan.')
    const prior = mode==='resubmit' ? await api('/api/contributions/'+encodeURIComponent(id),null,{signal}) : null
    if (prior && (prior.id!==id || !prior.mine || prior.status!=='CHANGES_REQUESTED'))
        throw new Error('Usulan ini tidak dapat diubah. Periksa Usulan saya.')
    const pid = prior ? prior.plantId : mode==='new' ? null : id
    const data = await api(pid ? '/api/plants/by-id/'+encodeURIComponent(pid) : '/api/plants/template',null,{signal})
    if (request !== routeRequest) return
    if (pid && data.json?.id !== pid) throw new Error('ID tanaman tidak cocok. Kembali ke daftar dan pilih ulang.')
    content.replaceChildren(identity(data,pid))
    content.dataset.loaded = location.hash
    if (editing && !data.ambiguous) {
        const {openEditor} = await import('./plant-editor.js')
        if (request!==routeRequest) return
        editor = openEditor({content,data,pid,prior,id,navigate,reloadHead:route})
    } else readPlant(data,pid)
    content.focus({preventScroll:true})
}

async function route() {
    const [mode,id,version] = location.hash.slice(1).split('/')
    const request = ++routeRequest
    activeHash = location.hash
    routeController?.abort()
    routeController = new AbortController()
    editor?.dispose()
    editor = null
    content.replaceChildren()
    content.hidden = !mode
    catalog.hidden = !!mode
    status()
    if (!mode) {
        document.title = 'Daftar tanaman · Tani Pertiwi'
        scrollTo(0,listScroll)
        selected?.focus({preventScroll:true})
        return
    }
    scrollTo(0,0)
    status('Memuat tanaman…')
    try {
        if (mode === 'history') await timeline(id,routeController.signal,{version})
        else await showPlant(mode,id,request,routeController.signal)
        if (request === routeRequest) status()
    } catch (error) {
        if (request===routeRequest) report(error,route)
    }
}

async function navigate(hash) {
    if (editor && !await editor.leave()) return
    if (!activeHash) listScroll = scrollY
    if (hash === '#new') hash += '/'+crypto.randomUUID()
    window.history.pushState(null,'',hash || '/')
    await route()
}

boot(()=>{
    $('#newPlant').hidden = !supported('typedContributions')
    search.oninput = ()=>findPlants(180)
    findPlants()
    window.history.scrollRestoration = 'manual'
    document.addEventListener('click',async e=>{
        const a = e.target.closest('a[href]')
        if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button!==0 ||
            a.hash==='#main' || a.download || a.target) return
        if (a.pathname==='/' && a.origin===location.origin) {
            e.preventDefault()
            if (list.contains(a)) {
                selected?.removeAttribute('aria-current')
                selected = a
                a.setAttribute('aria-current','true')
            }
            await navigate(a.hash)
        } else if (editor && !a.pathname.includes('/export.')) {
            e.preventDefault()
            if (await editor.leave()) location.href = a.href
        }
    })
    $('#signOut')?.addEventListener('submit',async e=>{
        if (!editor) return
        e.preventDefault()
        if (await editor.leave(true)) e.target.submit()
    })
    window.onhashchange = async ()=>{
        if (editor && !await editor.leave()) {
            window.history.pushState(null,'',activeHash)
            return
        }
        await route()
    }
    return route()
})
async function timeline(pid, signal, {before,version,opener} = {}) {
    const url = '/api/plants/by-id/'+encodeURIComponent(pid)+'/revisions'
    const loadPage = cursor => api(url+(cursor ? '?before='+cursor : ''),null,{signal})
    let page = await loadPage(before)
    if (signal.aborted) return
    let earlierPage = false
    const target = Number(version)
    if (page.next && /^[1-9]\d*$/.test(version) && Number.isSafeInteger(target) && target < page.next) {
        // The cursor is exclusive. Start the older page at the linked revision.
        const earlier = await loadPage(target+1)
        if (signal.aborted) return
        if (earlier.items.some(item=>item.version===target)) {
            page = earlier
            earlierPage = true
        }
    }
    if (!opener) {
        content.replaceChildren(link('Kembali ke tanaman','#plant/'+pid),node('h1','Riwayat penerbitan'))
        if (earlierPage) {
            const latest = node('p')
            latest.append(link('Lihat revisi terbaru','#history/'+pid))
            content.append(latest)
        }
        if (version && !page.items.some(item=>version===String(item.version)))
            content.append(node('p','Revisi yang ditautkan tidak ditemukan.','warning'))
    }
    let firstSummary, linkedSummary
    for (const item of page.items) {
        const linked = version===String(item.version)
        const panel = fold('v'+item.version+' · '+item.label+' · '+date(item.publishedAt),linked)
        for (const change of item.changes) panel.append(compare(change.path,{Sebelum:change.before,Sesudah:change.value}))
        panel.append(button('Lihat asal data dan bukti',null,async el => {
            const detail = await api(url+'/'+item.version)
            if (!el.isConnected) return
            const changed = new Set(item.changes.map(change=>change.path))
            const states = {VERIFIED:'Terverifikasi',UNVERIFIED:'Belum terverifikasi',REVIEWED:'Ditinjau',
                DISPUTED:'Disengketakan',NEEDS_REVIEW:'Perlu tinjauan'}
            let firstHeading
            for (const field of detail.fields.sort((a,b)=>Number(changed.has(b.path))-Number(changed.has(a.path)))) {
                const citations = field.citations.map(c => [c.title,c.publisher,c.year,c.locator,c.creator].filter(Boolean).join(' · ')).join(', ')
                const heading = node('h3',field.path+' · v'+field.sourceVersion)
                firstHeading ??= heading
                panel.append(heading,
                    node('p',show(value(detail.snapshot,field.path))),node('small',[field.label,field.origin,states[field.verification],citations].filter(Boolean).join(' · ')))
            }
            if (!firstHeading) {
                firstHeading = node('p','Tidak ada rincian asal data atau bukti untuk revisi ini.')
                panel.append(firstHeading)
            }
            if (document.activeElement===el) {
                firstHeading.tabIndex = -1
                firstHeading.focus()
            }
            el.remove()
        }))
        if (session.admin && supported('review') && ['UPDATE','REVERT'].includes(item.type)) {
            panel.append(button('Pilih kolom untuk dipulihkan',null,async el => {
                const current = await api('/api/plants/by-id/'+pid)
                const fields = item.changes.filter(c=>c.path!=='/ecocrop/ScientificName')
                content.replaceChildren(link('Kembali ke tanaman','#plant/'+pid),node('h2','Pulihkan perubahan v'+item.version),
                    node('p','Kolom lain tetap mengikuti versi terbaru. Pengelola lain harus meninjau usulan ini.'))
                for (const [i,c] of fields.entries()) {
                    const now = value(current,c.path)
                    content.append(compare(c.path,{Diterbitkan:c.value,Sekarang:now,Pemulihan:c.before}),check('Pulihkan '+c.path,'restore'+i))
                    if (show(now)!==show(c.value)) content.append(node('p','Nilai ini sudah berubah. Periksa konflik.','error'))
                }
                const sources = evidence()
                const selected = () => fields.filter((c,i)=>$('#restore'+i).checked).map(c=>c.path)
                const selectedSources = () => sources.setPaths(selected())
                fields.forEach((c,i)=>$('#restore'+i).onchange=selectedSources)
                const species = check('Saya sudah mencocokkan spesies dan sumber untuk nama ini.','species')
                species.hidden = !fields.some(c=>c.path==='/json/nama_ilmiah')
                content.append(input('Alasan pemulihan','reason'),species,sources,button('Ajukan pemulihan',null,async () => {
                    const paths = selected()
                    if (!confirm('Kirim pilihan ini untuk peninjauan independen?')) return
                    const result = await api('/api/admin/plants/'+pid+'/reverts',{paths,version:item.version,
                        expectedHeadVersion:current.version,reason:$('#reason').value,references:sources.references(),confirmSpecies:$('#species').checked})
                    location.href = '/me#'+result.id
                },'primary'))
            }))
        }
        content.append(panel)
        firstSummary ??= panel.firstElementChild
        if (linked) linkedSummary = panel.firstElementChild
    }
    if (opener) {
        if (document.activeElement===opener) (firstSummary ?? content).focus()
        opener.remove()
    } else if (linkedSummary) linkedSummary.focus()
    else content.focus({preventScroll:true})
    if (page.next) {
        content.append(button('Revisi sebelumnya',null,async el=>{
            try { await timeline(pid,signal,{before:page.next,opener:el}) }
            catch (error) { if (!signal.aborted) throw error }
        }))
    }
}
