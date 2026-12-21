import {expect, test} from '@playwright/test'
import {fixture, author, pid, tomat} from './fixture.js'

const id = '43212f09-764d-4b62-b586-605843f781c1'
const date = '2026-12-20T03:40:00Z'
const path = '/ecocrop/PHMIN'
const adminBase = '/api/admin/contributions'
const detail = '/api/contributions/' + id
const reviewer = {...author, account:'07ba71be-5514-4c8d-a109-10ee457d04cb', admin:true}

function example(overrides = {}) {
    const changes = [{op:'SET', path, before:'5', value:'5.8'}]
    const references = [{id:'9',kind:'RESEARCH',title:'Uji pH tanah',locator:'Tabel 2',context:'Tomat dataran rendah',fieldPaths:[path]}]
    return {
        id, plantId:pid, status:'IN_REVIEW', title:'Koreksi pH minimum Tomat',
        description:'Batas absolut mengikuti hasil uji untuk kultivar yang sama.',
        attempt:1, sequence:2, assignedToMe:true, headVersion:12, head:tomat, base:tomat, reviewToken:'first',
        candidate:{ecocrop:{PHMIN:'5.8'}}, result:'READY', changes, references, comments:[],
        activity:[{attempt:1,event:'SUBMIT',createdAt:date}],
        attempts:[{attempt:1,changes,references,submittedAt:date,baseVersion:12}],
        ...overrides
    }
}

async function queue(page, data, session=reviewer) {
    const row = {id,title:data.title,attempt:data.attempt,updatedAt:date,status:data.status,sections:['ecocrop']}
    const routes = await fixture(page, {
        '/api/session':session,
        [session.admin ? adminBase : '/api/me/contributions']:{count:1,items:[row]},
        [session.admin ? adminBase+'/'+id+'/diff' : detail]:data
    })
    await page.goto((session.admin ? '/admin#' : '/me#')+id)
    await expect(page.getByRole('heading',{name:data.title})).toBeVisible()
    return routes
}

test('T10 reviewer gives a reason before requesting a correction', async ({page}) => {
    const data = example()
    const routes = await queue(page,data)
    const posts = []
    routes[adminBase+'/'+id+'/request-changes'] = route => {
        posts.push(route.request().postDataJSON())
        data.status = 'CHANGES_REQUESTED'
        return route.fulfill({json:{id,status:data.status}})
    }
    const request = page.getByRole('button',{name:'Minta perbaikan'})
    await request.click()
    const note = page.getByLabel('Catatan keputusan untuk penulis')
    await expect(note).toBeFocused()
    await expect(note).toHaveAttribute('aria-invalid','true')
    expect(posts).toHaveLength(0)
    await note.fill('Sebutkan tabel yang memuat pH absolut.')
    await request.click()
    await expect(page.locator('#content .subtle').first()).toContainText('Perlu perbaikan')
    expect(posts).toEqual([{attempt:1,sequence:2,note:'Sebutkan tabel yang memuat pH absolut.'}])
})

function conflict() {
    return example({
        headVersion:13, head:{...tomat,ecocrop:{...tomat.ecocrop,PHMIN:'5.5'}},
        mergeStatus:'CONFLICTED',result:'FIELD_CONFLICT',reviewToken:null,
        conflicts:[{path,base:'5',current:'5.5',proposed:'5.8'}],changes:[]
    })
}

test('T11 overlapping changes show all three pH values and block approval', async ({page}) => {
    await queue(page,conflict())
    const diff = page.locator('.comparison')
    await expect(diff.getByRole('heading')).toHaveText('pH minimum absolut')
    await expect(diff.locator('dt')).toHaveText(['Saat mulai','Terbit sekarang','Usulan penulis'])
    await expect(diff.locator('dd')).toHaveText(['5,0','5,5','5,8'])
    await expect(page.getByRole('button',{name:'Setujui dan terbitkan'})).toBeDisabled()
    await expect(page.getByRole('button',{name:'Minta perbaikan'})).toBeEnabled()
})

