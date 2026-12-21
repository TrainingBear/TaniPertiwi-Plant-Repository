import { $, session, node, input, link, button, check, fold, compare, value, date, status, report, api, boot, confirmDialog } from './shared.js'
import { fields, byPath, format } from './plant-fields.js'
import { supported } from './contribution-api.js'

const admin = location.pathname === '/admin'
const base = admin ? '/api/admin/contributions' : '/api/me/contributions'
const content = $('#content')
const labels = {PENDING:'Menunggu tinjauan',IN_REVIEW:'Sedang ditinjau',CHANGES_REQUESTED:'Perlu perbaikan',
    APPROVED:'Disetujui',REJECTED:'Ditolak',WITHDRAWN:'Ditarik'}
Object.assign(labels,{CLAIM:'Peninjauan dimulai',REASSIGN:'Peninjau diganti',RELEASE:'Penugasan dilepas',
    SUBMIT:'Diajukan',RESUBMIT:'Diajukan kembali',MERGE:'Diterbitkan',COMMENT:'Komentar',STALE:'Usulan kedaluwarsa'})
const fieldName = path => byPath.get(path)?.title || path
const active = ['PENDING','IN_REVIEW','CHANGES_REQUESTED']
const filters = $('#filters')
let loading = 0
let listing = 0
function setup() {
    $('.skip').onclick = event => {
        event.preventDefault()
        $('#main').focus()
    }
    if (admin) {
        $('#heading').textContent = 'Tinjau usulan'
        $('#exports').append(link('Arsip JSON',base+'/export.json'),link('Arsip CSV',base+'/export.csv'))
        const filter = fold('Filter antrean')
        filter.append(input('Jenis','category','',[['','Semua'],['CREATE','Tanaman baru'],['UPDATE','Koreksi'],['REVERT','Pemulihan']]),
            input('Penugasan','assignment','',[['','Semua'],['free','Belum diambil'],['mine','Milik saya'],['legacy','Karantina lama']]),
            input('Tanaman (UUID)','plant'),input('Penulis (UUID)','author'),
            check('Konflik nilai','conflicts'),check('Bukti belum lengkap','evidenceGap'))
        filters.append(filter)
    }
    filters.append(input('Status usulan','state','',[[ '',admin ? 'Semua yang terbuka' : 'Semua'],...Object.entries(labels).slice(0,6),['ALL','Termasuk arsip']]))
    filters.onsubmit = e => { e.preventDefault(); refresh() }
    filters.onchange = refresh
    $('#refresh').onclick = refresh
    window.onhashchange = () => {
        status()
        open().catch(e=>report(e,refresh))
    }
}
async function list(cursor) {
    const request = ++listing
    const params = new URLSearchParams()
    params.set('status',$('#state').value)
    if (admin) for (const ctrl of filters.querySelectorAll('details input,details select')) {
        if (ctrl.type==='checkbox' ? ctrl.checked : ctrl.value) params.set(ctrl.id,ctrl.type==='checkbox' ? 'true' : ctrl.value)
    }
    if (cursor) params.set('cursor',cursor)
    const page = await api(base+'?'+params)
    if (request!==listing) return
    if (!cursor) {
        $('#queue').replaceChildren()
        $('#count').textContent = page.count+' usulan'
    }
    if (!page.items.length) $('#queue').append(node('p','Tidak ada usulan. Periksa filter atau kembali ke katalog.'))
    for (const row of page.items) {
        const item = link('', '#'+row.id)
        item.className = 'row'
        item.dataset.item = row.id
        if (location.hash.slice(1)===row.id) item.setAttribute('aria-current','true')
        const sections = row.sections.map(key=>key==='json' ? 'Profil dan perawatan' : 'EcoCrop')
        item.append(node('strong',row.title),node('span',labels[row.status]+' · Percobaan '+row.attempt),
            node('small',[date(row.updatedAt),labels[row.lastEvent],...sections].filter(Boolean).join(' · ')),node('small',row.id))
        if (row.feedback && ['CHANGES_REQUESTED','REJECTED'].includes(row.status)) item.append(node('span',row.feedback))
        if (row.quarantine || row.conflicted || row.evidenceGap) item.append(node('span',
            row.quarantine ? 'Karantina' : row.conflicted ? 'Konflik nilai' : 'Perlu bukti','error'))
        $('#queue').append(item)
    }
    if (page.next) $('#queue').append(button('Berikutnya',null,async el=>{ await list(page.next); el.remove() }))
}
async function refresh() {
    const request = loading
    try {
        status('Memuat usulan…')
        await list()
        if (request!==loading) return
        await open()
        status()
    }
    catch (error) { report(error,refresh) }
}
async function open() {
    const request = ++loading
    const id = location.hash.slice(1)
    $('#main').classList.toggle('selected',!!id)
    if (!id) {
        delete content.dataset.loaded
        document.title = $('#heading').textContent+' · Tani Pertiwi'
        $('#queue [aria-current]')?.focus()
        content.replaceChildren(node('h2','Pilih usulan'),node('p','Buka usulan untuk melihat perubahan, sumber dan diskusi.'))
        return
    }
    if (content.dataset.loaded!==id) {
        content.replaceChildren(link('Kembali ke daftar usulan','#'),node('p','Memuat usulan…'))
        content.dataset.loaded = id
    }
    if (!/^[\da-f-]{36}$/i.test(id)) throw new Error('Tautan tidak valid. Pilih usulan dari daftar.')
    const d = await api((admin ? base : '/api/contributions')+'/'+id+(admin ? '/diff' : ''))
    if (request !== loading || location.hash.slice(1)!==id) return
    for (const row of document.querySelectorAll('[data-item]')) {
        if (row.dataset.item === id) row.setAttribute('aria-current','true')
        else row.removeAttribute('aria-current')
    }
    if (id!==d.id || !admin && !d.mine) throw new Error('Usulan tidak tersedia. Pilih usulan lain.')
    const pending = active.includes(d.status) && !d.quarantine && supported('review')
    const assigned = admin && pending && !d.mine && d.assignedToMe && d.status === 'IN_REVIEW'
    const current = d.attempts.at(-1)
    const version = {attempt:d.attempt,sequence:d.sequence}
    const note = input('Catatan keputusan untuk penulis','note',$('#note')?.value,'long')
    note.firstElementChild.maxLength = 2000
    const conflict = d.mergeStatus==='CONFLICTED' || d.conflicts?.length
    const invalid = d.result==='INVALID_CANDIDATE' || d.validation?.some(item=>item.level==='ERROR')
    const canApprove = assigned && d.result==='READY' && d.reviewToken && !invalid && !conflict
    const context = {pending,current,conflict,invalid,canApprove}
    const outcome = renderOverview(d,context)
    renderAssignment(d,pending,assigned,note,command)
    const decisions = renderChanges(d,context)
    if (assigned) renderDecision(note,canApprove,command)
    renderDiscussion(d,context,outcome,version)

    async function command(op) {
        if (request!==loading || location.hash.slice(1)!==id) return
        const field = note.querySelector('textarea')
        const reason = field.value.trim()
        const warning = d.validation?.some(item => item.level==='WARNING')
        if (!reason && (['reject','request-changes','reassign'].includes(op) || op==='approve' && warning)) {
            const message = node('p','Kesalahan. Tulis alasan keputusan sebelum melanjutkan.','error')
            message.id = 'noteError'
            $('#noteError')?.remove()
            note.after(message)
            field.setAttribute('aria-invalid','true')
            const hint = field.getAttribute('aria-describedby')
            field.setAttribute('aria-describedby',message.id)
            field.oninput = () => {
                if (!field.value.trim()) return
                message.remove()
                field.removeAttribute('aria-invalid')
                if (hint) field.setAttribute('aria-describedby',hint)
                else field.removeAttribute('aria-describedby')
            }
            field.focus()
            return
        }
        const body = {...version}
        if (!['claim','release'].includes(op)) body.note = reason
        if (op==='approve') {
            if (!canApprove || content.querySelector('[data-verify]:not(:checked)')) return
            Object.assign(body,{expectedHeadVersion:d.headVersion,
                reviewToken:d.reviewToken,fields:decisions})
        }
        if (op==='reject' && !confirm('Tolak usulan ini secara permanen?')) return
        const controls = content.querySelectorAll('button:enabled, [data-verify]:enabled')
        controls.forEach(el=>el.disabled=true)
        try {
            await api(base+'/'+id+'/'+op,body)
        } catch (error) {
            if (request!==loading) return
            // A stale decision can only be retried by reading a new diff. Keep
            // the old controls disabled even when that GET fails.
            if (error.status===409 || error.uncertain) {
                return refreshDecision(error.message+' Periksa kembali dan pilih keputusan baru.')
            }
            controls.forEach(el=>el.disabled=false)
            report(error)
            if (error.path==='/note') field.focus()
            return
        }
        if (request!==loading) return
        field.value = ''
        await refreshDecision()
        const previousScroll = $('#queue').scrollTop
        await list()
        $('#queue').scrollTop = previousScroll
    }
    async function refreshDecision(warning) {
        if (location.hash.slice(1)!==id) return
        try {
            await open()
            if (location.hash.slice(1)!==id) return
            if (warning) report(new Error(warning))
            else status('Keputusan tersimpan.')
        } catch (error) {
            report(error,()=>refreshDecision(warning))
        }
    }
}

