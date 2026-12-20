import { $, session, node, input, link, button, check, fold, compare, value, date, status, report, api, boot } from './shared.js'

const admin = location.pathname === '/admin'
const base = admin ? '/api/admin/contributions' : '/api/me/contributions'
const content = $('#content')
const labels = {PENDING:'Menunggu',IN_REVIEW:'Ditinjau',CHANGES_REQUESTED:'Perlu perbaikan',
    APPROVED:'Disetujui',REJECTED:'Ditolak',WITHDRAWN:'Ditarik'}
Object.assign(labels,{CLAIM:'Peninjauan dimulai',REASSIGN:'Peninjau diganti',RELEASE:'Penugasan dilepas',
    SUBMIT:'Diajukan',RESUBMIT:'Diajukan kembali',MERGE:'Diterbitkan',COMMENT:'Komentar'})
const closed = ['APPROVED','REJECTED','WITHDRAWN']
const filters = $('#filters')
let loading = 0
function setup() {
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
    window.onhashchange = () => open().catch(e=>report(e,refresh))
}
async function list(cursor) {
    const params = new URLSearchParams()
    params.set('status',$('#state').value)
    if (admin) for (const ctrl of filters.querySelectorAll('details input,details select')) {
        if (ctrl.type==='checkbox' ? ctrl.checked : ctrl.value) params.set(ctrl.id,ctrl.type==='checkbox' ? 'true' : ctrl.value)
    }
    if (cursor) params.set('cursor',cursor)
    const page = await api(base+'?'+params)
    if (!cursor) {
        $('#queue').replaceChildren()
        $('#count').textContent = page.count+' usulan'
    }
    if (!page.items.length) $('#queue').append(node('p','Tidak ada usulan. Periksa filter atau kembali ke katalog.'))
    for (const row of page.items) {
        const item = link('', '#'+row.id)
        item.className = 'row'
        item.dataset.item = row.id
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
    try { status('Memuat usulan…'); await list(); await open(); status() }
    catch (error) { report(error,refresh) }
}
async function open(preservedNote = '') {
    const request = ++loading
    const id = location.hash.slice(1)
    if (!id) {
        content.replaceChildren(node('h2','Pilih usulan'),node('p','Buka usulan untuk melihat perubahan, sumber dan diskusi.'))
        return
    }
    const d = await api((admin ? base : '/api/contributions')+'/'+id+(admin ? '/diff' : ''))
    if (request !== loading) return
    for (const row of document.querySelectorAll('[data-item]')) {
        if (row.dataset.item === id) row.setAttribute('aria-current','true')
        else row.removeAttribute('aria-current')
    }
    const pending = !closed.includes(d.status) && !d.quarantine
    const assigned = admin && d.assignedToMe && d.status === 'IN_REVIEW'
    const current = d.attempts.at(-1)
    const version = {attempt:d.attempt,sequence:d.sequence}
    const note = input('Catatan keputusan untuk penulis','note',preservedNote,'long')
    const decisions = []
    const previousScroll = $('#queue').scrollTop
    content.replaceChildren(node('h2',d.title),node('p',labels[d.status]+' · Percobaan '+d.attempt+' · '+d.id,'subtle'),node('p',d.description))
    content.focus()
    if (d.plantId) content.append(link('Buka tanaman · v'+d.headVersion,'/#plant/'+d.plantId))
    if (d.quarantine) content.append(node('p','Arsip dikunci. Periksa pemilik atau sasaran usulan ('+d.quarantine+').','error'))
    if (d.mergeStatus==='BASE_UNAVAILABLE' && pending) content.append(node('p','Versi dasar tidak tersedia. Ajukan kembali dari versi terbaru.','error'))
    if (pending && d.mergeStatus==='AUTO_MERGEABLE') content.append(node('p','Versi terbaru tetap memuat perubahan lain. Periksa hasil penggabungan.'))
    if (d.result==='ALREADY_APPLIED' && pending) content.append(node('p','Semua perubahan sudah diterbitkan. Tarik atau tolak usulan duplikat.'))
    if (pending && d.conflicts?.length) content.append(node('p','Konflik nilai. Penulis perlu memperbaiki usulan. Tidak ada perubahan yang diterbitkan.','error'))
    async function command(op) {
        const body = {...version,note:note.lastChild.value,expectedHeadVersion:d.headVersion,reviewToken:d.reviewToken}
        if (op==='approve') body.fields = decisions.map(f=>f())
        if (op==='reject' && !confirm('Tolak usulan ini secara permanen?')) return
        try {
            await api(base+'/'+id+'/'+op,body)
            await list()
            $('#queue').scrollTop = previousScroll
            await open()
            status('Keputusan tersimpan.')
        } catch (error) {
            if (error.status===409) {
                await open(body.note)
                report(new Error(error.message+' Periksa kembali dan pilih keputusan baru.'))
            } else {
                report(error)
                if (error.path==='/note') note.lastChild.focus()
            }
        }
    }
    const controls = node('div',null,'actions')
    function action(title,op,style) {
        const el = button(title,op,()=>command(op),style)
        controls.append(el)
        return el
    }
    if (admin && pending) {
        if (d.mine) controls.append(node('p','Usulan Anda memerlukan pengelola lain.'))
        else if (d.status==='PENDING') action('Ambil untuk ditinjau','claim','primary')
        else if (d.status==='IN_REVIEW') {
            if (assigned) action('Lepas penugasan','release')
            else { controls.append(note); action('Ambil alih dengan alasan','reassign') }
        }
    }
    content.append(controls)
    for (const change of current.changes) {
        const path = change.path
        const entries = {Dasar:change.before,Sekarang:value(d.head,path),Usulan:change.value}
        if (pending && d.candidate) entries.Hasil = value(d.candidate,path)
        const group = compare(path,entries)
        if (path.startsWith('/ecocrop/')) group.append(node('small','Dapat memengaruhi rekomendasi tanaman.'))
        if (pending && d.conflicts?.some(c=>c.path===path)) group.append(node('strong','Konflik','error'))
        if (['/json/thumbnail','/json/fullsize'].includes(path) && change.value?.startsWith('/api/images/'))
            group.append(link('Lihat gambar',change.value))
        const refs = d.references.filter(ref=>ref.fieldPaths.includes(path))
        for (const ref of refs) {
            group.append(node('p',[ref.title,ref.publisher,ref.year,ref.locator,ref.context,ref.method,ref.creator,ref.permission].filter(Boolean).join(' · ')))
            if (ref.kind==='AI_GENERATED') group.append(node('strong','Hasil AI perlu bukti dari sumber lain.','error'))
            if (ref.url) group.append(link(ref.url,ref.url))
            if (ref.privateNotes) group.append(node('small','Catatan pribadi · '+ref.privateNotes))
        }
        if (assigned && path!=='/ecocrop/ScientificName' && d.changes?.some(c=>c.path===path)) {
            const editorial = ['/json/common_name','/json/common_names'].includes(path)
            const decision = check(editorial ? 'Saya sudah memeriksa kesamaan makna.' : 'Saya memverifikasi nilai, satuan dan sumber di atas.')
            decision.firstChild.dataset.verify = path
            group.append(decision)
            decisions.push(()=>({path,decision:editorial?'REVIEWED':'VERIFIED',evidenceIds:refs.map(r=>r.id)}))
        }
        content.append(group)
    }
    if (pending) for (const warning of d.validation || []) content.append(node('p',warning.path+' · '+warning.message,'error'))
    if (assigned) {
        const actions = node('div',null,'actions')
        const approve = button('Setujui dan terbitkan','approve',()=>command('approve'),'primary')
        const hint = node('p',null,'subtle')
        function enable() {
            const missing = content.querySelector('[data-verify]:not(:checked)')
            approve.disabled = !d.reviewToken || !!missing
            hint.textContent = !d.reviewToken ? 'Tidak dapat diterbitkan. Periksa konflik, duplikat dan versi dasar.' :
                missing ? 'Periksa setiap nilai dan tandai keputusan Anda.' : 'Persetujuan akan menambah satu revisi.'
        }
        content.querySelectorAll('[data-verify]').forEach(el=>el.onchange=enable)
        enable()
        actions.append(button('Minta perbaikan','request-changes',()=>command('request-changes')),
            button('Tolak','reject',()=>command('reject'),'danger'),approve)
        content.append(note,node('small','Alasan wajib untuk penolakan, permintaan perbaikan atau peringatan.'),actions,hint)
    }
    for (const attempt of d.attempts) {
        const old = attempt.attempt!==d.attempt
        const panel = fold('Percobaan '+attempt.attempt+(old ? ' · Digantikan' : ' · Diskusi'),!old)
        if (old) for (const c of attempt.changes) panel.append(compare(c.path,{Dasar:c.before,Usulan:c.value}))
        if (attempt.legacy) panel.append(node('pre',JSON.stringify(attempt.snapshot,null,2)))
        for (const ref of attempt.references) panel.append(node('small',ref.title+' · '+ref.locator))
        for (const event of d.activity.filter(e=>e.attempt===attempt.attempt)) {
            panel.append(node('p',date(event.createdAt)+' · '+(labels[event.event] || event.event)+(event.reason ? ' · '+event.reason : '')))
        }
        for (const c of d.comments.filter(c=>c.attempt===attempt.attempt)) {
            panel.append(node('p',[c.private?'Khusus pengelola':c.author?'Penulis':'Peninjau',c.path,c.message].filter(Boolean).join(' · ')))
        }
        content.append(panel)
    }
    if (pending) {
        content.append(input('Kolom diskusi','path',current.changes[0]?.path,[['','Umum'],...current.changes.map(c=>[c.path,c.path])]),
            input('Komentar','comment','','long'))
        if (admin) content.append(check('Catatan khusus pengelola','private'))
        content.append(button('Kirim komentar','reply',async () => {
            await api('/api/contributions/'+id+'/comments',{attempt:d.attempt,path:$('#path').value,
                message:$('#comment').value,private:!!$('#private')?.checked})
            await open(note.lastChild.value)
        }))
        if (d.mine) {
            if (d.status==='CHANGES_REQUESTED') content.append(link('Perbaiki dan kirim ulang','/#resubmit/'+id,'resubmit'))
            content.append(button('Tarik usulan','withdraw',async () => {
                if (!confirm('Tarik usulan ini secara permanen?')) return
                await api('/api/contributions/'+id+'/withdraw',version)
                await refresh()
            },'danger'))
        }
    }
}
boot(async ()=>{setup(); await refresh()})
