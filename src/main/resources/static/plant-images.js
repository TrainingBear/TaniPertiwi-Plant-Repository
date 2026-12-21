import {button, node} from './shared.js'
import {api, supported} from './contribution-api.js'
import {safeImage} from './plant-editor-state.js'

export function imageTools(field, control, changed) {
    const element = node('div', null, 'image-tools')
    element.setAttribute('role', 'group')
    element.setAttribute('aria-label', 'Pratinjau ' + field.label.toLowerCase())
    const frame = node('div', null, 'image-frame ' + field.key)
    const message = node('p', null, 'hint')
    message.setAttribute('role', 'status')
    const preview = button('Pratinjau alamat', null, () => {
        if (safeImage(control.value)) display(control.value)
    })
    const actions = node('div', null, 'actions')
    const picker = node('input')
    picker.type = 'file'
    picker.accept = 'image/jpeg,image/png'
    picker.id = 'photo-' + field.key
    const label = node('label', 'Pilih berkas ' + field.label.toLowerCase())
    label.htmlFor = picker.id
    label.append(picker)
    const help = node('small', 'JPEG atau PNG hingga 1 MB dan 8 megapiksel. Draf tidak menyimpan berkas.')
    help.id = picker.id + '-help'
    picker.setAttribute('aria-describedby', help.id)
    const cancel = button('Batalkan pilihan', null, () => {
        cancelSelection()
        picker.focus()
    }, 'text')
    const stage = button('Simpan foto pribadi', null, upload)
    actions.append(preview)
    element.append(frame, actions)
    if (supported('privateImages')) {
        actions.append(label)
        element.append(help)
    } else element.append(node('small', 'Unggahan pribadi belum tersedia.'))
    const pendingActions = node('div', null, 'actions')
    pendingActions.append(stage, cancel)
    element.append(message, pendingActions)

    let address, localURL, uploadKey
    function refresh(restored = false) {
        if (address === control.value && !restored) return
        address = control.value
        reset()
        if (restored && address.startsWith('/api/images/')) {
            message.textContent = 'Alamat foto dipulihkan. Periksa pratinjau atau pilih ulang berkas jika foto tidak tersedia.'
        }
    }

    function reset() {
        dispose()
        pendingActions.hidden = true
        preview.disabled = !safeImage(address)
        const hint = !preview.disabled ? 'Pratinjau akan memuat foto dari alamat ini.' : ''
        if (message.textContent !== hint) message.textContent = hint
        frame.textContent = address ? 'Belum dimuat.' : 'Belum ada foto.'
    }

    function notifySelection() {
        element.dispatchEvent(new CustomEvent('pendingphoto', {bubbles: true, detail: {path: field.path, pending: !!localURL}}))
    }

    function cancelSelection() {
        const pending = !!localURL
        reset()
        if (pending) notifySelection()
    }

    function fail(text) {
        cancelSelection()
        message.textContent = text
    }

    picker.oninput = event => event.stopPropagation()
    picker.onchange = () => {
        const file = picker.files[0]
        if (!file) return cancelSelection()
        if (!picker.accept.split(',').includes(file.type)) return fail('Pilih JPEG atau PNG.')
        if (file.size > 1024 * 1024) return fail('Ukuran berkas melebihi 1 MB. Pilih foto yang lebih kecil.')
        if (localURL) URL.revokeObjectURL(localURL)
        uploadKey = crypto.randomUUID()
        localURL = URL.createObjectURL(file)
        preview.disabled = true
        pendingActions.hidden = false
        stage.disabled = true
        message.textContent = 'Memeriksa foto…'
        display(localURL)
        notifySelection()
    }

    async function upload() {
        const file = picker.files[0]
        if (!file || !localURL) return
        const body = new FormData()
        body.append('file', file)
        const key = uploadKey
        message.textContent = 'Menyimpan foto pribadi…'
        try {
            const {path} = await api('/api/images', body, {key})
            // A late reply must never overwrite another selection or a typed address.
            if (key !== uploadKey) return
            if (!safeImage(path) || !path.startsWith('/api/images/')) {
                throw new Error('Alamat foto tidak dikenali. Coba lagi.')
            }
            const refocus = pendingActions.contains(document.activeElement)
            reset()
            control.value = path
            control.dispatchEvent(new Event('input', {bubbles: true}))
            message.textContent = 'Foto pribadi tersimpan. Cantumkan pembuat foto, izin dan sumbernya.'
            if (refocus) control.focus()
        } catch (error) {
            if (key === uploadKey) message.textContent = error.message
        }
    }

    function display(src) {
        const image = node('img')
        image.referrerPolicy = 'no-referrer'
        image.alt = 'Pratinjau ' + field.label.toLowerCase()
        image.onerror = () => {
            if (!frame.contains(image)) return
            fail(localURL ? 'Foto tidak terbaca. Pilih JPEG atau PNG lain.' :
                'Foto gagal dimuat. Periksa alamatnya lalu coba lagi.')
        }
        image.onload = () => {
            if (!frame.contains(image)) return
            if (!localURL) {
                message.textContent = 'Pratinjau dimuat.'
                return
            }
            if (image.naturalWidth * image.naturalHeight > 8000000) {
                return fail('Foto melebihi 8 megapiksel. Pilih foto yang lebih kecil.')
            }
            stage.disabled = false
            message.textContent = picker.files[0].name + ' hanya terlihat di perangkat ini. Simpan foto untuk menyertakannya dalam usulan.'
        }
        frame.replaceChildren(image)
        image.src = src
    }

    function dispose() {
        uploadKey = null
        if (localURL) URL.revokeObjectURL(localURL)
        localURL = null
        picker.value = ''
        frame.replaceChildren()
    }
    refresh(changed)
    return {element, dispose, refresh, pending: () => !!localURL}
}
