import {node,link,button,fold,value} from './shared.js'
import {fields,byPath,format,rawValue,decimal} from './plant-fields.js'

const sections = {
    profile:'Profil tanaman', ecocrop:'Lingkungan', care:'Perawatan',
    product:'Kegunaan', images:'Foto', sources:'Sumber'
}
const species = '/json/nama_ilmiah'

function rangeDisplay(group,controls) {
    const box = node('div',null,'range')
    const track = node('div',null,'range-track')
    track.setAttribute('aria-hidden','true')
    const segment = node('span')
    const caption = node('div',null,'actions subtle')
    track.append(segment)
    box.append(track,caption)
    function update(errors) {
        const [min,max,lo,hi] = group.map(({path})=>decimal(controls.get(path).control.value))
        const [a,b,c,d] = [min,max,lo,hi].map(Number)
        const invalid = group.some(({path})=>errors[path])
        track.hidden = invalid || [min,max,lo,hi].includes(null) || !(a<=c && c<=d && d<=b && b>a)
        if (!track.hidden) {
            segment.style.marginLeft = (c-a)/(b-a)*100+'%'
            segment.style.width = (d-c)/(b-a)*100+'%'
        }
        const show = n=>n===null ? '…' : format(group[0].path,n)
        caption.replaceChildren(node('strong','Optimal '+show(lo)+'–'+show(hi)),
            node('span','Batas absolut '+show(min)+'–'+show(max)))
    }
    return {box,update}
}