function renderOverview(d,{pending,current,conflict,invalid}) {
    const title = node('h2',d.title)
    const submitted = current.submittedAt ? date(current.submittedAt) : null
    content.replaceChildren(link('Kembali ke daftar usulan','#','backToQueue'),
        title,node('p',[labels[d.status],'Percobaan '+d.attempt,submitted].filter(Boolean).join(' · '),'subtle'))
    document.title = d.title+' · Tani Pertiwi'
    title.tabIndex = -1
    title.focus({preventScroll:true})
    window.scrollTo(0,0)
    if (active.includes(d.status) && !supported('review')) content.append(node('p',
        'Usulan hanya dapat dibaca. Muat ulang halaman untuk memeriksa akses.','warning'))
    const outcome = d.activity.findLast(item=>item.attempt===d.attempt && item.event===d.status && item.reason)
    if (outcome) {
        const feedback = node('section',null,d.status==='CHANGES_REQUESTED' ? 'warning' : 'decision')
        feedback.append(node('h3','Catatan peninjau'),node('p',outcome.reason))
        content.append(feedback)
    }
    if (pending && d.mine && d.status==='CHANGES_REQUESTED' && supported('typedContributions')) {
        const revise = link('Perbaiki dan kirim ulang','/#resubmit/'+d.id,'resubmit')
        revise.className = 'primary'
        content.append(revise)
    }
    content.append(node('p',d.description))
    if (d.plantId) content.append(link('Buka tanaman · v'+d.headVersion,'/#plant/'+d.plantId))
    if (d.status==='APPROVED' && d.plantId && d.approvedVersion) {
        content.append(link('Lihat revisi '+d.approvedVersion,'/#history/'+d.plantId+'/'+d.approvedVersion))
    }
    if (d.quarantine) content.append(node('p','Arsip dikunci. Periksa pemilik atau sasaran usulan ('+d.quarantine+').','error'))
    if (d.mergeStatus==='BASE_UNAVAILABLE' && pending) content.append(node('p','Versi dasar tidak tersedia. Ajukan kembali dari versi terbaru.','error'))
    if (pending && d.mergeStatus==='AUTO_MERGEABLE' && d.head && d.base) {
        const updates = node('div',null,'warning')
        updates.append(node('strong','Data terbit berubah. Periksa hasil gabungan.'))
        for (const {path,title,unit} of fields) {
            const start = format(path,value(d.base,path))
            const now = format(path,value(d.head,path))
            if (start !== now && !current.changes.some(c=>c.path===path)) {
                updates.append(node('p',[title,start+' → '+now,unit].filter(Boolean).join(' · ')))
            }
        }
        content.append(updates)
    }
    if (d.result==='ALREADY_APPLIED' && pending) content.append(node('p','Semua perubahan sudah diterbitkan. Tarik atau tolak usulan duplikat.'))
    if (pending && invalid) content.append(node('p',
        'Gabungan perubahan tidak valid. Perbaiki nilai yang bertentangan sebelum seluruh usulan dapat diterbitkan.','notice'))
    if (pending && conflict) content.append(node('p',d.mine
        ? 'Konflik nilai. Bandingkan usulan Anda dengan data terbit sebelum mengirim ulang.'
        : 'Konflik nilai. Minta penulis memeriksa nilai yang berubah. Seluruh usulan tertahan.','notice'))
    return outcome
}