test('T11 stale token requires a new comparison and decision, independent change retained', async ({page}) => {
    const data = example()
    const routes = await queue(page,data)
    const commands = []
    routes[adminBase+'/'+id+'/approve'] = route => {
        const request = route.request()
        commands.push(request.postDataJSON())
        if (commands.length===1) {
            const updated = {...tomat.ecocrop,TMIN:'12'}
            Object.assign(data,{reviewToken:'second',headVersion:13,mergeStatus:'AUTO_MERGEABLE',
                head:{...tomat,ecocrop:updated},candidate:{ecocrop:{...updated,PHMIN:'5.8'}}})
            return route.fulfill({status:409,json:{code:'HEAD_CHANGED',message:'Tanaman berubah.'}})
        }
        Object.assign(data,{status:'APPROVED',approvedVersion:14,headVersion:15,reviewToken:null})
        return route.fulfill({json:{id,status:data.status,version:14}})
    }
    const verify = page.getByRole('checkbox',{name:/Saya memverifikasi/})
    const approve = page.getByRole('button',{name:'Setujui dan terbitkan'})
    const note = page.getByLabel('Catatan keputusan untuk penulis')
    await note.fill('Tabel sudah sesuai.')
    await verify.check()
    await approve.click()
    await expect(page.locator('#status')).toContainText('pilih keputusan baru')
    await expect(note).toHaveValue('Tabel sudah sesuai.')
    await expect(verify).not.toBeChecked()
    await expect(approve).toBeDisabled()
    await expect(page.locator('#content')).toContainText(/Suhu udara minimum absolut · 10(,0)? → 12(,0)? · °C/)
    await verify.check()
    await approve.click()
    await expect(page.getByRole('link',{name:'Lihat revisi 14'})).toHaveAttribute('href','/#history/'+pid+'/14')
    await expect(approve).toHaveCount(0)
    expect(commands).toEqual(['first','second'].map((reviewToken,i)=>({
        attempt:1,sequence:2,note:'Tabel sudah sesuai.',expectedHeadVersion:12+i,reviewToken,
        fields:[{path,decision:'VERIFIED',evidenceIds:['9']}]
    })))
})

test('T13 an approved link opens and focuses the published revision beyond the latest page', async ({page}) => {
    const data = example({status:'APPROVED',approvedVersion:14,headVersion:65,mine:true})
    const routes = await queue(page,data,author)
    const history = '/api/plants/by-id/'+pid+'/revisions'
    const revision = version => ({version,type:'UPDATE',label:'Kontributor komunitas',publishedAt:date,changes:data.changes})
    const cursors = []
    routes[history] = route => {
        const before = new URL(route.request().url()).searchParams.get('before')
        cursors.push(before)
        const start = before ? Number(before)-1 : 65
        const items = Array.from({length:Math.min(25,start)},(_,i)=>revision(start-i))
        return route.fulfill({json:{items,next:start>25 ? start-24 : null}})
    }
    routes[history+'/14'] = {
        snapshot:{...tomat,version:14,ecocrop:{...tomat.ecocrop,PHMIN:'5.8'}},
        fields:[{path,sourceVersion:14,citations:[{title:'Sumber terbit'}]}]
    }
    routes['/api/session'] = {authenticated:false}

    await page.getByRole('link',{name:'Lihat revisi 14'}).press('Enter')
    const summary = page.locator('summary').filter({hasText:/^v14 ·/})
    await expect(summary).toBeFocused()
    const published = page.locator('details[open]').filter({has:summary})
    await expect(published).toContainText('5,8')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(published).toContainText('Sumber terbit')
    await expect(published.getByRole('heading',{name:path+' · v14'})).toBeFocused()
    expect(cursors.length).toBeLessThanOrEqual(2)

    await page.getByRole('link',{name:'Lihat revisi terbaru'}).click()
    await expect(page.locator('summary').filter({hasText:/^v65 ·/})).toBeVisible()
    await page.getByRole('button',{name:'Revisi sebelumnya'}).press('Enter')
    await expect(page.locator('summary').filter({hasText:/^v40 ·/})).toBeFocused()
})

test('T11 invalid combined range holds the whole proposal', async ({page}) => {
    const current = {...tomat.ecocrop,PHOPMN:'5.6'}
    const data = example({result:'INVALID_CANDIDATE', headVersion:13, head:{...tomat,ecocrop:current},
        candidate:{ecocrop:{...current,PHMIN:'5.8'}},mergeStatus:'AUTO_MERGEABLE',reviewToken:null,
        validation:[{level:'ERROR',path:'/ecocrop/PHOPMN',message:'Urutan batas minimum dan maksimum tidak sesuai.'}]})
    await queue(page,data)
    await expect(page.locator('#content')).toContainText('pH minimum optimal · 6,0 → 5,6')
    await expect(page.locator('#content')).toContainText('Gabungan perubahan tidak valid')
    await expect(page.getByRole('button',{name:'Setujui dan terbitkan'})).toBeDisabled()
    await expect(page.getByRole('button',{name:'Minta perbaikan'})).toBeEnabled()
})

