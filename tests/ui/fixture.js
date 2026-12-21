import {expect} from '@playwright/test'

export const pid = '8fdc45ea-94cc-4af4-bccc-949b7641e603'
export const account = '85c17900-fdd7-456b-849f-79030badf77e'
export const author = {authenticated:true,account,csrfToken:'test-token',
    capabilities:{typedContributions:true, privateImages:true, review:true}}
export const tomat = {
    version:12,
    json:{id:pid,version:12,common_name:'Tomat',nama_ilmiah:'Solanum lycopersicum',
        plant_care:{watering:'Siram pada pagi hari.',unknown:'jaga'},product_system:{unknown:'jaga'}},
    ecocrop:{ScientificName:'Solanum lycopersicum',EcoPortCode:'12',PHMIN:'5',PHMAX:'7.5',PHOPMN:'6',
        PHOPMX:'6.5',TMIN:'10',TMAX:'30',TOPMN:'18',TOPMX:'24',KTMP:'NA',TEXTR:'medium, heavy'}
}
export const row = {id:pid,commonName:'Tomat',scientificName:tomat.json.nama_ilmiah,
    revisionCount:12,contributorCount:3,verificationSummary:{verified:4,eligible:18}}
export async function fixture(page, overrides = {}) {
    const routes = {
        '/api/session':author, '/api/plants':[row], ['/api/plants/by-id/'+pid]:tomat,
        '/api/plants/template':{json:{difficulty:'MEDIUM'}}, ...overrides
    }
    await page.route('**/*', async route => {
        const request = route.request()
        const {origin,pathname} = new URL(request.url())
        if (origin !== 'http://127.0.0.1:18768') return route.abort()
        const template = {'/':'plant-manager','/admin':'admin-review','/me':'admin-review'}[pathname]
        if (template || /^\/[\w-]+\.(css|js)$/.test(pathname)) {
            return route.fulfill({path:'src/main/resources/'+(template ? 'templates/'+template+'.html' : 'static'+pathname)})
        }
        const result = routes[pathname]
        if (typeof result === 'function') return result(route)
        return result ? route.fulfill({json:result}) : route.fulfill({status:404,json:{}})
    })
    return routes
}
export async function edit(page) {
    await page.goto('/#plant/'+pid)
    await page.getByRole('button',{name:'Usulkan perubahan'}).click()
    await expect(page.getByRole('heading',{name:'Lingkungan tumbuh'})).toBeVisible()
}
export const minimum = page => page.getByRole('group',{name:'pH tanah'}).getByLabel('Minimum absolut',{exact:true})
