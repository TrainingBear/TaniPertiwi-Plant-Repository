"""Run by BrowserWalkthroughTests against the private, loopback-only test application."""
from driver import Browser
import sys, os, itertools
sequence = itertools.count()

url, token, layout = sys.argv[1:]
mobile = layout=='360'
viewport = 360 if mobile else None
suffix = '-360' if mobile else ''
os.makedirs('build/screens', exist_ok=True)
author = Browser(viewport)
admin = None

def select_plant():
    author.go(url+'/?catalog='+str(next(sequence)))
    author.has('Testa prima')
    pid = author.js("return [...document.querySelectorAll('[data-plant]')].find(a=>a.querySelector('i').textContent==='Testa prima').dataset.plant")
    author.click('[data-plant="'+pid+'"]')
    author.element('#editPlant')
    assert author.js("return document.querySelector('#content h1').innerText==='Contoh' && !document.querySelector('#editor')")
    author.click('#editPlant')
    author.element('#editor')
    return pid

def section(name):
    if mobile:
        author.element('#jump')
        author.js("""const jump=document.querySelector('#jump');
            jump.value=arguments[0];
            jump.dispatchEvent(new Event('change',{bubbles:true}))""",name)
    else:
        author.click('#index a[href="#'+name+'"]')
    author.wait(lambda: author.js("return document.querySelector(arguments[0]).checkVisibility()", '#'+name))

def submitted():
    author.has('Usulan diterima untuk ditinjau. Data terbit belum berubah.')
    author.click('#receiptLink')
    return author.wait(lambda:author.js("return location.pathname==='/me' && location.hash.slice(1)"))

def review(item):
    admin.go(url+'/admin?review='+item+'-'+str(next(sequence)))
    admin.click('[data-item="'+item+'"]')
    admin.click('#claim')
    admin.wait(lambda:admin.js("return document.querySelector('#content .subtle')?.innerText.startsWith('Sedang ditinjau')"))
    admin.element('#note')

def propose_name(name):
    select_plant()
    section('profile')
    author.type('[name="/json/common_name"]',name)
    section('sources')
    author.type('#title','Nama daerah')
    author.type('#description','Nama di wilayah contoh')
    author.click('#reviewChanges')
    author.click('#submit')
    return submitted()

def check_controls(browser):
    if mobile:
        assert browser.js("return innerWidth===360 && document.documentElement.scrollWidth<=innerWidth")
    assert browser.js("""return document.querySelector('#status, #message').getAttribute('role')==='status'
        && document.querySelector('#count').getAttribute('aria-live')==='polite'
        && [...document.querySelectorAll('select,textarea,input:not([type=hidden])')]
            .every(el=>el.labels.length && el.labels[0].textContent.trim())""")

def small_review():
    # Render the actual review DOM with its styles, leaving the live decision untouched.
    admin.js("""const root=document.documentElement.cloneNode(true);
        root.querySelectorAll('script').forEach(s=>s.remove());
        const frame=document.createElement('iframe');
        frame.style='position:fixed;inset:0;width:360px;height:780px;border:none;z-index:10';
        frame.srcdoc='<!doctype html>'+root.outerHTML;
        document.body.append(frame)""")
    admin.wait(lambda: admin.js("""const doc=document.querySelector('iframe').contentDocument;
        const values=doc.querySelector('.comparison dl');
        return !!values && doc.defaultView.getComputedStyle(values).display==='grid'"""))
    assert admin.js("""const doc=document.querySelector('iframe').contentDocument;
        doc.querySelector('.comparison').scrollIntoView();
        return doc.documentElement.scrollWidth<=doc.documentElement.clientWidth""")
    admin.shot('build/screens/review-360')
    admin.js("document.querySelector('iframe').remove()")

