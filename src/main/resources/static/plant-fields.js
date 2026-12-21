function field(section, key, label, config = {}) {
    const prefix = {ecocrop: '/ecocrop', care: '/json/plant_care', product: '/json/product_system'}[section] ?? '/json'
    return {
        section, key, path: prefix + '/' + key, label, title: label, group: '', unit: '', hint: '',
        type: 'text', options: [], editable: true, requiredEvidence: !['common_name', 'common_names'].includes(key),
        ...config
    }
}

const eco = (group, key, label, config) => field('ecocrop', key, label, {group, ...config})

function range(group, metric, unit, keys, config = {}) {
    const labels = ['Minimum absolut', 'Maksimum absolut', 'Minimum optimal', 'Maksimum optimal']
    return keys.map((key, i) => eco(group, key, labels[i], {
        title: metric + ' ' + labels[i].toLowerCase(), unit, type: 'decimal', rank: [0, 3, 1, 2][i], ...config
    }))
}

// Keep the source string intact until the dictionary and the consumer agree.
function unconfirmed(group, entries) {
    return entries.map(([key, label]) => eco(group, key, label, {
        editable: false, hint: 'Definisi perlu dikonfirmasi.'
    }))
}

// Wire values match the origin codes in the server's TranslatableEnum types.
const light = [
    ['heavy shade', 'Naungan berat'], ['light shade', 'Naungan ringan'],
    ['cloudy skies', 'Langit berawan'], ['clear skies', 'Langit cerah'], ['very bright', 'Sangat terang']
]
const levels = [['low', 'Rendah'], ['moderate', 'Sedang'], ['high', 'Tinggi']]
const climate = 'Iklim dan siklus'
const tolerance = 'Toleransi dan drainase'
const source = 'Identitas sumber'
const form = 'Bentuk dan habitat'

