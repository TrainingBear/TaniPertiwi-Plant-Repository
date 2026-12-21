import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {byPath, fields, format, rawValue} from '../../src/main/resources/static/plant-fields.js'
import {evaluate, reconcile} from '../../src/main/resources/static/plant-editor-state.js'

const tomat = {
    json: {nama_ilmiah: 'Solanum lycopersicum'},
    ecocrop: {PHMIN: '5', PHMAX: '7.5', PHOPMN: '6', PHOPMX: '6.5'}
}
const minimum = '/ecocrop/PHMIN'

test('T04 Tomat · correct one pH limit and return to the normalized original', () => {
    assert.equal(byPath.get(minimum).title, 'pH minimum absolut')
    assert.equal(rawValue(minimum, '5'), '5,0')
    for (const input of ['5,5', '5.50']) {
        const raw = {[minimum]: input}
        const {operations, errors} = evaluate(tomat, raw)
        assert.deepEqual(errors, {})
        assert.deepEqual(operations, [{op: 'SET', path: minimum, value: 5.5}])
        assert.equal(format(minimum, operations[0].value), '5,5')
        assert.equal(raw[minimum], input)
        assert.equal(tomat.ecocrop.PHMIN, '5')
    }
    assert.deepEqual(evaluate(tomat, {[minimum]: '5,00'}), {operations: [], errors: {}})
})

test('T03 all EcoCrop headers appear exactly once and disputed definitions stay locked', () => {
    const source = readFileSync(new URL('../../src/main/kotlin/com/trbear/tanipertiwi/PlantDatabase.kt', import.meta.url), 'utf8')
    const headers = source.match(/val ECO_HEADERS\s*=\s*listOf\(([^)]+)\)/)[1]
    const expected = [...headers.matchAll(/"([^"]+)"/g)].map(match => match[1])
    const eco = fields.filter(f => f.section === 'ecocrop')
    assert.equal(eco.length, 55)
    assert.deepEqual(eco.map(f => f.key).sort(), expected.sort())
    assert.equal(byPath.size, fields.length)
    assert.deepEqual([...new Set(eco.map(f => f.group))].slice(0, 3), ['pH tanah', 'Suhu udara (°C)', 'Curah hujan (mm/tahun)'])
    for (const key of ['EcoPortCode', 'ScientificName', 'KTMPR', 'KTMP', 'TEXTR', 'DRAR', 'PROSY', 'LATMX']) {
        assert.equal(byPath.get('/ecocrop/' + key).editable, false)
    }
    assert.match(byPath.get('/ecocrop/KTMP').hint, /Definisi perlu dikonfirmasi/)
    assert.equal(format('/ecocrop/LIMN', 'heavy shade'), 'Naungan berat (heavy shade)')
    assert.equal(format('/ecocrop/TEXTR', 'medium, unknown'), 'medium, unknown')
})

test('T04 blanks, noise and out-of-bounds numbers do not produce leaf operations', () => {
    for (const [key, raw] of [
        ['PHMIN', ''], ['PHMAX', '15'], ['PHMAX', '14,00000000000000001'], ['PHMIN', '5.'],
        ['PHMIN', '1,234.5'], ['PHMIN', '0xE'], ['TMIN', '1e1'], ['TMIN', 'Infinity'],
        ['RMIN', '-1'], ['GMIN', '4.2'], ['GMAX', '-10']
    ]) {
        const path = '/ecocrop/' + key
        const state = evaluate(tomat, {[path]: raw})
        assert.ok(state.errors[path], key + ' ' + raw)
        assert.deepEqual(state.operations, [])
    }
    const state = evaluate(tomat, {'/ecocrop/TMIN': '-3,5', '/ecocrop/RMIN': '0', [minimum]: '5,00000000000000001'})
    assert.deepEqual(state.errors, {})
    assert.deepEqual(state.operations, [
        {op: 'SET', path: minimum, value: '5.00000000000000001'},
        {op: 'SET', path: '/ecocrop/TMIN', value: -3.5},
        {op: 'SET', path: '/ecocrop/RMIN', value: 0}
    ])
})

test('T04 errors name the changed bound and its nearest comparable limit across gaps', () => {
    const {errors} = evaluate(tomat, {[minimum]: '6,8'})
    assert.equal(errors[minimum], 'Minimum absolut harus 6,0 atau kurang. Periksa juga minimum optimal.')
    const upper = '/ecocrop/PHOPMX'
    assert.match(evaluate(tomat, {[upper]: '5.5'}).errors[upper], /6,0 atau lebih/)
    const gaps = {...tomat, ecocrop: {PHMIN: '5', PHOPMX: '7'}}
    assert.match(evaluate(gaps, {[minimum]: '8'}).errors[minimum], /7,0 atau kurang.*maksimum optimal/)
    assert.deepEqual(evaluate(gaps, {[minimum]: '7'}).errors, {})
})

test('T04 cycle requires two ordered whole numbers of days', () => {
    const min = '/ecocrop/GMIN', max = '/ecocrop/GMAX'
    assert.match(evaluate(tomat, {[min]: '10'}).errors[max], /hari/)
    assert.match(evaluate(tomat, {[min]: '10', [max]: '5'}).errors[min], /5 atau kurang/)
    const valid = evaluate(tomat, {[min]: '5', [max]: '10'})
    assert.deepEqual(valid.errors, {})
    assert.deepEqual(valid.operations.map(op => op.value), [5, 10])
})

