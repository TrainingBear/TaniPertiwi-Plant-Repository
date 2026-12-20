import { $, session, node, input, link, button, check, fold, compare, show, value, date, status, report, api, boot, evidence } from './shared.js'

const profilePanels = [
            {
                title: 'Identitas', fields: [
                    ['nama_ilmiah', 'Nama ilmiah', 'Wajib diisi; kunci pemetaan pada repository.'],
                    ['common_name', 'Nama umum'],
                    ['taxon', 'Takson'], ['family','Famili'], ['genus','Genus'], ['kingdom','Kerajaan'],
                    ['kategori','Kategori'], ['ph','Teks pH'], ['temp','Teks suhu'],
                    ['min_panen','Panen minimum'], ['max_panen','Panen maksimum'],
                    ['difficulty', 'Tingkat kesulitan', 'Pilih tingkat kesulitan perawatan.', 'select', [
                        {first: 'EASY', second: 'EASY'}, {first: 'MEDIUM', second: 'MEDIUM'}, {
                            first: 'HARD',
                            second: 'HARD'
                        }]]
                ]
            },
            {
                title: 'Media & deskripsi', fields: [
                    ['thumbnail', 'URL thumbnail', 'Gambar kecil untuk daftar tanaman.'],
                    ['fullsize', 'URL gambar penuh', 'Gambar utama tanaman.'],
                    ['common_names', 'Nama-nama lain', 'Pisahkan setiap nama dengan koma.', 'textarea'],
                    ['description', 'Deskripsi singkat', 'Ringkasan tanaman untuk pengguna.', 'textarea'],
                    ['prune_guide', 'Panduan pemangkasan', 'Petunjuk khusus jika diperlukan.', 'textarea']
                ]
            }
        ]


    const carePanels = [{
        title: 'Rutinitas perawatan', fields: [
            ['watering', 'Penyiraman', 'Contoh: 2–3 kali per minggu; biarkan lapisan tanah atas mengering.', 'textarea'],
            ['pest_disease_management', 'Kontrol hama & penyakit', 'Sebutkan pencegahan, gejala umum, atau penanganannya.', 'textarea'],
            ['fertilization', 'Pemupukan', 'Tuliskan jenis pupuk dan frekuensi pemberiannya.', 'textarea'],
            ['sunlight', 'Sinar matahari', 'Contoh: matahari penuh (6+ jam) atau teduh sebagian.', 'textarea'],
            ['pruning', 'Pemangkasan', 'Jelaskan bagian tanaman dan waktu pemangkasan.', 'textarea']
        ]
    }];

    const productPanels = [{
        title: 'Kegunaan produk', fields: [
            ['komersial', 'Komersial', 'Potensi produk atau pasar komersial.', 'textarea'],
            ['rumah_tangga', 'Rumah tangga', 'Kegunaan untuk konsumsi atau kebutuhan rumah tangga.', 'textarea'],
            ['industri', 'Industri', 'Bahan baku atau aplikasi industri.', 'textarea']
        ]
    }];

    const ecocropPanels = [
        {
            title: 'Identitas sumber', fields: [
                ['EcoPortCode', 'Kode EcoPort'], ['ScientificName', 'Nama ilmiah'], ['AUTH', 'Otoritas nama'],
                ['FAMNAME', 'Klasifikasi famili'], ['SYNO', 'Sinonim', 'Pisahkan sinonim dengan koma.', 'textarea'],
                ['COMNAME', 'Nama umum', 'Daftar nama umum dari sumber EcoCrop.', 'textarea']
            ]
        },
        {
            title: 'Habit & kategori', fields: [
                ['LIFO', 'Bentuk hidup'], ['HABI', 'Habitus'], ['LISPA', 'Siklus hidup'], ['PHYS', 'Fisiognomi'],
                ['CAT', 'Kategori tanaman'], ['PLAT', 'Sistem penanaman']
            ]
        },
        {
            title: 'Suhu, curah hujan & pH', fields: [
                ['TOPMN', 'Suhu optimal minimum', '°C.'], ['TOPMX', 'Suhu optimal maksimum', '°C.'],
                ['TMIN', 'Suhu minimum', '°C.'], ['TMAX', 'Suhu maksimum', '°C.'],
                ['ROPMN', 'Curah hujan optimal minimum', 'mm per tahun.'], ['ROPMX', 'Curah hujan optimal maksimum', 'mm per tahun.'],
                ['RMIN', 'Curah hujan minimum', 'mm per tahun.'], ['RMAX', 'Curah hujan maksimum', 'mm per tahun.'],
                ['PHOPMN', 'pH optimal minimum'], ['PHOPMX', 'pH optimal maksimum'],
                ['PHMIN', 'pH minimum'], ['PHMAX', 'pH maksimum']
            ]
        },
        {
            title: 'Lokasi, ketinggian & cahaya', fields: [
                ['LATOPMN', 'Lintang optimal minimum', 'Derajat lintang.'], ['LATOPMX', 'Lintang optimal maksimum', 'Derajat lintang.'],
                ['LATMN', 'Lintang minimum', 'Derajat lintang.'], ['LATMX', 'Lintang maksimum', 'Derajat lintang.'],
                ['ALTMX', 'Ketinggian maksimum', 'Meter di atas permukaan laut.'],
                ['LIOPMN', 'Cahaya optimal minimum'], ['LIOPMX', 'Cahaya optimal maksimum'],
                ['LIMN', 'Cahaya minimum'], ['LIMX', 'Cahaya maksimum']
            ]
        },
        {
            title: 'Kedalaman, tekstur & kesuburan tanah', fields: [
                ['DEP', 'Kedalaman tanah'], ['DEPR', 'Kedalaman tanah (referensi)'],
                ['TEXT', 'Tekstur tanah', 'Gunakan istilah tekstur dari EcoCrop.', 'textarea'],
                ['TEXTR', 'Tekstur tanah (referensi)', 'Gunakan istilah tekstur dari EcoCrop.', 'textarea'],
                ['FER', 'Kesuburan tanah'], ['FERR', 'Kesuburan tanah (referensi)']
            ]
        },
        {
            title: 'Toleransi & drainase', fields: [
                ['TOX', 'Toleransi toksisitas'], ['TOXR', 'Toksisitas (referensi)'],
                ['SAL', 'Toleransi salinitas'], ['SALR', 'Salinitas (referensi)'],
                ['DRA', 'Kebutuhan drainase'], ['DRAR', 'Drainase (referensi)']
            ]
        },
        {
            title: 'Iklim & siklus pertumbuhan', fields: [
                ['KTMPR', 'Klasifikasi Köppen utama'], ['KTMP', 'Klasifikasi Köppen'],
                ['PHOTO', 'Fotoperiode'], ['CLIZ', 'Zona iklim', 'Daftar zona iklim yang sesuai.', 'textarea'],
                ['ABITOL', 'Toleransi abiotik'], ['ABISUS', 'Kerentanan abiotik'],
                ['INTRI', 'Sifat intrusi'], ['PROSY', 'Sistem perbanyakan'],
                ['GMIN', 'Masa tumbuh minimum', 'Hari.'], ['GMAX', 'Masa tumbuh maksimum', 'Hari.']
            ]
        }
    ];