export function plantForm(editor,state,change) {
    const index = node('nav')
    index.id = 'index'
    index.setAttribute('aria-label','Bagian formulir')
    index.append(node('strong','Bagian formulir'))
    const jump = node('select')
    jump.id = 'jump'
    const label = node('label','Bagian','jump-label')
    label.htmlFor = jump.id
    const sectionsBox = node('div',null,'sections')
    const controls = new Map(), groups = [], panels = {}, links = {}
    const search = node('input')
    const summary = node('aside')
    summary.id = 'summary'
    const margin = node('div')
    const placeholder = node('div')
    const wide = matchMedia('(min-width: 75rem)')
    const switcher = node('div',null,'switcher')
    switcher.append(label,jump)
    editor.append(index,switcher,sectionsBox,margin)

    function positionSummary() {
        const parent = wide.matches ? margin : placeholder
        if (summary.parentElement === parent) return
        if (summary.contains(document.activeElement)) {
            summary.addEventListener('focusout',()=>queueMicrotask(positionSummary),{once:true})
        } else parent.append(summary)
    }
    wide.addEventListener('change',positionSummary)

    function select(section,focus=true) {
        state.section = section
        jump.value = section
        for (const id in panels) {
            panels[id].hidden = id !== section
            if (id===section) links[id].setAttribute('aria-current','location')
            else links[id].removeAttribute('aria-current')
        }
        if (section === 'ecocrop') groups[0].box.after(placeholder)
        else panels[section].append(placeholder)
        if (focus) panels[section].firstChild.focus()
        editor.dispatchEvent(new Event('sectionchange'))
    }
    jump.onchange = ()=>select(jump.value)

    function addField(field) {
        const {path,key,type,editable,hint} = field
        const current = value(state.base,path)
        if (!editable) {
            const display = node('dl')
            display.append(node('dt',field.label+' · '+key),node('dd',format(path,current)))
            if (hint) display.append(node('dd',hint,'hint'))
            return display
        }
        const box = node('div',null,'field')
        const title = node('label',field.label)
        const el = node(['select','textarea'].includes(type) ? type : 'input')
        el.id = 'field-'+key
        el.name = path
        title.htmlFor = el.id
        const original = rawValue(path,current)
        if (type==='select') {
            el.add(new Option('Pilih nilai',''))
            for (const [code] of field.options) el.add(new Option(format(path,code),code))
            if (original && !field.options.some(([code])=>code===original))
                el.add(new Option(original+' (nilai lama)',original))
        }
        if (type==='integer') el.inputMode = 'numeric'
        if (type==='decimal') el.inputMode = 'decimal'
        if (type==='image') el.inputMode = 'url'
        if (path===species) el.required = true
        el.value = state.removed.includes(path) ? '' : state.rawByPath[path] ?? original
        const error = node('p',null,'error hint')
        error.id = el.id+'-error'
        box.append(title)
        const help = node('small',hint)
        help.id = el.id+'-help'
        if (hint) box.append(help)
        el.setAttribute('aria-describedby',[hint && help.id,error.id].filter(Boolean).join(' '))
        box.append(el,error)
        const actions = node('div',null,'actions field-actions')
        const previous = node('small','Sebelumnya '+format(path,current))
        const undo = button('Urungkan',null,()=>{
            el.value = original
            delete state.rawByPath[path]
            state.removed = state.removed.filter(p=>p!==path)
            delete state.conflicts[path]
            change(path,true)
            el.focus()
        },'text')
        actions.append(previous,undo)
        if (current != null && path!==species && !['decimal','integer'].includes(type)) {
            const remove = button('Hapus',null,()=>{
                if (!confirm('Hapus nilai '+field.title+' dari usulan ini?')) return
                state.removed.push(path)
                delete state.rawByPath[path]
                el.value = ''
                change(path,true)
                undo.focus()
            },'text danger')
            actions.append(remove)
        }
        if (/^T(M|OP)/.test(key)) {
            actions.append(button('Ubah tanda ±',null,()=>{
                el.value = el.value.startsWith('-') ? el.value.slice(1) : '-'+el.value
                el.dispatchEvent(new Event('input',{bubbles:true}))
                el.focus()
            },'text'))
        }
        box.append(actions)
        el.oninput = ()=>{
            state.removed = state.removed.filter(p=>p!==path)
            if (el.value===original) delete state.rawByPath[path]
            else state.rawByPath[path] = el.value
            change(path)
        }
        el.onblur = ()=>change(path,true)
        controls.set(path,{box,control:el,error,previous,undo,actions})
        return box
    }

    const eco = fields.filter(f=>f.section==='ecocrop')
    function filter() {
        const query = search.value.trim().toLowerCase()
        for (const group of groups) {
            group.box.hidden = !group.list.some(f=>[f.title,f.key,f.group].some(v=>v.toLowerCase().includes(query)))
            if (query && !group.box.hidden) group.box.open = true
        }
        search.nextElementSibling.hidden = groups.some(g=>!g.box.hidden)
    }
    function environment(panel) {
        const searchLabel = node('label','Cari parameter','sr-only')
        search.type = 'search'
        search.id = 'ecoSearch'
        search.placeholder = 'Cari parameter'
        searchLabel.htmlFor = search.id
        search.oninput = filter
        const bar = node('div',null,'eco-intro')
        const empty = node('p','Parameter tidak ditemukan. Coba nama atau kode lain.')
        empty.hidden = true
        bar.append(node('p','Isi batas toleransi dan rentang optimal sesuai sumber.','subtle'),searchLabel,search,empty)
        panel.append(bar)
        if (!state.base.ecocrop) panel.append(node('p','Belum ada data EcoCrop. Isi hanya parameter yang didukung sumber.','warning'))
        for (const name of new Set(eco.map(f=>f.group))) {
            const list = eco.filter(f=>f.group===name)
            const first = !groups.length
            const box = first ? node('fieldset') : fold(name)
            const count = node('small')
            if (first) box.append(node('legend',name),node('p','Rentang optimal harus berada di dalam batas toleransi.','subtle'))
            box.firstChild.append(count)
            const grid = node('div',null,'pair')
            grid.append(...list.map(addField))
            box.append(grid)
            const range = list.length===4 && list[0].type==='decimal' ? rangeDisplay(list,controls) : null
            if (range) box.append(range.box)
            const legacy = first ? state.base.json.ph : list[0].key==='TMIN' && state.base.json.temp
            if (legacy) box.append(node('p','Periksa kesesuaian dengan teks lama “'+legacy+'”. Teks ini tetap terpisah.','warning'))
            panel.append(box)
            groups.push({box,list,count,range})
        }
    }
    for (const [id,name] of Object.entries(sections)) {
        const panel = panels[id] = node('section')
        panel.id = id
        const a = links[id] = link('','#'+id)
        a.append(node('span',name),node('small'))
        a.onclick = e=>{e.preventDefault();select(id)}
        index.append(a)
        jump.add(new Option(name,id))
        const heading = node('h2',id==='ecocrop'?'Lingkungan tumbuh':name)
        heading.tabIndex = -1
        panel.append(heading)
        if (id==='ecocrop') environment(panel)
        else if (id!=='sources') {
            const stack = node('div',null,'stack')
            if (id==='profile') stack.append(node('small',state.base.json.id ?
                'ID tanaman '+state.base.json.id+' · '+(state.base.ecocrop?'Terhubung ke EcoCrop':'Belum terhubung ke EcoCrop') :
                'ID diberikan setelah usulan disetujui.'))
            stack.append(...fields.filter(f=>f.section===id).map(addField))
            panel.append(stack)
        }
        sectionsBox.append(panel)
    }
    select(state.section,false)
    positionSummary()

    function focus(path) {
        const target = controls.get(path)?.control || document.getElementById(path)
        select(byPath.get(path)?.section || 'sources',false)
        if (search.value) { search.value=''; filter() }
        const parent = target?.closest('details')
        if (parent) parent.open=true
        target?.focus()
    }

    function update(ops,errors) {
        for (const [path,entry] of controls) {
            const {box,error,control,previous,undo,actions} = entry
            const changed = ops.find(o=>o.path===path)
            const removed = changed?.op==='REMOVE'
            const dirty = !!changed || Object.hasOwn(state.rawByPath,path)
            previous.hidden = undo.hidden = !dirty
            previous.textContent = (removed?'Dihapus · ':'')+'Sebelumnya '+format(path,value(state.base,path))
            const remove = actions.querySelector('.danger')
            if (remove) remove.hidden = removed
            box.classList.toggle('changed',!!changed)
            if (errors[path]) control.setAttribute('aria-invalid','true')
            else control.removeAttribute('aria-invalid')
            error.textContent = errors[path] ? 'Kesalahan · '+errors[path] : ''
        }
        for (const {list,count,range} of groups) {
            const n = list.filter(f=>errors[f.path]).length
            count.textContent = n ? ' · '+n+' kesalahan' : ''
            range?.update({...state.errors,...errors})
        }
        for (const [id,name] of Object.entries(sections)) {
            const edits = ops.filter(o=>byPath.get(o.path).section===id).length
            const n = Object.keys(errors).filter(p=>(byPath.get(p)?.section || 'sources')===id).length
            const extra = (edits?' · '+edits+' diubah':'')+(n?' · '+n+' kesalahan':'')
            const mark = links[id].lastChild
            mark.textContent = extra.slice(3)
            mark.classList.toggle('error',!!n)
            jump.querySelector('[value="'+id+'"]').textContent = name+extra
        }
    }
    return {controls,summary,panels,focus,select,update,dispose:()=>wide.removeEventListener('change',positionSummary)}
}