try:
    admin = Browser(viewport)
    author.go(f'{url}/fixture/{token}/author')
    admin.go(f'{url}/fixture/{token}/admin')
    pid = select_plant()
    minimum='[name="/ecocrop/PHMIN"]'
    author.type(minimum,'15')
    author.click('#reviewChanges')
    assert author.js("return document.activeElement.id==='errorSummary'")
    author.type(minimum,'5,6' if mobile else '5,5')
    author.click('#reviewChanges')
    assert author.js("return document.querySelector('#submit').disabled")
    author.click('#backToForm')
    assert author.js("return document.activeElement.name==='/ecocrop/PHMIN'")
    section('sources')
    author.type('#title','Koreksi pH')
    author.type('#description','Periksa batas minimum')
    author.click('#addReference')
    author.type('#source','Percobaan')
    author.type('#locator','Tabel')
    author.type('#context','Kultivar contoh')
    author.type('#url','https://example.test/'+'sumber'*50)
    assert author.js("return !!document.querySelector('#addReference')")
    author.click('#addReference')
    author.type('#source-2','Uji kedua')
    author.type('#locator-2','Lampiran')
    author.type('#context-2','Kultivar yang sama')
    author.has('Draf tersimpan di tab ini')
    author.call('POST','/refresh',{})
    author.click('#resumeDraft')
    section('sources')
    assert author.js("return document.querySelector('#source-2').value==='Uji kedua'")
    check_controls(author)
    author.click('#reviewChanges')
    author.click('#submit')
    item = submitted()
    author.has('Koreksi pH')
    review(item)
    admin.type('#note','Sebutkan nomor tabel')
    admin.click('#request-changes')
    admin.wait(lambda:admin.js("return document.querySelector('#content .subtle')?.innerText.startsWith('Perlu perbaikan')"))
    author.go(url+'/me?read='+str(next(sequence))+'#'+item)
    author.has('Sebutkan nomor tabel')
    author.type('#comment','Tabel dua')
    author.click('#reply')
    author.has('Tabel dua')
    author.wait(lambda:author.js("return document.querySelector('#comment')?.value===''") )
    author.click('#resubmit')
    section('sources')
    locator=author.js("""return [...document.querySelectorAll('[data-key="locator"]')]
        .find(field=>field.value==='Tabel').id""")
    author.type('#'+locator,'Tabel 2')
    author.click('#reviewChanges')
    author.click('#submit')
    assert submitted()==item
    author.has('Percobaan 2')
    review(item)
    admin.type('#note','Bukti diperiksa')
    check_controls(admin)
    admin.shot('build/screens/review'+suffix)
    assert admin.js("return document.querySelector('#approve').disabled")
    if mobile:
        assert admin.js("return getComputedStyle(document.querySelector('.comparison dl')).display==='grid'")
    else:
        small_review()
    # Simulate another tab releasing and reclaiming this item after preview.
    admin.js("""const path='/api/admin/contributions/'+location.hash.slice(1);
        return import('/shared.js').then(async ({api,session})=>{
            Object.assign(session,await api('/api/session'));
            for (const op of ['release','claim']) {
                const {attempt,sequence}=await api(path+'/diff');
                await api(path+'/'+op,{attempt,sequence});
            }
        })""")
    admin.click('[data-verify]')
    admin.click('#approve')
    admin.has('pilih keputusan baru')
    assert admin.js("return document.querySelector('#note').value==='Bukti diperiksa' && document.querySelector('#approve').disabled")
    admin.js("document.querySelector('[data-verify]').focus()")
    admin.keyboard(' ')
    for _ in range(4):
        admin.keyboard('\ue004')
    assert admin.js("return document.activeElement.id==='approve' && document.activeElement.matches(':focus-visible')")
    admin.keyboard('\ue007')
    admin.wait(lambda:admin.js("return document.querySelector('#content').innerText.includes('Disetujui')"))
    author.go(url+'/me?read='+str(next(sequence))+'#'+item)
    author.has('Digantikan')
    author.has('Tabel 2')
    author.has('Uji kedua')
    assert not author.js("return document.querySelector('#content').innerText.includes('Periksa hasil penggabungan')")
    assert not author.js("return document.querySelector('#queue').innerText.includes('Sebutkan nomor tabel')")
    author.shot('build/screens/attempts'+suffix)

    propose_name("Ditarik")
    author.click('#withdraw')
    author.click('dialog[open] button.danger')
    author.wait(lambda:author.js("return document.querySelector('#content .subtle')?.innerText.startsWith('Ditarik')"))
    rejected = propose_name('Ditolak')
    review(rejected)
    admin.type('#note','Tidak sesuai')
    admin.click('#reject')
    admin.confirm('Tolak usulan')
    admin.wait(lambda:admin.js("return document.querySelector('#content .subtle')?.innerText.startsWith('Ditolak')"))

    author.call('DELETE','/cookie')
    author.go(url+'/?catalog='+str(next(sequence)))
    author.click('[data-plant="'+pid+'"]')
    author.has('Masuk untuk mengusulkan perubahan')
    assert not author.js("return !!document.querySelector('#editor, #editPlant, #preview')")
    author.click('#account a[href="/"]')
    author.type('#search','NoSuchPlantName')
    author.has('Tidak ada tanaman yang cocok')
    author.type('#search','Testa prima')
    author.has('3 revisi' if mobile else '2 revisi')
    author.click('[href="#history/'+pid+'"]')
    author.has('Riwayat dimulai di sini')
    author.js("document.querySelector('details summary').focus()")
    author.keyboard('\ue007')
    author.click('details[open] button')
    author.has('Tabel 2')
    author.shot('build/screens/history'+suffix)
    # Render the same catalog in narrow layout viewports, independent of the desktop window manager's minimum size.
    for width in ([] if mobile else [360,320]):
        author.go(url+'/?catalog='+str(next(sequence)))
        author.has('Testa prima')
        author.js("""const f=document.createElement('iframe');f.width=arguments[0];f.height=780;
            document.body.replaceChildren(f);fetch('/').then(r=>r.text()).then(s=>f.srcdoc=s)""",width)
        author.wait(lambda:author.js("return !!document.querySelector('iframe').contentDocument?.querySelector('[data-plant] i')"))
        author.js("""const doc=document.querySelector('iframe').contentDocument;
            doc.querySelector('[data-plant] i').textContent='Botanica'.repeat(30)""")
        assert author.js("const d=document.querySelector('iframe').contentDocument.documentElement;return d.scrollWidth<=d.clientWidth")
        author.shot('build/screens/catalog-'+str(width))
        assert author.js("""const frame=document.querySelector('iframe'), doc=frame.contentDocument;
            doc.documentElement.style.fontSize='200%';
            return doc.documentElement.scrollWidth<=doc.documentElement.clientWidth""")
except Exception:
    author.shot('build/screens/author-error')
    if admin: admin.shot('build/screens/admin-error')
    raise
finally:
    author.close()
    if admin: admin.close()
