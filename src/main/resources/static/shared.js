export const $ = selector => document.querySelector(selector)
import {api, session, refreshSession, clearPrivateDrafts} from './contribution-api.js'
import {byPath,format} from './plant-fields.js'
export {api, session}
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
        if (el.hasAttribute('aria-busy')) return
        try {
            const result = action(el)
            if (result?.then) {
                el.setAttribute('aria-busy','true')
                await result
            }
        } catch (error) { report(error) }
        finally { el.removeAttribute('aria-busy') }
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
    label.htmlFor = el.id
    label.append(el)
    return label
}
let checkId = 0
export function check(text, id = 'check-'+(++checkId)) {
    const label = node('label', '', 'check')
    const el = node('input')
    el.type = 'checkbox'
    if (id) el.id = id
    label.htmlFor = el.id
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
export function compare(path, entries) {
    const group = node('section', null, 'comparison')
    group.append(node('h3', [byPath.get(path)?.title ?? path,byPath.get(path)?.unit].filter(Boolean).join(' · ')))
    const values = node('dl')
    for (const [title,v] of Object.entries(entries)) {
        const pair = node('div')
        pair.append(node('dt', title),node('dd',format(path,v)))
        values.append(pair)
    }
    group.append(values)
    return group
}
export function status(message = '') {
    const el = $('#message') || $('#status')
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
        target.setAttribute('aria-describedby',el.id)
        target.focus()
    } else el.focus()
}
export function loginLink(title,id) {
    const el = link(title,'/oauth2/authorization/google',id)
    el.onclick = () => {
        try { sessionStorage.setItem('plant-return',location.pathname+location.hash) } catch {}
    }
    return el
}

export async function boot(start) {
    const nav = $('#account')
    nav.replaceChildren(link('Daftar tanaman','/','backToList'))
    try {
        await refreshSession()
        if (session.authenticated) {
            if (location.pathname === '/' && !location.hash) {
                try {
                    const key = 'resume:'+session.account
                    const target = sessionStorage.getItem(key) || sessionStorage.getItem('plant-return')
                    sessionStorage.removeItem(key)
                    sessionStorage.removeItem('plant-return')
                    if (/^\/(admin|me)?#(?:[a-z]+\/)?[a-z0-9-]+$/i.test(target)) {
                        if (!target.startsWith('/#')) return location.replace(target)
                        history.replaceState(null,'',target)
                    }
                } catch {}
            }
            const menu = fold(session.name || 'Akun')
            const items = node('div')
            const form = node('form')
            form.id = 'signOut'
            form.method = 'post'
            form.action = '/logout'
            const token = node('input')
            token.id = 'logoutCsrf'
            token.type = 'hidden'
            token.name = '_csrf'
            token.value = session.csrfToken
            form.append(token,node('button','Keluar'))
            form.addEventListener('formdata',()=>clearPrivateDrafts())
            const mine = link('Usulan saya','/me')
            nav.append(mine)
            items.append(mine.cloneNode(true))
            if (session.admin) items.append(link('Tinjau usulan','/admin','adminLink'))
            items.append(form)
            menu.append(items)
            nav.append(menu)
            document.addEventListener('click',e=>{if (!menu.contains(e.target)) menu.open=false})
            menu.onkeydown = e=>{
                if (e.key==='Escape') {
                    menu.open=false
                    menu.firstChild.focus()
                }
            }
        } else nav.append(loginLink('Masuk dengan Google','signIn'))
    } catch (error) {
        if (location.pathname !== '/') return report(error,()=>boot(start))
        session.unknown = true
        nav.append(button('Periksa akun',null,()=>location.reload()))
    }
    // A cached private document must never resume against a different login.
    window.addEventListener('pageshow',event=>{ if (event.persisted) location.reload() })
    try { await start() } catch (error) { report(error,start) }
}

document.addEventListener('pointerdown',()=>document.body.classList.add('pointer'),true)
document.addEventListener('keydown',()=>document.body.classList.remove('pointer'),true)

export function choose(title,text,accept,keep) {
    const dialog = node('dialog')
    const heading = node('h2',title)
    heading.id = 'confirmHeading'
    dialog.setAttribute('aria-labelledby',heading.id)
    const actions = node('div',null,'actions')
    const stay = button('Tetap di sini',null,()=>dialog.close())
    stay.autofocus = true
    actions.append(stay)
    if (keep) actions.append(button(keep,null,()=>dialog.close('keep')))
    actions.append(button(accept,null,()=>dialog.close('accept'),'danger'))
    dialog.append(heading,node('p',text),actions)
    document.body.append(dialog)
    dialog.showModal()
    return new Promise(resolve=>{
        dialog.onclose = ()=>{
            resolve(dialog.returnValue)
            // Native close restores focus immediately. Only the visual exit can remain.
            Promise.allSettled(dialog.getAnimations().map(a=>a.finished)).then(()=>dialog.remove())
        }
    })
}
export async function confirmDialog(title,text,accept) {
    return await choose(title,text,accept) === 'accept'
}
export function evidence(saved = null) {
    const editor = node('section')
    const list = node('div')
    let paths = []
    let sequence = 0
    const add = button('Tambah sumber','addReference',()=>editor.add())
    editor.add = path=>{
        append(path ? {fieldPaths:[path]} : {})
        editor.dispatchEvent(new Event('input',{bubbles:true}))
    }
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
                const choice = check(byPath.get(path)?.title ?? path)
                choice.firstChild.checked = selected.has(path)
                choice.firstChild.oninput = event => event.target.checked ? selected.add(path) : selected.delete(path)
                mapping.append(choice)
            }
            requirements()
        }
        section.read = () => {
            const data = initial ? {} : {fieldPaths:paths.filter(path=>selected.has(path))}
            for (const el of fields.querySelectorAll('[data-key]')) {
                if (el.value.trim()) data[el.dataset.key] = el.value.trim()
            }
            return data
        }
        function requirements() {
            fields.querySelector('[data-key="method"]').parentElement.hidden = fields.querySelector('select').value!=='FIELD_OBSERVATION'
            for (const key of ['creator','permission'])
                fields.querySelector('[data-key="'+key+'"]').parentElement.hidden = !paths.some(p=>selected.has(p) && byPath.get(p)?.type==='image')
        }
        section.addEventListener('input',requirements)
        section.append(node('legend','Sumber '+sequence),mapping,fields,
            button('Hapus sumber',null,()=>{
                if (!confirm('Hapus sumber dan semua kaitannya?')) return
                section.remove()
                editor.dispatchEvent(new Event('input',{bubbles:true}))
                add.focus()
            }))
        list.append(section)
        section.updatePaths()
        if (editor.isConnected) fields.querySelector('input').focus()
    }
    for (const ref of saved ?? [{}]) append(ref)
    editor.setPaths = changed => {
        if (paths.join()===changed.join()) return
        paths = changed
        for (const section of list.children) section.updatePaths()
    }
    editor.values = () => [...list.children].map(section=>section.read())
    editor.references = () => editor.values().filter(ref=>ref.fieldPaths?.length)
    return editor
}
