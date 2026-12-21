import {decimal, fields, format} from './plant-fields.js'

const read = (base, path) => path.slice(1).split('/').reduce((obj, key) => obj?.[key], base)
const numeric = field => ['decimal', 'integer'].includes(field.type)
const ranges = new Map()
for (const field of fields) {
    if (!numeric(field) || field.rank == null) continue
    if (!ranges.has(field.group)) ranges.set(field.group, [])
    ranges.get(field.group)[field.rank] = field
}

// Use the same scale for comparisons, including values beyond JS number precision.
function scaled(value) {
    const [whole, fraction = ''] = String(value).split('.')
    return BigInt(whole + fraction.padEnd(50, '0'))
}

function numberError(field, value) {
    if (field.type === 'integer') {
        if (value === null || !/^\d+$/.test(value) || Number(value) > 2147483647) {
            return 'Masukkan jumlah hari dalam bilangan bulat dari 0 hingga 2147483647.'
        }
    } else if (value === null || !Number.isFinite(Math.fround(Number(value)))) {
        return 'Masukkan angka tanpa pemisah ribuan. Gunakan koma atau titik untuk desimal.'
    } else if (field.min !== undefined && scaled(value) < scaled(field.min) ||
               field.max !== undefined && scaled(value) > scaled(field.max)) {
        return field.max === undefined ? 'Masukkan angka 0 atau lebih.' : 'Masukkan pH antara 0 dan 14.'
    }
}

function checkRanges(base, operations, errors) {
    const changed = new Map(operations.map(({path, value}) => [path, value]))
    for (const group of ranges.values()) {
        if (!group.some(field => changed.has(field.path))) continue
        let previous
        for (const field of group) {
            const {path} = field
            const raw = changed.has(path) ? changed.get(path) : read(base, path)
            if (errors[path]) continue
            if (raw == null) {
                if (field.type === 'integer') errors[path] = 'Lengkapi kedua batas masa tumbuh dalam hari.'
                continue
            }
            const value = decimal(raw)
            const error = numberError(field, value)
            if (error) {
                errors[path] = error
                continue
            }
            if (previous && scaled(previous.value) > scaled(value)) {
                const lower = changed.has(previous.field.path)
                const target = lower ? previous.field : field
                const limit = lower ? field : previous.field
                const bound = format(limit.path, lower ? value : previous.value)
                errors[target.path] = target.label + ' harus ' + bound + (lower ? ' atau kurang.' : ' atau lebih.') +
                    ' Periksa juga ' + limit.label.toLowerCase() + '.'
            }
            previous = {field, value}
        }
    }
}

const species = '/json/nama_ilmiah'

export function safeImage(value) {
    if (/^\/api\/images\/[A-Za-z0-9._ -]+$/.test(value)) return !/\/\.{1,2}$/.test(value)
    if (!/^https?:\/\/[^/@\s]+(?:[/?#]|$)/.test(value) || /[\s\\]/.test(value)) return false
    try {
        const url = new URL(value)
        return !url.username && !url.password
    } catch {
        return false
    }
}

export function evaluate(base, rawByPath = {}, removed = []) {
    const operations = []
    const errors = {}
    if (!String(rawByPath[species] ?? read(base, species) ?? '').trim()) {
        errors[species] = 'Lengkapi nama ilmiah.'
    }
    for (const field of fields) {
        const {path} = field
        const remove = removed.includes(path)
        if (!remove && !Object.hasOwn(rawByPath, path)) continue
        if (!field.editable) {
            errors[path] = 'Kolom ini hanya bisa dibaca. Urungkan perubahan.'
            continue
        }
        const current = read(base, path)
        if (remove) {
            if (numeric(field) || path === species) errors[path] = 'Kolom ini tidak dapat dihapus. Isi nilainya.'
            else if (current != null) operations.push({op: 'REMOVE', path})
            continue
        }
        let value = rawByPath[path]
        if (typeof value !== 'string' || value.length > 4000 || value.includes('\0')) {
            errors[path] = 'Masukkan teks hingga 4.000 karakter.'
            continue
        }
        if (path === species) value = value.trim()
        if (numeric(field)) {
            const normalized = decimal(value)
            const error = numberError(field, normalized)
            if (error) {
                errors[path] = error
                continue
            }
            if (normalized === decimal(current)) continue
            // The server also accepts exact decimal strings when JSON numbers would lose digits.
            value = String(Number(normalized)) === normalized ? Number(normalized) : normalized
        } else {
            if (value === (current ?? '')) continue
            if (!value.trim()) {
                errors[path] ??= 'Isi nilai atau pilih Hapus untuk menghapusnya.'
                continue
            }
            if (field.type === 'image' && !safeImage(value)) {
                errors[path] = 'Gunakan alamat HTTP atau HTTPS tanpa akun, atau pilih berkas foto.'
                continue
            }
            if (field.type === 'select' && !field.options.some(([code]) => value === code)) {
                errors[path] = 'Pilih salah satu nilai dari daftar.'
                continue
            }
        }
        operations.push({op: 'SET', path, value})
    }
    checkRanges(base, operations, errors)
    return {operations, errors}
}

function equivalent(field, left, right) {
    if (left === right) return true
    if (field.path === species) return left?.trim() === right?.trim()
    if (!numeric(field)) return false
    const number = decimal(left)
    return number !== null && number === decimal(right)
}

// Compare intent against the new head without replacing the old originals.
// Keep the exact input for conflict resolution, even for an incomplete number.
export function reconcile(base, {originals = {}, rawByPath = {}, removed = []}) {
    const conflicts = {}
    for (const field of fields) {
        const {path} = field
        const remove = removed.includes(path)
        if (!remove && !Object.hasOwn(rawByPath, path)) continue
        const before = originals[path] ?? null
        const current = read(base, path) ?? null
        const proposed = remove ? null : rawByPath[path]
        if (!equivalent(field, current, before) && !equivalent(field, current, proposed)) {
            conflicts[path] = {before, current, proposed}
        }
    }
    return conflicts
}
