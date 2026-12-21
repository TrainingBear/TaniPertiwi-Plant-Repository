const memoryOnly = 'Draf hanya tersimpan selama halaman ini terbuka'

export function draftStore({account, pid, id, prior}, onStatus, tab = window) {
    const key = ['plant-draft', 1, account, pid || id, prior?.id || '', prior?.attempt || 0].join(':')
    let storage
    if (typeof account === 'string' && /^[\w-]+$/.test(account) && (pid || id)) {
        try { storage = tab.sessionStorage } catch { /* Private browsing can block storage. */ }
    }
    let record = null
    let persisted = false
    let timer

    function load() {
        if (!storage || record) return record
        try {
            const draft = JSON.parse(storage.getItem(key))
            if (!draft?.rawByPath || !Array.isArray(draft.references)) return null
            record = draft
            persisted = true
        } catch {
            onStatus(memoryOnly)
        }
        return record
    }

    function save({rawByPath, removed, operations, originals, version, section, references = [],
        title, description, confirmSpecies, needsReselect, uncertainKey}) {
        record = {
            rawByPath, removed, operations, originals, version, section, title, description,
            confirmSpecies, needsReselect, uncertainKey, timestamp: new Date().toISOString(),
            references: references.map(({privateNotes, ...citation}) => citation)
        }
        persisted = false
        if (!storage) return onStatus(memoryOnly)
        clearTimeout(timer)
        timer = setTimeout(flush, 400)
        onStatus('Menyimpan draf…')
    }

    function flush() {
        if (timer == null) return
        clearTimeout(timer)
        timer = null
        try {
            storage.setItem(key, JSON.stringify(record))
            persisted = true
        } catch {
            persisted = false
        }
        onStatus(persisted ? 'Draf tersimpan di tab ini' : memoryOnly)
    }

    function clear() {
        clearTimeout(timer)
        timer = null
        persisted = false
        record = null
        try {
            storage?.removeItem(key)
        } catch {
            onStatus('Draf gagal dihapus. Tutup tab ini untuk menghapus data lokal.')
            return
        }
        onStatus('Belum ada perubahan')
    }

    function dispose() {
        clearTimeout(timer)
        timer = null
        tab.removeEventListener('pagehide', flush)
    }

    tab.addEventListener('pagehide', flush)
    return {load, save, flush, clear, dispose, saved: () => persisted}
}