test('T13 private queue and admin exports require the right principal', async ({page}) => {
    const privateReads = []
    await fixture(page,{
        '/api/session':author,
        [adminBase]:route=>{
            privateReads.push(route.request().url())
            return route.fulfill({json:{items:[],count:0}})
        }
    })
    await page.goto('/admin')
    await expect(page.locator('#status')).toContainText('khusus pengelola')
    await expect(page.locator('#exports a')).toHaveCount(0)
    expect(privateReads).toEqual([])
    await page.unrouteAll()
    await page.goto('about:blank')
    await queue(page,example())
    await expect(page.getByRole('link',{name:'Arsip CSV'})).toHaveAttribute('href',adminBase+'/export.csv')
    await expect(page.getByRole('link',{name:'Arsip JSON'})).toHaveAttribute('href',adminBase+'/export.json')
})

test('T13 no self-approval or commands without explicit server capabilities', async ({page}) => {
    const data = example({mine:true})
    const routes = await queue(page,data)
    await expect(page.locator('#approve')).toHaveCount(0)
    data.mine = false
    routes['/api/session'] = {...reviewer,capabilities:{}}
    await page.reload()
    await expect(page.getByRole('heading',{name:data.title})).toBeVisible()
    await expect(page.locator('#content button')).toHaveCount(0)
    await expect(page.locator('#content')).toContainText('hanya dapat dibaca')
})

function feedback() {
    const reason = 'Sebutkan varietas tomat dan halaman yang mendukung batas absolut.'
    return example({
        mine:true,status:'CHANGES_REQUESTED',sequence:3,assignedToMe:false,reviewToken:null,
        activity:[{attempt:1,event:'CHANGES_REQUESTED',reason,createdAt:date}],
        comments:[{attempt:1,path,message:'Apakah baris kedua untuk tomat dataran rendah?',createdAt:date},
            {attempt:1,private:true,message:'CATATAN_PRIVAT_6349',createdAt:date}]
    })
}

test('T10 feedback, reply and correction stay with the current attempt', async ({page}) => {
    const data = feedback()
    const routes = await queue(page,data,author)
    await expect(page.getByText('CATATAN_PRIVAT_6349',{exact:false})).toHaveCount(0)
    await expect(page.getByRole('heading',{name:'Catatan peninjau'})).toBeVisible()
    await expect(page.getByRole('link',{name:'Perbaiki dan kirim ulang'})).toHaveAttribute('href','/#resubmit/'+id)
    const comment = {path,attempt:1,message:'Benar, lihat Tabel 2.',private:false}
    const replies = []
    routes[detail+'/comments'] = route => {
        replies.push(route.request().postDataJSON())
        data.comments.push({...comment,author:true,createdAt:date})
        return route.fulfill({json:{id,attempt:1}})
    }
    await page.getByLabel('Kolom diskusi').selectOption({label:'pH minimum absolut'})
    await page.getByLabel('Komentar').fill(comment.message)
    await page.getByRole('button',{name:'Kirim komentar'}).click()
    await expect(page.getByText(comment.message,{exact:false})).toBeVisible()
    expect(replies).toEqual([comment])
    await expect(page.getByLabel('Komentar')).toHaveValue('')
    await expect(page.locator('#exports a')).toHaveCount(0)
})

test('T10 cancelling withdrawal restores focus; confirming sends attempt and sequence once', async ({page}) => {
    const data = feedback()
    const routes = await queue(page,data,author)
    const commands = []
    routes[detail+'/withdraw'] = route => {
        commands.push(route.request().postDataJSON())
        data.status = 'WITHDRAWN'
        return route.fulfill({json:{id,status:data.status}})
    }
    const opener = page.getByRole('button',{name:'Tarik usulan',exact:true})
    await opener.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button',{name:'Tetap di sini'})).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
    expect(commands).toEqual([])
    await opener.click()
    await dialog.getByRole('button',{name:'Tarik usulan'}).click()
    await expect(page.locator('#content .subtle').first()).toContainText('Ditarik')
    expect(commands).toEqual([{attempt:1,sequence:3}])
    await expect(page.locator('#content button')).toHaveCount(0)
})

