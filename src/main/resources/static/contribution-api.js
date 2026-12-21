export const session = {}
export const supported = feature => session.authenticated === true &&
    session.capabilities?.[feature] === true && !!session.csrfToken

const outstanding = new Map()
export async function api(url, body, {signal, key, feature} = {}) {
    const file = body instanceof FormData
    const data = body && (file ? body : JSON.stringify(body))
    const signature = session.account + url + data
    if (body) {
        const required = feature ?? (file ? 'privateImages' :
            url === '/api/contributions' || url.endsWith('/resubmit') ? 'typedContributions' : 'review')
        if (!supported(required)) throw new Error('Fitur ini belum tersedia. Muat ulang untuk memeriksa sesi.')
        key ??= outstanding.get(signature) ?? crypto.randomUUID()
        if (!file) outstanding.set(signature,key)
    }
    let response
    try {
        response = await fetch(url, {
            signal:signal ?? AbortSignal.timeout(30000), redirect:'manual',
            ...(body && {method:'POST',body:data,headers:{
                ...(!file && {'Content-Type':'application/json'}),
                'X-XSRF-TOKEN':session.csrfToken,'Idempotency-Key':key
            }})
        })
    } catch (error) {
        if (signal?.aborted) throw error
        throw Object.assign(new Error('Koneksi terputus. Periksa jaringan lalu coba lagi.'),{uncertain:!!body})
    }
    const login = response.type === 'opaqueredirect' || response.headers.get('content-type')?.includes('text/html')
    const status = login ? 401 : response.status
    const result = !login && await response.json().catch(() => null)
    if (status < 500 && status !== 401 && status !== 403 && result) outstanding.delete(signature)
    if (!response.ok || !result) {
        const fallback = {
            401:'Sesi berakhir. Masuk kembali untuk melanjutkan.',
            403:'Izin atau sesi berubah. Periksa akun lalu coba lagi.',
            404:'Data tidak tersedia. Simpan salinan perubahan Anda.',
            409:'Data berubah. Periksa versi terbaru.',
            422:'Periksa isian dan sumber.'
        }
        const message = status < 500 && typeof result?.message === 'string' && !/[<>]/.test(result.message)
            ? result.message : fallback[status] || 'Permintaan gagal. Coba lagi.'
        if (status === 403 && body) await refreshSession().catch(()=>{})
        throw Object.assign(new Error(message),{status,code:result?.code,path:result?.path,
            uncertain:!!body && (status >= 500 || status === 408 || (response.ok && !login))})
    }
    return result
}

const draftPrefix = 'plant-draft:1:'
export function clearPrivateDrafts(owner) {
    try {
        for (const key of Object.keys(sessionStorage)) {
            if (key.startsWith(draftPrefix) && (!owner || !key.startsWith(draftPrefix+owner+':')))
                sessionStorage.removeItem(key)
        }
    } catch { /* Storage may be blocked. */ }
}

export async function refreshSession() {
    const next = await api('/api/session')
    const old = session.account
    if (next.authenticated && next.account) clearPrivateDrafts(next.account)
    if (old && old !== next.account) {
        outstanding.clear()
        location.reload()
        throw new Error('Akun berubah. Buka kembali halaman ini.')
    }
    Object.assign(session,next)
}