function renderAssignment(d,pending,assigned,note,command) {
    if (!admin || !pending || assigned) return
    if (d.mine) content.append(node('p','Usulan Anda memerlukan pengelola lain.'))
    else if (d.status==='PENDING') {
        content.append(button('Ambil untuk ditinjau','claim',()=>command('claim'),'primary'))
    } else if (d.status==='IN_REVIEW') {
        content.append(note,button('Ambil alih dengan alasan','reassign',()=>command('reassign')))
    }
}

function renderChanges(d,{current,pending,conflict,canApprove}) {
    const decisions = []
    for (const change of current.changes) {
        const path = change.path
        const entries = {'Saat mulai':change.before,'Terbit sekarang':value(d.head,path),
            [d.mine ? 'Usulan Anda' : 'Usulan penulis']:change.op==='REMOVE' ? 'Dihapus' : change.value}
        if (pending && !conflict && d.candidate) entries['Hasil gabungan'] = value(d.candidate,path)
        const group = compare(path,entries)
        if (['decimal','integer'].includes(byPath.get(path)?.type)) group.classList.add('numeric')
        if (path.startsWith('/ecocrop/')) group.append(node('small','Dapat memengaruhi rekomendasi tanaman.'))
        if (pending && d.conflicts?.some(c=>c.path===path)) group.append(node('strong','Konflik','error'))
        if (['/json/thumbnail','/json/fullsize'].includes(path) && change.value?.startsWith('/api/images/'))
            group.append(link('Lihat gambar',change.value))
        const refs = d.references.filter(ref=>ref.fieldPaths.includes(path))
        for (const ref of refs) {
            group.append(node('p',[ref.title,ref.publisher,ref.year,ref.locator,ref.context,ref.method,ref.creator,ref.permission].filter(Boolean).join(' · ')))
            if (ref.kind==='AI_GENERATED') group.append(node('strong','Hasil AI perlu bukti dari sumber lain.','error'))
            if (/^https?:\/\//i.test(ref.url)) {
                const source = link(ref.url,ref.url)
                source.rel = 'noreferrer'
                group.append(source)
            }
            if (ref.privateNotes && (admin || d.mine)) group.append(node('small','Catatan pribadi · '+ref.privateNotes))
        }
        if (canApprove && path!=='/ecocrop/ScientificName' && d.changes?.some(c=>c.path===path)) {
            const editorial = byPath.get(path)?.requiredEvidence===false
            const decision = check(editorial ? 'Saya sudah memeriksa kesamaan makna.' : 'Saya memverifikasi nilai, satuan dan sumber di atas.')
            decision.firstChild.dataset.verify = path
            group.append(decision)
            decisions.push({path,decision:editorial?'REVIEWED':'VERIFIED',evidenceIds:refs.map(r=>r.id)})
        }
        content.append(group)
    }
    if (pending) for (const finding of d.validation || []) {
        const error = finding.level==='ERROR'
        const label = fieldName(finding.path)
        content.append(node('p',(error ? 'Kesalahan' : 'Peringatan')+' · '+label+' · '+finding.message,
            error ? 'notice' : 'warning'))
    }
    return decisions
}