const sizes = [[1440,900],[1024,768],[768,1024],[390,844],[360,800],[320,640]]
for (const [name, data, user] of [['feedback',feedback,author],['conflict',conflict,reviewer]]) {
    test('T12 visual matrix · '+name, async ({page}) => {
        await queue(page,data(),user)
        for (const [width,height] of sizes) {
            await page.setViewportSize({width,height})
            const heading = page.getByRole('heading',{name:'Koreksi pH minimum Tomat'})
            await expect(heading).toBeInViewport()
            await expect(page.getByRole('heading',{name:'pH minimum absolut'})).toBeInViewport()
            expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
            if (process.env.CAPTURE==='1') {
                await page.screenshot({path:'docs/plant-editor/after/'+width+'-'+name+'.png'})
            }
        }
        await page.evaluate(()=>document.documentElement.style.fontSize='200%')
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
        await page.getByRole('link',{name:'Kembali ke daftar usulan'}).click()
        await expect(page.getByRole('link',{name:/Koreksi pH minimum Tomat/})).toBeFocused()
    })
}

test('T11 failed refresh cannot reuse an expired review token or lose a decision note', async ({page}) => {
    const data = example()
    const routes = await queue(page,data)
    const attempts = []
    routes[adminBase+'/'+id+'/approve'] = route => {
        attempts.push(route.request().postDataJSON())
        return route.fulfill({status:409,json:{code:'HEAD_CHANGED',message:'Tanaman berubah.'}})
    }
    routes[adminBase+'/'+id+'/diff'] = route => route.fulfill({status:500,json:{}})
    const note = page.getByLabel('Catatan keputusan untuk penulis')
    await note.fill('Periksa satuan sekali lagi.')
    await page.getByRole('checkbox',{name:/Saya memverifikasi/}).check()
    const approve = page.getByRole('button',{name:'Setujui dan terbitkan'})
    await approve.click()
    const retry = page.getByRole('button',{name:'Coba lagi'})
    await expect(retry).toBeVisible()
    await expect(approve).toBeDisabled()
    await expect(note).toHaveValue('Periksa satuan sekali lagi.')
    routes[adminBase+'/'+id+'/diff'] = {...data,reviewToken:'second'}
    await retry.click()
    await expect(page.getByRole('checkbox',{name:/Saya memverifikasi/})).not.toBeChecked()
    await expect(approve).toBeDisabled()
    await expect(note).toHaveValue('Periksa satuan sekali lagi.')
    expect(attempts).toHaveLength(1)
})

test('T10 claim, private comment and rejection use the selected attempt only', async ({page}) => {
    const data = example({status:'PENDING',attempt:2,sequence:5,assignedToMe:false,reviewToken:null})
    data.attempts.push({...data.attempts[0],attempt:2})
    data.comments.push({attempt:1,path,createdAt:date,message:'Kultivar pada percobaan pertama.'})
    const routes = await queue(page,data)
    const sent = []
    for (const action of ['claim','comments','reject']) {
        const url = (action==='comments' ? detail : adminBase+'/'+id)+'/'+action
        routes[url] = route => {
            const body = route.request().postDataJSON()
            sent.push(body)
            if (action==='claim') Object.assign(data,{status:'IN_REVIEW',sequence:6,assignedToMe:true,reviewToken:'current'})
            if (action==='comments') data.comments.push({...body,createdAt:date})
            if (action==='reject') {
                data.status = 'REJECTED'
                data.activity.push({event:'REJECTED',reason:body.note,attempt:2,createdAt:date})
            }
            return route.fulfill({json:{id,status:data.status,attempt:2,sequence:data.sequence}})
        }
    }
    await expect(page.locator('#approve')).toHaveCount(0)
    await page.getByRole('button',{name:'Ambil untuk ditinjau'}).click()
    await page.getByLabel('Catatan khusus pengelola').check()
    await page.getByLabel('Komentar').fill('Catatan internal.')
    await page.getByRole('button',{name:'Kirim komentar'}).click()
    await expect(page.getByText('Catatan internal.')).toBeVisible()
    await expect(page.getByText('Kultivar pada percobaan pertama.')).not.toBeVisible()
    await page.getByText('Percobaan 1 · Digantikan').click()
    await expect(page.getByText('Kultivar pada percobaan pertama.')).toBeVisible()
    const reject = page.getByRole('button',{name:'Tolak'})
    await reject.click()
    const note = page.getByLabel('Catatan keputusan untuk penulis')
    await expect(note).toBeFocused()
    await note.fill('Spesies berbeda.')
    page.once('dialog',dialog=>dialog.accept())
    await reject.click()
    await expect(page.getByText('Spesies berbeda.')).toBeVisible()
    await expect(page.locator('#content button')).toHaveCount(0)
    expect(sent).toEqual([
        {attempt:2,sequence:5},
        {attempt:2,path,message:'Catatan internal.',private:true},
        {attempt:2,sequence:6,note:'Spesies berbeda.'}
    ])
})