const watering = '/json/plant_care/watering'
test('T05 care-only proposals omit missing EcoCrop and preserve hidden siblings and unknown choices', () => {
    const base = {json: {
        nama_ilmiah: 'Solanum lycopersicum', ph: 'Netral', difficulty: 'DIFFICULT_LEGACY',
        min_panen: 45, plant_care: {watering: 'Pagi', unknown: true}, product_system: {unknown: true}
    }}
    const snapshot = structuredClone(base)
    assert.deepEqual(evaluate(base, {[watering]: 'Pagi dan sore', '/json/difficulty': 'DIFFICULT_LEGACY'}), {
        operations: [{op: 'SET', path: watering, value: 'Pagi dan sore'}], errors: {}
    })
    assert.deepEqual(base, snapshot)
    assert.equal(byPath.get('/json/plant_care/pruning').section, 'care')
    assert.equal(byPath.get('/json/prune_guide').section, 'care')
    assert.equal(byPath.get('/json/product_system/industri').section, 'product')
    assert.equal(byPath.get('/json/thumbnail').section, 'images')
    assert.equal(byPath.get('/json/common_names').requiredEvidence, false)
    assert.equal(byPath.get('/json/nama_ilmiah').requiredEvidence, true)
    assert.equal(format('/json/difficulty', 'HARD'), 'Sulit')
})

test('T05 removing a value requires a separate choice and cannot erase a protected or numeric path', () => {
    const base = {...tomat, json: {...tomat.json, plant_care: {watering: 'Pagi'}}}
    const blank = evaluate(base, {[watering]: ''})
    assert.deepEqual(blank.operations, [])
    assert.match(blank.errors[watering], /Hapus/)
    assert.deepEqual(evaluate(base, {[watering]: ''}, [watering]), {
        operations: [{op: 'REMOVE', path: watering}], errors: {}
    })
    for (const path of [minimum, '/json/nama_ilmiah', '/ecocrop/ScientificName', '/ecocrop/KTMP']) {
        const result = evaluate(base, {}, [path])
        assert.deepEqual(result.operations, [])
        assert.ok(result.errors[path])
    }
    assert.deepEqual(evaluate(tomat, {[watering]: ''}), {operations: [], errors: {}})
})

test('T02 a new plant requires a scientific name and uses the same trimmed identity as the server', () => {
    const empty = {json: {difficulty: 'MEDIUM'}}
    const name = '/json/nama_ilmiah'
    for (const raw of [{}, {[name]: ' '}]) assert.match(evaluate(empty, raw).errors[name], /nama ilmiah/i)
    assert.deepEqual(evaluate(empty, {[name]: '  Salvia alba '}).operations, [
        {op: 'SET', path: name, value: 'Salvia alba'}
    ])
    assert.deepEqual(evaluate(tomat, {[name]: ' Solanum lycopersicum '}).operations, [])
})

test('T07 unsafe photo URLs, credentials and paths outside staged images cannot become proposals', () => {
    const path = '/json/thumbnail'
    for (const value of ['javascript:alert(0)', '//a.test/img.jpg', 'https://name@a.test', '/api/images/..', '/api/images/../private', 'data:image/jpeg,abc']) {
        const state = evaluate(tomat, {[path]: value})
        assert.ok(state.errors[path], value)
        assert.deepEqual(state.operations, [])
    }
    for (const value of ['https://a.test/img.png', '/api/images/b123.png']) {
        assert.deepEqual(evaluate(tomat, {[path]: value}).operations, [{op: 'SET', path, value}])
    }
})

test('T03 restored unauthorized, oversized or unrecognized values are never serialized', () => {
    for (const [path, raw] of [
        ['/ecocrop/KTMP', '1'], ['/ecocrop/ScientificName', 'Other species'],
        ['/ecocrop/LIMN', '50 lux'], ['/json/difficulty', 'UNKNOWN'], [watering, 'a'.repeat(4001)],
        ['/json/nama_ilmiah', []], [watering, {arbitrary: true}], ['/json/common_name', 'x\0y']
    ]) {
        const state = evaluate(tomat, {[path]: raw})
        assert.ok(state.errors[path], path)
        assert.deepEqual(state.operations, [])
    }
    assert.deepEqual(evaluate(tomat, {'/json/version': 13, '/json/plant_care': 'object'}).operations, [])
})

test('T08 / T11 only overlapping intent needs resolution and revalidation checks the latest range', () => {
    const base = {...tomat, ecocrop: {...tomat.ecocrop, PHMIN: '5.5', TMIN: '10'}}
    const draft = {
        originals: {[minimum]: '5', '/ecocrop/TMIN': '10.0'},
        rawByPath: {[minimum]: '5,8', '/ecocrop/TMIN': '12'}
    }
    assert.deepEqual(reconcile(base, draft), {
        [minimum]: {before: '5', current: '5.5', proposed: '5,8'}
    })
    const merged = {...base, ecocrop: {...base.ecocrop, PHMIN: '5.80'}}
    assert.deepEqual(reconcile(merged, draft), {})
    assert.deepEqual(evaluate(merged, draft.rawByPath).operations, [{op: 'SET', path: '/ecocrop/TMIN', value: 12}])
    const latest = {...base, ecocrop: {...base.ecocrop, PHMIN: '5', PHOPMN: '5.6'}}
    assert.deepEqual(reconcile(latest, draft), {})
    assert.match(evaluate(latest, draft.rawByPath).errors[minimum], /5,6 atau kurang/)
    assert.equal(draft.originals[minimum], '5')
    assert.equal(draft.rawByPath[minimum], '5,8')
})

test('T08 explicit removal cannot discard an update to a previously saved field', () => {
    const current = {json: {...tomat.json, plant_care: {watering: 'Malam'}}}
    const draft = {originals: {[watering]: 'Pagi'}, rawByPath: {}, removed: [watering]}
    assert.deepEqual(reconcile(current, draft), {[watering]: {before: 'Pagi', current: 'Malam', proposed: null}})
    assert.deepEqual(reconcile(tomat, draft), {})
})