function renderDecision(note,canApprove,command) {
    const actions = node('div',null,'actions')
    const approve = button('Setujui dan terbitkan','approve',()=>command('approve'),'primary')
    const hint = node('p',null,'subtle')
    hint.id = 'approvalHint'
    approve.setAttribute('aria-describedby',hint.id)
    function enable() {
        const missing = content.querySelector('[data-verify]:not(:checked)')
        approve.disabled = !canApprove || !!missing
        hint.textContent = !canApprove ? 'Persetujuan ditahan. Minta perbaikan atau muat ulang perbandingan.' :
            missing ? 'Periksa setiap nilai dan tandai keputusan Anda.' : 'Persetujuan akan menambah satu revisi.'
    }
    content.querySelectorAll('[data-verify]').forEach(el=>el.onchange=enable)
    enable()
    actions.append(button('Minta perbaikan','request-changes',()=>command('request-changes'),canApprove ? '' : 'primary'),
        button('Tolak','reject',()=>command('reject'),'danger'),approve)
    const guidance = node('small','Alasan wajib untuk penolakan, permintaan perbaikan atau peringatan.')
    guidance.id = 'noteHint'
    note.firstElementChild.setAttribute('aria-describedby',guidance.id)
    content.append(note,guidance,actions,hint,
        button('Lepas penugasan','release',()=>command('release'),'text'))
}