const sections = [
    ['Profil tanaman','/json',profilePanels],
    ['Perawatan tanaman','/json/plant_care',carePanels],
    ['Sistem produk','/json/product_system',productPanels],
    ['Parameter EcoCrop','/ecocrop',ecocropPanels]
]
const content = $('#content')
let searchRequest = 0, routeRequest = 0
async function list() {
    const request = ++searchRequest
    const container = $('#plantList')
    $('#count').textContent = 'Mencari…'
    const plants = await api('/api/plants?query=' + encodeURIComponent($('#search').value))
    if (request !== searchRequest) return
    $('#count').textContent = plants.length ? plants.length + ' tanaman' : 'Tidak ada hasil. Coba nama lain.'
    container.replaceChildren()
    for (const item of plants) {
        const row = node('div',null,'row')
        const name = link(item.scientificName || item.commonName || 'Tanpa nama', '#plant/'+item.id)
        name.dataset.plant = item.id
        const stats = item.verificationSummary
        row.append(name,node('span',item.commonName || item.family),
            link(item.revisionCount+' revisi · '+item.contributorCount+' kontributor','#history/'+item.id),
            node('small',stats.verified+'/'+stats.eligible+' terverifikasi'+(stats.disputed ? ' · Disengketakan' : '')+
                (stats.incomplete ? ' · Perlu tinjauan' : '')))
        if (item.lastApprovedAt) row.append(node('small',date(item.lastApprovedAt)+' · '+item.lastContributorLabel))
        container.append(row)
    }
    if (!location.hash && plants.length) await openPlant(plants[0].id, null, ++routeRequest, false)
    else if (!location.hash) content.replaceChildren(node('p','Cari tanaman berdasarkan nama ilmiah atau nama umum.'))
}
function editorFields(data,editable,changes) {
    const container = node('div')
    const controls = new Map()
    for (const [section,prefix,panels] of sections) {
        const details = fold(section,section === 'Profil tanaman' || section === 'Perawatan tanaman')
        for (const panel of panels) {
            const group = node('div',null,'fields')
            for (const [key,title,hint,type,options] of panel.fields) {
                const path = prefix+'/'+key
                const current = value(data,path)
                const change = changes.find(c => c.path === path)
                if (editable && key !== 'EcoPortCode' && key !== 'ScientificName') {
                    const choices = options ? [["","Pilih tingkat"],...options.map(o => [o.first,o.second])] : null
                    if (choices && current && !choices.some(([code])=>code===current))
                        choices.push([current, current+' (nilai lama)'])
                    const label = input(title,path,change ? change.value ?? '' : current,choices || (type==='textarea' ? 'long' : null))
                    const control = label.firstElementChild
                    if (hint) label.append(node('small',hint))
                    const marker = node('strong')
                    label.append(marker)
                    controls.set(path,{control,current,marker})
                    if (key === 'thumbnail' || key === 'fullsize') {
                        const media = node('div')
                        const upload = node('label','Atau unggah JPEG atau PNG hingga 1 MB')
                        const file = node('input')
                        file.type = 'file'
                        file.accept = 'image/png,image/jpeg'
                        file.onchange = async () => {
                            const image = file.files[0]
                            if (!image) return
                            const form = new FormData()
                            form.append('file',image)
                            file.disabled = true
                            try {
                                const response = await fetch('/api/images',{method:'POST',body:form,headers:{
                                    'X-XSRF-TOKEN':session.csrfToken,'Idempotency-Key':crypto.randomUUID()}})
                                if (!response.ok) throw new Error('Gambar gagal disimpan. Periksa ukuran dan masuk kembali.')
                                control.value = (await response.json()).path
                                control.dispatchEvent(new Event('input',{bubbles:true}))
                                status('Gambar pribadi disimpan. Cantumkan pembuat dan izin penggunaan.')
                            } catch (error) { report(error) }
                            finally { file.disabled=false; file.value='' }
                        }
                        upload.append(file)
                        media.append(label,upload)
                        group.append(media)
                    } else group.append(label)
                    if (change) {
                        details.open = true
                        if (show(change.before)!==show(current)) label.append(node('small','Sebelumnya '+show(change.before)+'. Kini '+show(current)+'. Periksa kembali.'))
                    }
                } else if (current != null && current !== '') {
                    const pair = node('div')
                    pair.append(node('dt',title),node('dd',show(current)))
                    group.append(pair)
                }
            }
            if (group.childElementCount) details.append(node('h3',panel.title),group)
        }
        if (details.childElementCount>1) container.append(details)
    }
    return {container,controls}
}