export const fields = [
    field('profile', 'nama_ilmiah', 'Nama ilmiah', {hint: 'Wajib diisi. Cocokkan nama spesies dengan sumber.'}),
    field('profile', 'common_name', 'Nama umum'),
    field('profile', 'common_names', 'Nama lain', {hint: 'Pisahkan setiap nama dengan koma.'}),
    field('profile', 'taxon', 'Takson'),
    field('profile', 'difficulty', 'Tingkat kesulitan', {
        type: 'select', options: [['EASY', 'Mudah'], ['MEDIUM', 'Sedang'], ['HARD', 'Sulit']]
    }),
    field('profile', 'description', 'Deskripsi', {type: 'textarea'}),

    ...range('pH tanah', 'pH', '', ['PHMIN', 'PHMAX', 'PHOPMN', 'PHOPMX'], {min: 0, max: 14}),
    ...range('Suhu udara (°C)', 'Suhu udara', '°C', ['TMIN', 'TMAX', 'TOPMN', 'TOPMX']),
    ...range('Curah hujan (mm/tahun)', 'Curah hujan', 'mm/tahun', ['RMIN', 'RMAX', 'ROPMN', 'ROPMX'], {
        min: 0, hint: 'Pastikan sumber memakai periode satu tahun.'
    }),
    ...unconfirmed('Lokasi', [
        ['LATMN', 'Lintang minimum absolut'], ['LATMX', 'Lintang maksimum absolut'],
        ['LATOPMN', 'Lintang minimum optimal'], ['LATOPMX', 'Lintang maksimum optimal']
    ]),
    eco('Lokasi', 'ALTMX', 'Ketinggian maksimum', {type: 'decimal', unit: 'm dpl', hint: 'Meter di atas permukaan laut.'}),
    ...range('Cahaya', 'Cahaya', '', ['LIMN', 'LIMX', 'LIOPMN', 'LIOPMX'], {type: 'select', options: light}),
    ...unconfirmed('Tanah', [['DEP', 'Kedalaman tanah'], ['DEPR', 'Kedalaman tanah absolut']]),
    eco('Tanah', 'TEXT', 'Tekstur tanah optimal', {type: 'select', options: [
        ['heavy', 'Berat (liat)'], ['medium', 'Sedang (lempung)'], ['light', 'Ringan (pasir)'],
        ['wide', 'Luas'], ['organic', 'Organik']
    ]}),
    ...unconfirmed('Tanah', [['TEXTR', 'Tekstur tanah absolut']]),
    eco('Tanah', 'FER', 'Kesuburan tanah optimal', {type: 'select', options: levels}),
    ...unconfirmed('Tanah', [['FERR', 'Kesuburan tanah absolut']]),
    ...unconfirmed(tolerance, [['TOX', 'Toksisitas tanah'], ['TOXR', 'Toksisitas tanah absolut']]),
    eco(tolerance, 'SAL', 'Salinitas tanah optimal', {type: 'select', options: [['none', 'Tidak ada'], ...levels]}),
    ...unconfirmed(tolerance, [['SALR', 'Salinitas tanah absolut']]),
    eco(tolerance, 'DRA', 'Drainase optimal', {type: 'select', options: [
        ['poorly (saturated >50% of year)', 'Buruk'], ['well (dry spells)', 'Baik'],
        ['excessive (dry/moderately dry)', 'Berlebihan']
    ]}),
    ...unconfirmed(tolerance, [['DRAR', 'Drainase absolut']]),
    ...unconfirmed(climate, [['KTMPR', 'Batas suhu saat dormansi'], ['KTMP', 'Batas suhu saat awal pertumbuhan']]),
    eco(climate, 'PHOTO', 'Fotoperiode', {type: 'select', options: [
        ['short day', 'Hari pendek'], ['long day', 'Hari panjang'], ['neutral day', 'Hari netral'], ['sensitive', 'Sensitif']
    ]}),
    ...unconfirmed(climate, [
        ['CLIZ', 'Zona iklim'], ['ABITOL', 'Toleransi abiotik'], ['ABISUS', 'Kerentanan abiotik'],
        ['INTRI', 'Risiko introduksi'], ['PROSY', 'Sistem produksi']
    ]),
    eco(climate, 'GMIN', 'Masa tumbuh minimum', {type: 'integer', unit: 'hari', rank: 0}),
    eco(climate, 'GMAX', 'Masa tumbuh maksimum', {type: 'integer', unit: 'hari', rank: 1}),
    ...unconfirmed(form, [['LIFO', 'Bentuk hidup'], ['HABI', 'Habitat']]),
    eco(form, 'LISPA', 'Siklus hidup', {type: 'select', options: [
        ['ephemeral', 'Efemer'], ['annual', 'Semusim'], ['perennial', 'Menahun'], ['biennial', 'Dua musim']
    ]}),
    ...unconfirmed(form, [['PHYS', 'Fisiologi'], ['CAT', 'Kategori tanaman'], ['PLAT', 'Atribut tanaman']]),
    eco(source, 'EcoPortCode', 'Kode EcoPort', {editable: false}),
    eco(source, 'ScientificName', 'Nama ilmiah sumber', {editable: false, hint: 'Mengikuti nama ilmiah di profil setelah disetujui.'}),
    eco(source, 'AUTH', 'Otoritas nama'),
    eco(source, 'FAMNAME', 'Nama famili'),
    eco(source, 'SYNO', 'Sinonim', {type: 'textarea'}),
    eco(source, 'COMNAME', 'Nama umum sumber', {type: 'textarea'}),

    field('care', 'watering', 'Penyiraman', {
        type: 'textarea', hint: 'Jelaskan kapan menyiram dan cara memeriksa kelembapan tanah.'
    }),
    field('care', 'sunlight', 'Sinar matahari', {
        type: 'textarea', hint: 'Sebutkan lama penyinaran dan kebutuhan naungan.'
    }),
    field('care', 'fertilization', 'Pemupukan', {
        type: 'textarea', hint: 'Cantumkan jenis pupuk, dosis dan jadwal pemberian.'
    }),
    field('care', 'pruning', 'Pemangkasan', {
        type: 'textarea', hint: 'Ringkas bagian yang perlu dipangkas dan waktunya.'
    }),
    field('care', 'pest_disease_management', 'Pengendalian hama dan penyakit', {
        type: 'textarea', hint: 'Sebutkan gejala, cara mencegah dan langkah penanganan.'
    }),
    field('care', 'prune_guide', 'Panduan pemangkasan', {
        path: '/json/prune_guide', type: 'textarea', hint: 'Uraikan alat dan langkah pemangkasan secara berurutan.'
    }),

    field('product', 'komersial', 'Komersial', {type: 'textarea', hint: 'Jelaskan hasil tanaman yang bisa dijual.'}),
    field('product', 'rumah_tangga', 'Rumah tangga', {type: 'textarea', hint: 'Jelaskan pemanfaatan sehari-hari di rumah.'}),
    field('product', 'industri', 'Industri', {type: 'textarea', hint: 'Sebutkan bahan baku dan produk olahannya.'}),

    field('images', 'thumbnail', 'Foto daftar', {type: 'image', hint: 'Foto persegi untuk daftar tanaman.'}),
    field('images', 'fullsize', 'Foto lengkap', {type: 'image', hint: 'Foto utuh untuk halaman tanaman.'})
]

export const byPath = new Map(fields.map(field => [field.path, field]))

// Match PlantValidation's 64-character, 50-place decimal envelope without rounding.
export function decimal(value) {
    const text = String(value ?? '').trim()
    if (text.length > 64 || !/^[+-]?\d+([.,]\d{1,50})?$/.test(text)) return null
    const [integer, fraction = ''] = text.replace(/^[+-]/, '').split(/[.,]/)
    const digits = fraction.replace(/0+$/, '')
    const number = integer.replace(/^0+(?=\d)/, '') + (digits ? '.' + digits : '')
    return text.startsWith('-') && number !== '0' ? '-' + number : number
}

export function rawValue(path, value) {
    const number = byPath.get(path)?.type === 'decimal' ? decimal(value) : null
    if (number === null) return String(value ?? '')
    if (number.includes('.')) return number.replace('.', ',')
    return path.startsWith('/ecocrop/PH') ? number + ',0' : number
}

export function format(path, value) {
    const field = byPath.get(path)
    const option = field?.options.find(([code]) => code === value)
    if (option) return field.section === 'ecocrop' ? option[1] + ' (' + value + ')' : option[1]
    return rawValue(path, value) || 'Belum tersedia'
}