function renderDiscussion(d,{current,pending},outcome,version) {
    const id = d.id
    for (const attempt of d.attempts) {
        const old = attempt.attempt!==d.attempt
        const panel = fold('Percobaan '+attempt.attempt+(old ? ' · Digantikan' : ' · Diskusi'),!old)
        if (old) {
            panel.append(node('p',attempt.message))
            for (const c of attempt.changes) panel.append(compare(c.path,{'Saat mulai':c.before,Usulan:c.op==='REMOVE' ? 'Dihapus' : c.value}))
        }
        if (admin && attempt.legacy) panel.append(node('pre',JSON.stringify(attempt.snapshot,null,2)))
        if (old) for (const ref of attempt.references) panel.append(node('small',ref.title+' · '+ref.locator))
        for (const event of d.activity.filter(e=>e.attempt===attempt.attempt)) {
            panel.append(node('p',[date(event.createdAt),labels[event.event] || event.event,
                event!==outcome && event.reason].filter(Boolean).join(' · '),'subtle'))
        }
        for (const c of d.comments.filter(c=>c.attempt===attempt.attempt && (admin || !c.private))) {
            panel.append(node('strong',[c.private?'Khusus pengelola':c.author?'Penulis':'Peninjau',fieldName(c.path),
                date(c.createdAt)].filter(Boolean).join(' · ')),node('p',c.message))
        }
        content.append(panel)
    }
    if (pending) {
        content.append(input('Kolom diskusi','path',current.changes[0]?.path,[['','Umum'],...current.changes.map(c=>[c.path,fieldName(c.path)])]),
            input('Komentar','comment','','long'))
        if (admin) content.append(check('Catatan khusus pengelola','private'))
        content.append(button('Kirim komentar','reply',async () => {
            await api('/api/contributions/'+id+'/comments',{attempt:d.attempt,path:$('#path').value,
                message:$('#comment').value,private:!!$('#private')?.checked})
            await open()
        }))
        if (d.mine) {
            content.append(button('Tarik usulan','withdraw',async () => {
                if (!await confirmDialog('Tarik usulan?',
                    'Peninjauan akan berakhir. Anda perlu membuat usulan baru untuk mengajukan perubahan ini lagi.',
                    'Tarik usulan')) return
                await api('/api/contributions/'+id+'/withdraw',version)
                await refresh()
            },'danger'))
        }
    }
}

boot(async ()=>{
    if (!session.authenticated || admin && !session.admin) {
        $('main').hidden = true
        status(admin ? 'Halaman khusus pengelola. Masuk dengan akun pengelola.' : 'Masuk untuk melihat usulan Anda.')
        return
    }
    setup()
    await refresh()
})