async function openPlant(pid,prior,request,focus = true) {
    const data = await api(pid ? '/api/plants/by-id/'+pid : '/api/plants/template')
    if (request !== routeRequest) return
    for (const row of document.querySelectorAll('[data-plant]')) {
        if (row.dataset.plant === pid) row.setAttribute('aria-current','true')
        else row.removeAttribute('aria-current')
    }
    content.dataset.loaded = location.hash
    const title = data.json.nama_ilmiah || data.json.common_name || (pid ? 'Tanpa nama ilmiah' : 'Usulkan tanaman')
    const editable = session.authenticated && !data.ambiguous
    const head = node('div',null,'actions')
    head.append(node('h2',title))
    if (pid) head.append(link('Riwayat · v'+data.version,'#history/'+pid))
    content.replaceChildren(head)
    if (focus) content.focus()
    if (data.ambiguous) content.append(node('p','Lebih dari satu sumber EcoCrop. Perlu rekonsiliasi sebelum disunting.','error'))
    if (!session.authenticated) content.append(link('Masuk untuk mengusulkan perubahan','/oauth2/authorization/google'))
    const changes = prior?.attempts.at(-1).changes || []
    const {container,controls} = editorFields(data,editable,changes)
    content.append(container)
    if (!editable) return
    const draftKey = ['draft',session.account,prior?.id || pid || 'new',prior?.attempt || 0].join(':')
    let draft = {}
    try { draft = JSON.parse(sessionStorage.getItem(draftKey) || '{}') } catch {}
    const review = node('section')
    review.hidden = true
    const diff = node('div')
    const meta = node('div',null,'fields')
    meta.append(input('Judul usulan','title',prior?.title),input('Alasan perubahan','description',prior?.description,'long'))
    const species = check('Saya sudah mencocokkan spesies dan sumber untuk nama ini.','species')
    const submit = button(prior ? 'Kirim ulang' : 'Kirim usulan','submit',send,'primary')
    const sources = evidence(draft.sources ?? prior?.references ?? [])
    review.append(node('h2','Tinjau perubahan'),diff,meta,species,node('h3','Bukti pendukung'),
        node('p','Pilih kolom yang didukung setiap sumber. Bukti wajib kecuali untuk nama umum. Hasil AI perlu sumber pendukung. Untuk gambar, isi pembuat dan izin.'),
        sources,submit)
    if (session.admin) content.append(node('small','Usulan pengelola harus ditinjau pengelola lain.'))
    if (prior) content.prepend(node('p','Perbaikan percobaan '+prior.attempt+'. Periksa nilai terbaru sebelum mengirim ulang.'))
    const preview = button('Tinjau perubahan','preview',() => {
        status()
        const ops = dirty()
        if (!ops.length) return report(new Error('Ubah setidaknya satu kolom terlebih dahulu.'))
        diff.replaceChildren(...ops.map(op => compare(op.path,{'Saat ini':value(data,op.path),'Usulan':op.value})))
        sources.setPaths(ops.map(op=>op.path))
        species.hidden = !pid || !ops.some(op => op.path === '/json/nama_ilmiah')
        review.hidden = false
        $('#title').focus()
    },'primary')
    const bar = node('div',null,'actions editor-actions')
    const count = node('span')
    bar.append(preview,count)
    content.append(bar,review)
    function dirty() {
        const ops = []
        for (const [path,{control,current,marker}] of controls) {
            const changed = control.value !== String(current ?? '')
            marker.textContent = changed ? 'Diubah' : ''
            if (changed) ops.push(control.value ? {op:'SET',path,value:control.value} : {op:'REMOVE',path})
        }
        count.textContent = ops.length+' kolom berubah'
        return ops
    }
    if (draft.meta) {
        for (const op of draft.ops) {
            const field = controls.get(op.path)?.control
            if (field) {
                field.value = op.value ?? ''
                field.closest('details').open = true
            }
        }
        for (const [id,v] of Object.entries(draft.meta)) {
            const field = review.querySelector('#'+id)
            if (field) field.value = v
        }
        content.prepend(node('p',draft.version === data.version ? 'Draf lokal dipulihkan.' : 'Versi berubah. Periksa draf dengan nilai terbaru.'))
    }
    sources.setPaths(dirty().map(op=>op.path))
    if (prior?.conflicts?.length) {
        for (const conflict of prior.conflicts) {
            const field = controls.get(conflict.path)?.control
            if (field) {
                field.parentElement.append(check('Saya sudah membandingkan dan memilih nilai ini.'))
                field.parentElement.lastChild.firstChild.dataset.resolve = conflict.path
            }
        }
    }
    content.oninput = event => {
        event.target.removeAttribute('aria-invalid')
        if (!review.contains(event.target)) review.hidden = true
        const meta = {title:$('#title').value,description:$('#description').value}
        try { sessionStorage.setItem(draftKey,JSON.stringify({version:data.version,ops:dirty(),meta,sources:sources.values()})) }
        catch { status('Penyimpanan lokal tidak tersedia. Jangan tutup halaman ini.') }
    }
    async function send() {
        const unresolved = container.querySelector('[data-resolve]:not(:checked)')
        if (unresolved) { unresolved.focus(); status('Konfirmasikan pilihan pada konflik.'); return }
        for (const id of ['title','description']) if (!$('#'+id).value.trim()) {
            status('Lengkapi judul dan alasan perubahan.'); $('#'+id).focus(); return
        }
        const operations = dirty()
        const body = {kind:prior?.kind || (pid ? 'UPDATE' : 'CREATE'), title:$('#title').value,description:$('#description').value,
            operations, references:sources.references(),confirmSpecies:$('#species').checked}
        if (pid) Object.assign(body,{plantId:pid,baseVersion:data.version})
        if (prior) Object.assign(body,{attempt:prior.attempt,sequence:prior.sequence})
        const result = await api('/api/contributions'+(prior ? '/'+prior.id+'/resubmit' : ''),body)
        sessionStorage.removeItem(draftKey)
        location.href = '/me#'+result.id
    }
}
async function history(pid, request, before) {
    const url = '/api/plants/by-id/'+pid+'/revisions'
    const page = await api(url+(before ? '?before='+before : ''))
    if (request!==routeRequest) return
    if (!before) content.focus()
    if (!before) content.replaceChildren(link('Kembali ke tanaman','#plant/'+pid),node('h2','Riwayat penerbitan'))
    for (const item of page.items) {
        const panel = fold('v'+item.version+' · '+item.label+' · '+date(item.publishedAt))
        for (const change of item.changes) panel.append(compare(change.path,{Sebelum:change.before,Sesudah:change.value}))
        panel.append(button('Lihat asal data dan bukti',null,async el => {
            const detail = await api(url+'/'+item.version)
            const changed = new Set(item.changes.map(change=>change.path))
            const states = {VERIFIED:'Terverifikasi',UNVERIFIED:'Belum terverifikasi',REVIEWED:'Ditinjau',
                DISPUTED:'Disengketakan',NEEDS_REVIEW:'Perlu tinjauan'}
            for (const field of detail.fields.sort((a,b)=>Number(changed.has(b.path))-Number(changed.has(a.path)))) {
                const citations = field.citations.map(c => [c.title,c.publisher,c.year,c.locator,c.creator].filter(Boolean).join(' · ')).join(', ')
                panel.append(node('h3',field.path+' · v'+field.sourceVersion),
                    node('p',show(value(detail.snapshot,field.path))),node('small',[field.label,field.origin,states[field.verification],citations].filter(Boolean).join(' · ')))
            }
            el.remove()
        }))
        if (session.admin && ['UPDATE','REVERT'].includes(item.type)) {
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
    }
    if (page.next) content.append(button('Revisi sebelumnya',null,async el=>{await history(pid,request,page.next);el.remove()}))
}
async function route() {
    const [mode,id] = location.hash.slice(1).split('/')
    const request = ++routeRequest
    content.oninput = null
    status('Memuat…')
    try {
        if (mode === 'history') await history(id,request)
        else if (mode === 'resubmit') {
            const item = await api('/api/contributions/'+id)
            await openPlant(item.plantId,item,request)
        } else if (mode) await openPlant(mode==='new' ? null : id,null,request)
        if (request===routeRequest) status()
    } catch (error) { report(error,route) }
}
boot(async () => {
    $('#search').oninput = () => list().catch(error=>report(error,list))
    window.onhashchange = route
    await list()
    if (location.hash && !routeRequest) await route()
    else status()
})
