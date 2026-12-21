import {test, expect} from '@playwright/test'
import {fixture, author, edit} from './fixture.js'

async function openTools(page) {
    await edit(page)
    const jump = page.getByLabel('Bagian', {exact: true})
    if (await jump.isVisible()) await jump.selectOption('images')
    else await page.locator('#index a[href="#images"]').click()
    return page.getByRole('group', {name: 'Pratinjau foto daftar'})
}

test('T07 unsupported uploads stay unavailable and a broken URL is fetched only on request', async ({page}) => {
    await fixture(page, {'/api/session': {...author, capabilities: {typedContributions: true}}})
    let requests = 0
    await page.route('https://example.test/**', route => {
        requests++
        return route.fulfill({status: 404})
    })
    const tools = await openTools(page)
    await expect(tools.getByText('Unggahan pribadi belum tersedia.')).toBeVisible()
    await expect(page.locator('input[type=file]:enabled')).toHaveCount(0)
    await expect(tools.getByText('Belum ada foto.')).toBeVisible()
    const frame = tools.locator('.image-frame')
    const height = (await frame.boundingBox()).height
    await page.getByLabel('Foto daftar', {exact: true}).fill('https://example.test/unpublished.png')
    const preview = tools.getByRole('button', {name: 'Pratinjau alamat'})
    await expect(preview).toBeEnabled()
    await expect(frame.locator('img[src]')).toHaveCount(0)
    expect(requests).toBe(0)
    await preview.press('Enter')
    await expect(page.getByText(/Foto gagal dimuat/)).toBeVisible()
    expect(requests).toBe(1)
    expect((await frame.boundingBox()).height).toBe(height)
})

const file = {
    name: 'PRIVATE-LOCAL.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lU0AAAAASUVORK5CYII=', 'base64')
}

test('T07 choose and cancel a local photo without uploading it or changing the draft', async ({page}) => {
    await page.setViewportSize({width: 320, height: 640})
    let uploaded = false
    await fixture(page, {'/api/images': route => { uploaded = true; return route.abort() }})
    await openTools(page)
    await page.evaluate(() => {
        window.selection = []
        document.addEventListener('pendingphoto', event => window.selection.push(event.detail.pending))
    })
    const input = page.getByLabel('Pilih berkas foto daftar')
    await input.setInputFiles({name: 'gambar.txt', mimeType: 'text/plain', buffer: Buffer.from('test')})
    await expect(page.getByText(/Pilih JPEG atau PNG/)).toBeVisible()
    await input.setInputFiles({...file, buffer: Buffer.alloc(1024 * 1024 + 1)})
    await expect(page.getByText(/Ukuran berkas melebihi/)).toBeVisible()
    await input.setInputFiles(file)
    await expect(page.getByRole('button', {name: 'Simpan foto pribadi'})).toBeEnabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    const src = await page.locator('.image-frame img').getAttribute('src')
    expect(src).toMatch(/^blob:/)
    await page.getByRole('button', {name: 'Batalkan pilihan'}).press('Enter')
    await expect(input).toBeFocused()
    await expect(page.locator('.image-frame img')).toHaveCount(0)
    expect(await page.evaluate(url => fetch(url).then(() => true, () => false), src)).toBe(false)
    await expect(page.getByLabel('Foto daftar', {exact: true})).toHaveValue('')
    expect(await page.evaluate(() => window.selection)).toEqual([true, false])
    expect(uploaded).toBe(false)
})

const stagedPath = '/api/images/058aa3c3-9114-494e-b87d-c641b2a7078e.png'
test('T07 private staging uses the upload route only after confirmation and ignores a late response', async ({page}) => {
    const requests = []
    let release
    const pause = new Promise(resolve => release = resolve)
    await fixture(page, {'/api/images': async route => {
        requests.push(route.request())
        await pause
        return route.fulfill({json: {path: stagedPath}})
    }})
    const tools = await openTools(page)
    const field = page.getByRole('textbox', {name: 'Foto daftar', exact: true})
    const save = tools.getByRole('button', {name: 'Simpan foto pribadi'})
    await tools.getByLabel('Pilih berkas foto daftar').setInputFiles(file)
    await expect(save).toBeEnabled()
    expect(requests).toHaveLength(0)
    await save.press('Enter')
    await expect.poll(() => requests.length).toBe(1)
    await field.fill('https://example.test/new.png')
    const finished = page.waitForResponse('**/api/images')
    release()
    await finished
    await expect(field).toHaveValue('https://example.test/new.png')
    await tools.getByLabel('Pilih berkas foto daftar').setInputFiles(file)
    await expect(save).toBeEnabled()
    await save.press('Enter')
    await expect(field).toHaveValue(stagedPath)
    expect(requests).toHaveLength(2)
    const upload = requests[1]
    expect(upload.method()).toEqual('POST')
    expect(upload.headers()['x-xsrf-token']).toEqual(author.csrfToken)
    expect(upload.headers()['idempotency-key']).toBeTruthy()
    expect(upload.postDataBuffer().toString()).toContain('name="file"')
    await expect(tools.getByText(/Foto pribadi tersimpan/)).toBeVisible()
    expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain(file.name)
})

test('T07 recovering a staged photo restores its path without the file or an automatic request', async ({page}) => {
    let previews = 0
    await fixture(page, {
        '/api/images': {path: stagedPath},
        [stagedPath]: route => {
            previews++
            return route.fulfill({contentType: 'image/png', body: file.buffer})
        }
    })
    const tools = await openTools(page)
    const picker = tools.getByLabel('Pilih berkas foto daftar')
    await picker.setInputFiles(file)
    const save = tools.getByRole('button', {name: 'Simpan foto pribadi'})
    await expect(save).toBeEnabled()
    await save.press('Enter')
    await expect(page.locator('#draftStatus')).toHaveText('Draf tersimpan di tab ini')
    const storage = await page.evaluate(() => JSON.stringify(sessionStorage))
    expect(storage).toContain(stagedPath)
    expect(storage).not.toContain(file.name)
    expect(storage).not.toContain('blob:')
    await page.reload()
    await page.getByRole('button', {name: 'Lanjutkan draf'}).press('Enter')
    await expect(tools.getByText(/pilih ulang berkas/i)).toBeVisible()
    await expect(picker).toHaveValue('')
    await expect(page.getByLabel('Foto daftar', {exact: true})).toHaveValue(stagedPath)
    expect(previews).toBe(0)
    await tools.getByRole('button', {name: 'Pratinjau alamat'}).press('Enter')
    await expect(tools.getByText('Pratinjau dimuat.')).toBeVisible()
    expect(previews).toBe(1)
})
