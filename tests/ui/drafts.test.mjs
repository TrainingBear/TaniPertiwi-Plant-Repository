import test from 'node:test'
import assert from 'node:assert/strict'
import {draftStore} from '../../src/main/resources/static/plant-drafts.js'

const owner = {account: 'account-1', pid: 'tomat'}
const draft = {
    rawByPath: {'/ecocrop/PHMIN': '5,5'}, removed: [], originals: {'/ecocrop/PHMIN': '5'},
    operations: [{op: 'SET', path: '/ecocrop/PHMIN', value: 5.5}],
    version: 12, section: 'ecocrop', title: 'Koreksi pH', references: []
}

test('T08 blocked storage keeps the edit in memory and never promises recovery', () => {
    const tab = new EventTarget()
    Object.defineProperty(tab, 'sessionStorage', {get() { throw new Error('Blocked') }})
    const messages = []
    const store = draftStore(owner, text => messages.push(text), tab)
    assert.equal(store.load(), null)
    store.save(draft)
    store.flush()
    assert.deepEqual(store.load().rawByPath, draft.rawByPath)
    assert.equal(store.saved(), false)
    assert.equal(messages.at(-1), 'Draf hanya tersimpan selama halaman ini terbuka')
    store.dispose()
})

function browserTab() {
    const values = new Map()
    const tab = new EventTarget()
    tab.sessionStorage = {
        setItem(key, value) { values.set(key, value) },
        getItem(key) { return values.get(key) ?? null },
        removeItem(key) { values.delete(key) }
    }
    return {tab, values}
}

test('T08 the last input is recoverable only after 400 ms of inactivity', t => {
    t.mock.timers.enable({apis: ['setTimeout']})
    const {tab, values} = browserTab()
    const messages = []
    const store = draftStore(owner, text => messages.push(text), tab)
    store.save(draft)
    t.mock.timers.tick(350)
    store.save({...draft, title: 'Koreksi pH minimum'})
    t.mock.timers.tick(399)
    assert.equal(store.saved(), false)
    assert.equal(values.size, 0)
    assert.equal(messages.at(-1), 'Menyimpan draf…')
    t.mock.timers.tick(1)
    assert.equal(messages.at(-1), 'Draf tersimpan di tab ini')
    assert.equal(store.saved(), true)
    const saved = JSON.parse(values.get('plant-draft:1:account-1:tomat::0'))
    assert.equal(saved.title, 'Koreksi pH minimum')
    assert.ok(Number.isFinite(Date.parse(saved.timestamp)))
    store.dispose()
})

test('T08 resume requires the same account, target and contribution attempt', () => {
    const {tab, values} = browserTab()
    const context = {...owner, prior: {id: 'change', attempt: 2}}
    const open = target => draftStore(target, () => {}, tab)
    const store = open(context)
    store.save(draft)
    store.flush()
    store.dispose()
    const resumed = open(context)
    assert.deepEqual(resumed.load().operations, draft.operations)
    assert.equal(resumed.saved(), true)
    for (const patch of [{account: 'author-2'}, {pid: 'cabe'}, {prior: null},
        {prior: {id: 'another', attempt: 2}}, {prior: {id: 'change', attempt: 3}}]) {
        assert.equal(open({...context, ...patch}).load(), null)
    }
    for (const account of [undefined, 'author@example.test']) {
        const anonymous = open({...context, account})
        anonymous.save(draft)
        anonymous.flush()
        assert.equal(anonymous.saved(), false)
    }
    assert.equal(values.size, 1)
    const created = open({account: owner.account, id: 'new-1'})
    created.save(draft)
    created.flush()
    assert.equal(open({account: owner.account, id: 'new-2'}).load(), null)
})

test('T08 pagehide flushes at once and clear or dispose cannot leave a delayed write', t => {
    t.mock.timers.enable({apis: ['setTimeout']})
    const {tab, values} = browserTab()
    const store = draftStore(owner, () => {}, tab)
    store.save(draft)
    tab.dispatchEvent(new Event('pagehide'))
    assert.equal(store.saved(), true)
    assert.equal(values.size, 1)
    store.save({...draft, title: 'Judul baru'})
    assert.equal(store.saved(), false)
    store.clear()
    t.mock.timers.tick(400)
    assert.equal(values.size, 0)
    assert.equal(store.load(), null)
    store.save(draft)
    store.dispose()
    tab.dispatchEvent(new Event('pagehide'))
    t.mock.timers.tick(400)
    assert.equal(values.size, 0)
})

test('T08 recovery keeps field links, excludes private notes and refuses stale saved status on quota errors', () => {
    const {tab, values} = browserTab()
    const messages = []
    const store = draftStore(owner, text => messages.push(text), tab)
    const source = {title: 'Uji', fieldPaths: ['/ecocrop/PHMIN'], locator: 'Tabel 2'}
    store.save({...draft, references: [{...source, privateNotes: 'PRIVATE'}],
        uncertainKey: 'retry-1', csrfToken: 'PRIVATE', file: 'PRIVATE', comments: ['PRIVATE']})
    store.flush()
    const [raw] = values.values()
    assert.doesNotMatch(raw, /PRIVATE/)
    assert.deepEqual(JSON.parse(raw).references, [source])
    assert.equal(JSON.parse(raw).uncertainKey, 'retry-1')
    tab.sessionStorage.setItem = () => { throw new Error('Quota exceeded') }
    store.save({...draft, title: 'Revisi'})
    store.flush()
    assert.equal(store.saved(), false)
    assert.equal(store.load().title, 'Revisi')
    assert.equal(messages.at(-1), 'Draf hanya tersimpan selama halaman ini terbuka')
    store.dispose()
})
