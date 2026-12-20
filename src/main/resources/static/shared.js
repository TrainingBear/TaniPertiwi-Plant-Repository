export const $ = selector => document.querySelector(selector)
export const session = {}
export function node(tag, text, className) {
    const el = document.createElement(tag)
    if (text != null) el.textContent = text
    if (className) el.className = className
    return el
}
export function link(text, href, id) {
    const el = node('a', text)
    el.href = href
    if (id) el.id = id
    return el
}
export function button(text, id, action, style) {
    const el = node('button', text, style)
    el.type = 'button'
    if (id) el.id = id
    el.onclick = async () => {
        el.disabled = true
        try { await action(el) }
        catch (error) { report(error) }
        finally { el.disabled = false }
    }
    return el
}
export function input(title, id, value = '', options) {
    const label = node('label', title)
    const el = node(Array.isArray(options) ? 'select' : options === 'long' ? 'textarea' : 'input')
    if (Array.isArray(options)) for (const [key, name] of options) el.add(new Option(name, key))
    if (id.startsWith('/')) el.name = id
    else el.id = id
    el.value = value ?? ''
    label.append(el)
    return label
}
export function check(text, id) {
    const label = node('label', '', 'check')
    const el = node('input')
    el.type = 'checkbox'
    if (id) el.id = id
    label.append(el, text)
    return label
}
export function fold(title, open = false) {
    const el = node('details')
    el.open = open
    el.append(node('summary', title))
    return el
}
export const value = (data, path) => path.split('/').slice(1).reduce((v,k) => v?.[k], data)
export const show = v => v === undefined ? 'Tidak ada' : v === null ? 'Kosong' : v === '' ? 'Teks kosong' : String(v)
export const date = v => new Date(v).toLocaleString('id-ID', {dateStyle:'medium', timeStyle:'short'})
export const unit = path => {
    const key = path.split('/').pop()
    if (/^T(OP)?M(IN|AX|N|X)$/.test(key)) return ' °C'
    if (/^R(OP)?M(IN|AX|N|X)$/.test(key)) return ' mm/tahun'
    if (/^LAT/.test(key)) return ' °'
    if (/^G(MIN|MAX)$/.test(key)) return ' hari'
    return key === 'ALTMX' ? ' m' : ''
}
export function compare(path, entries) {
    const group = node('section', null, 'comparison')
    group.append(node('h3', path + unit(path)))
    const values = node('dl')
    for (const [title,v] of Object.entries(entries)) {
        const pair = node('div')
        pair.append(node('dt', title),node('dd',show(v)))
        values.append(pair)
    }
    group.append(values)
    return group
}
export function status(message = '') {
    const el = $('#status')
    el.className = ''
    el.textContent = message
    return el
}
export function report(error, retry) {
    const el = status(error.message || 'Gagal memuat data. Coba lagi.')
    el.className = 'error'
    if (error.status === 401 || error.code === 'CSRF_REQUIRED') {
        const login = link('Masuk kembali','/oauth2/authorization/google')
        login.onclick = () => {
            try { sessionStorage.setItem('resume:'+session.account,location.pathname+location.hash) } catch {}
        }
        el.append(' ',login)
    }
    if (retry) el.append(' ',button('Coba lagi','retry',retry))
    const target = error.path && document.getElementsByName(error.path)[0]
    if (target) {
        const section = target.closest('details')
        if (section) section.open = true
        target.setAttribute('aria-invalid','true')
        target.setAttribute('aria-describedby','status')
        target.focus()
    } else el.focus()
}
const requests = new Map()
export async function api(url, body) {
    const data = body && JSON.stringify(body)
    const signature = url + data
    const key = data && (requests.get(signature) || crypto.randomUUID())
    if (data) requests.set(signature,key)
    let response
    try {
        response = await fetch(url, data ? {method:'POST',headers:{'Content-Type':'application/json',
            'X-XSRF-TOKEN':session.csrfToken,'Idempotency-Key':key},body:data} : {})
    } catch {
        throw new Error('Koneksi terputus. Periksa jaringan lalu coba lagi.')
    }
    const result = await response.json().catch(() => null)
    if (response.status < 500) requests.delete(signature)
    if (!response.ok || !result) throw Object.assign(new Error(result?.message ||
        (response.status === 401 ? 'Sesi berakhir. Masuk untuk melanjutkan.' : 'Permintaan gagal. Muat ulang dan coba lagi.')),
        result, {status:response.status})
    return result
}
export async function boot(start) {
    try {
        Object.assign(session,await api('/api/session'))
        if (session.authenticated && location.pathname==='/' && !location.hash) {
            try {
                const key = 'resume:'+session.account
                const target = sessionStorage.getItem(key)
                sessionStorage.removeItem(key)
                if (target && /^\/(admin|me)?#(?:[a-z0-9-]+\/)?[a-z0-9-]+$/i.test(target)) {
                    location.replace(target)
                    if (target.startsWith('/me') || target.startsWith('/admin')) return
                }
            } catch {}
        }
        const nav = $('#account')
        nav.replaceChildren(link('Katalog','/'))
        if (session.authenticated) {
            nav.append(link('Usulan saya','/me'))
            if (session.admin) nav.append(link('Tinjau usulan','/admin'))
            const form = node('form')
            form.method = 'post'
            form.action = '/logout'
            const token = node('input')
            token.type = 'hidden'
            token.name = '_csrf'
            token.value = session.csrfToken
            form.append(token,node('button','Keluar'))
            nav.append(form,link('Usulkan tanaman','/#new'))
        } else nav.append(link('Masuk dengan Google','/oauth2/authorization/google'))
        await start()
    } catch (error) { report(error,() => boot(start)) }
}
export function evidence(saved = []) {
    const editor = node('section')
    const list = node('div')
    let paths = []
    let sequence = 0
    const add = button('Tambah sumber','addReference',()=>append({}))
    editor.append(list,add)
    function append(ref) {
        const section = node('fieldset')
        const fields = node('div',null,'fields')
        const mapping = node('div')
        const suffix = ++sequence === 1 ? '' : '-'+sequence
        function field(key,title,options) {
            const id = (key==='title' ? 'source' : key)+suffix
            const label = input(title,id,ref[key] ?? (key==='kind' ? 'RESEARCH' : ''),options)
            label.firstElementChild.dataset.key = key
            fields.append(label)
        }
        field('kind','Jenis sumber',[
            ['RESEARCH','Penelitian'],['FAO_ECOCROP','FAO EcoCrop'],['GOVERNMENT','Pemerintah'],
            ['EXTENSION','Penyuluhan'],['FIELD_OBSERVATION','Pengamatan lapangan'],
            ['AI_GENERATED','Hasil AI'],['COMMUNITY','Komunitas'],['UNKNOWN','Tidak diketahui']])
        field('title','Judul sumber')
        field('publisher','Penerbit (opsional)')
        field('year','Tahun (opsional)')
        field('locator','Halaman atau tabel')
        field('context','Konteks spesies, wilayah dan satuan')
        field('url','Tautan pribadi (opsional)')
        field('privateNotes','Catatan pribadi (opsional)')
        field('method','Metode untuk pengamatan')
        field('creator','Pembuat gambar')
        field('permission','Izin penggunaan gambar')
        const selected = new Set(ref.fieldPaths ?? paths)
        let initial = !ref.fieldPaths && !paths.length
        section.updatePaths = () => {
            if (initial && paths.length) {
                paths.forEach(path=>selected.add(path))
                initial = false
            }
            mapping.replaceChildren()
            for (const path of paths) {
                const choice = check(path)
                choice.firstChild.checked = selected.has(path)
                choice.firstChild.oninput = event => event.target.checked ? selected.add(path) : selected.delete(path)
                mapping.append(choice)
            }
        }
        section.read = () => {
            const data = initial ? {} : {fieldPaths:paths.filter(path=>selected.has(path))}
            for (const el of fields.querySelectorAll('[data-key]')) {
                if (el.value.trim()) data[el.dataset.key] = el.value.trim()
            }
            return data
        }
        section.append(node('legend','Sumber '+sequence),fields,mapping,
            button('Hapus sumber',null,()=>{
                section.remove()
                editor.dispatchEvent(new Event('input',{bubbles:true}))
                add.focus()
            }))
        list.append(section)
        section.updatePaths()
        if (editor.isConnected) fields.querySelector('input').focus()
    }
    for (const ref of saved.length ? saved : [{}]) append(ref)
    editor.setPaths = changed => {
        paths = changed
        for (const section of list.children) section.updatePaths()
    }
    editor.values = () => [...list.children].map(section=>section.read())
    editor.references = () => editor.values().filter(ref=>ref.title || Object.keys(ref).length>2)
    return editor
}
