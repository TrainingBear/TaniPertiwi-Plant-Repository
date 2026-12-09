async function init() {
    async function createProfilePanels() {
        let categories = await request("/api/origin/complete/categories")
        return [
            {
                title: 'Identitas', fields: [
                    ['nama_ilmiah', 'Nama ilmiah', 'Wajib diisi; kunci pemetaan pada repository.'],
                    ['common_name', 'Nama umum'],
                    ['taxon', 'Takson'],
                    // ['plant_attributes', 'Atribut tanaman', 'Pilih satu atau beberapa atribut yang sesuai. Setiap pilihan dipisahkan dengan koma.', 'enum-multi', [
                    //     {first: 'Ditanam skala besar', second: 'grown on large scale'},
                    //     {first: 'Ditanam skala kecil', second: 'grown on small scale'},
                    //     {first: 'Dipanen dari alam', second: 'harvested from wild'},
                    //     {first: 'Sebelumnya ditanam luas', second: 'previously widely grown'},
                    //     {first: 'Lainnya', second: 'other'}
                    // ]],
                    ['difficulty', 'Tingkat kesulitan', 'Pilih tingkat kesulitan perawatan.', 'select', [
                        {first: 'EASY', second: 'EASY'}, {first: 'MEDIUM', second: 'MEDIUM'}, {
                            first: 'HARD',
                            second: 'HARD'
                        }]]
                ]
            },
            {
                title: 'Media & deskripsi', fields: [
                    ['thumbnail', 'URL thumbnail', 'Gambar kecil untuk daftar tanaman.'],
                    ['fullsize', 'URL gambar penuh', 'Gambar utama tanaman.'],
                    ['common_names', 'Nama-nama lain', 'Pisahkan setiap nama dengan koma.', 'textarea'],
                    ['description', 'Deskripsi singkat', 'Ringkasan tanaman untuk pengguna.', 'textarea'],
                    ['prune_guide', 'Panduan pemangkasan', 'Petunjuk khusus jika diperlukan.', 'textarea']
                ]
            }
        ]
    }

    const profilePanels = await createProfilePanels()

    const carePanels = [{
        title: 'Rutinitas perawatan', fields: [
            ['watering', 'Penyiraman', 'Contoh: 2–3 kali per minggu; biarkan lapisan tanah atas mengering.', 'textarea'],
            ['pest_disease_management', 'Kontrol hama & penyakit', 'Sebutkan pencegahan, gejala umum, atau penanganannya.', 'textarea'],
            ['fertilization', 'Pemupukan', 'Tuliskan jenis pupuk dan frekuensi pemberiannya.', 'textarea'],
            ['sunlight', 'Sinar matahari', 'Contoh: matahari penuh (6+ jam) atau teduh sebagian.', 'textarea'],
            ['pruning', 'Pemangkasan', 'Jelaskan bagian tanaman dan waktu pemangkasan.', 'textarea']
        ]
    }];

    const productPanels = [{
        title: 'Kegunaan produk', fields: [
            ['komersial', 'Komersial', 'Potensi produk atau pasar komersial.', 'textarea'],
            ['rumah_tangga', 'Rumah tangga', 'Kegunaan untuk konsumsi atau kebutuhan rumah tangga.', 'textarea'],
            ['industri', 'Industri', 'Bahan baku atau aplikasi industri.', 'textarea']
        ]
    }];

    const ecocropPanels = [
        {
            title: 'Identitas sumber', fields: [
                ['EcoPortCode', 'Kode EcoPort'], ['ScientificName', 'Nama ilmiah'], ['AUTH', 'Otoritas nama'],
                ['FAMNAME', 'Klasifikasi famili'], ['SYNO', 'Sinonim', 'Pisahkan sinonim dengan koma.', 'textarea'],
                ['COMNAME', 'Nama umum', 'Daftar nama umum dari sumber EcoCrop.', 'textarea']
            ]
        },
        {
            title: 'Habit & kategori', fields: [
                ['LIFO', 'Bentuk hidup'], ['HABI', 'Habitus'], ['LISPA', 'Siklus hidup'], ['PHYS', 'Fisiognomi'],
                ['CAT', 'Kategori tanaman'], ['PLAT', 'Sistem penanaman']
            ]
        },
        {
            title: 'Suhu, curah hujan & pH', fields: [
                ['TOPMN', 'Suhu optimal minimum', '°C.'], ['TOPMX', 'Suhu optimal maksimum', '°C.'],
                ['TMIN', 'Suhu minimum', '°C.'], ['TMAX', 'Suhu maksimum', '°C.'],
                ['ROPMN', 'Curah hujan optimal minimum', 'mm per tahun.'], ['ROPMX', 'Curah hujan optimal maksimum', 'mm per tahun.'],
                ['RMIN', 'Curah hujan minimum', 'mm per tahun.'], ['RMAX', 'Curah hujan maksimum', 'mm per tahun.'],
                ['PHOPMN', 'pH optimal minimum'], ['PHOPMX', 'pH optimal maksimum'],
                ['PHMIN', 'pH minimum'], ['PHMAX', 'pH maksimum']
            ]
        },
        {
            title: 'Lokasi, ketinggian & cahaya', fields: [
                ['LATOPMN', 'Lintang optimal minimum', 'Derajat lintang.'], ['LATOPMX', 'Lintang optimal maksimum', 'Derajat lintang.'],
                ['LATMN', 'Lintang minimum', 'Derajat lintang.'], ['LATMX', 'Lintang maksimum', 'Derajat lintang.'],
                ['ALTMX', 'Ketinggian maksimum', 'Meter di atas permukaan laut.'],
                ['LIOPMN', 'Cahaya optimal minimum'], ['LIOPMX', 'Cahaya optimal maksimum'],
                ['LIMN', 'Cahaya minimum'], ['LIMX', 'Cahaya maksimum']
            ]
        },
        {
            title: 'Kedalaman, tekstur & kesuburan tanah', fields: [
                ['DEP', 'Kedalaman tanah'], ['DEPR', 'Kedalaman tanah (referensi)'],
                ['TEXT', 'Tekstur tanah', 'Gunakan istilah tekstur dari EcoCrop.', 'textarea'],
                ['TEXTR', 'Tekstur tanah (referensi)', 'Gunakan istilah tekstur dari EcoCrop.', 'textarea'],
                ['FER', 'Kesuburan tanah'], ['FERR', 'Kesuburan tanah (referensi)']
            ]
        },
        {
            title: 'Toleransi & drainase', fields: [
                ['TOX', 'Toleransi toksisitas'], ['TOXR', 'Toksisitas (referensi)'],
                ['SAL', 'Toleransi salinitas'], ['SALR', 'Salinitas (referensi)'],
                ['DRA', 'Kebutuhan drainase'], ['DRAR', 'Drainase (referensi)']
            ]
        },
        {
            title: 'Iklim & siklus pertumbuhan', fields: [
                ['KTMPR', 'Klasifikasi Köppen utama'], ['KTMP', 'Klasifikasi Köppen'],
                ['PHOTO', 'Fotoperiode'], ['CLIZ', 'Zona iklim', 'Daftar zona iklim yang sesuai.', 'textarea'],
                ['ABITOL', 'Toleransi abiotik'], ['ABISUS', 'Kerentanan abiotik'],
                ['INTRI', 'Sifat intrusi'], ['PROSY', 'Sistem perbanyakan'],
                ['GMIN', 'Masa tumbuh minimum', 'Hari.'], ['GMAX', 'Masa tumbuh maksimum', 'Hari.']
            ]
        }
    ];
    let selected = null, signedIn = false, csrfToken = '';
    const find = s => document.querySelector(s);

    async function request(url, options) {
        options = options || {};
        const method = (options.method || 'GET').toUpperCase();
        const headers = new Headers(options.headers || {});
        if (method !== 'GET' && csrfToken) headers.set('X-XSRF-TOKEN', csrfToken);
        options = {...options, headers};
        const res = await fetch(url, options);

        if (!res.ok) throw new Error((await res.text()) || res.statusText);
        return res.status === 204 ? null : res.json();
    }

    async function loadSession() {
        const session = await request('/api/session');
        signedIn = session.authenticated === true;
        csrfToken = session.csrfToken || '';
        find('#signIn').hidden = signedIn;
        find('#signedInAs').hidden = !signedIn;
        find('#signedInAs').textContent = session.email || session.name || 'Signed in';
        find('#signOut').hidden = !signedIn;
        find('#logoutCsrf').value = csrfToken;
        find('#adminLink').hidden = session.admin !== true;
        find('#newPlant').hidden = !signedIn;
    }

    async function loadList() {
        const items = await request('/api/plants?query=' + encodeURIComponent(find('#search').value));
        find('#count').textContent = `${items.length} plants`;
        find('#plantList').replaceChildren(...items.map((item, i) => {
            const button = document.createElement('button');
            button.className = 'plant';
            let unknown = item.needsScientificName === true || item.scientificName === ''
            button.innerHTML = `<strong>${escapeHtml(unknown ? 'Needs scientific name' : item.scientificName)}</strong><small>${escapeHtml(item.commonName || item.family || 'No common name')}</small>`;
            button.onclick = () => {
                !unknown ? openPlant(item.scientificName) : openPlantByCommon(item.commonName);
            }
            return button;
        }));
    }

    function escapeHtml(s) {
        const d = document.createElement('div');
        d.textContent = s || '';
        return d.innerHTML;
    }

    async function openPlantByCommon(common) {
        selected = await request('/api/plants/common/' + encodeURIComponent(common));
        render(false);
    }

    async function openPlant(name) {
        selected = await request('/api/plants/' + encodeURIComponent(name));
        render(false);
    }

    function addField(container, [key, title, hint, type, options], value) {
        const wrapper = document.createElement('label');
        const isTextArea = type === 'textarea';
        const isSelect = ['select', 'select-multiple', 'enum-select', 'enum-multi'].includes(type);
        const isMultiSelect = type === 'select-multiple' || type === 'enum-multi';
        wrapper.className = isTextArea || isMultiSelect ? 'field field-wide' : 'field';
        const labelText = document.createElement('span');
        labelText.className = 'field-label';
        labelText.textContent = title;
        wrapper.append(labelText);
        if (hint) {
            const help = document.createElement('small');
            help.className = 'field-hint';
            help.textContent = hint;
            wrapper.append(help);
        }
        const input = document.createElement(isTextArea ? 'textarea' : isSelect ? 'select' : 'input');
        input.name = `${container}:${key}`;
        if (isSelect) {
            input.multiple = isMultiSelect;
            input.size = isMultiSelect ? Math.min(Math.max((options?.length ?? 0) + 1, 3), 8) : 1;
            if (!input.multiple) {
                const emptyOption = new Option('Pilih opsi…', '');
                input.add(emptyOption);
            }
            options.forEach(option => input.add(new Option(option.first, option.second)));
            if (value && !input.multiple && !options.some(option => option.second === value)) {
                input.add(new Option(value, value));
            }
            if (input.multiple) {
                const selectedValues = String(value ?? '').split(',').map(v => v.trim()).filter(Boolean);
                const selectedSet = new Set(selectedValues);
                Array.from(input.options).forEach(option => {
                    option.selected = selectedSet.has(option.value);
                });
            } else {
                input.value = value ?? '';
            }
        } else {
            input.value = value ?? '';
        }
        wrapper.append(input);
        return wrapper;
    }

    function renderPanels(container, panels, values) {
        const target = find(container);
        panels.forEach(panel => {
            const section = document.createElement('section');
            section.className = 'field-panel';
            const heading = document.createElement('h3');
            heading.textContent = panel.title;
            const fields = document.createElement('div');
            fields.className = 'panel-fields';
            panel.fields.forEach(
                field =>
                    fields.append(
                        addField(container, field, values?.[field[0]])
                    )
            );
            section.append(heading, fields);
            target.append(section);
        });
    }

    function render(isNew) {
        // find('#empty').hidden = true;
        find('#editor').hidden = false;
        find('#profile').replaceChildren();
        find('#care').replaceChildren();
        find('#product').replaceChildren();
        find('#ecocrop').replaceChildren();
        find('#mode').textContent = isNew ? 'NEW PLANT' : 'EDIT PLANT';
        find('#message').textContent = '';
        renderPanels('#profile', profilePanels, selected.json);
        renderPanels('#care', carePanels, selected.json.plant_care);
        renderPanels('#product', productPanels, selected.json.product_system);
        renderPanels('#ecocrop', ecocropPanels, selected.ecocrop);
        find('#submit').hidden = !signedIn;
        find('#authNotice').hidden = signedIn;
        document.querySelectorAll('#editor input, #editor textarea, #editor select').forEach(input => { input.disabled = !signedIn; });
        // find('#profile')
        find('#title').textContent = selected.json.nama_ilmiah || 'Untitled plant';
    }

    function values(container) {
        const out = {};
        document.querySelectorAll(container + ' [name]').forEach(i => {
            const key = i.name.split(':')[1];
            if (i.tagName === 'SELECT' && i.multiple) {
                out[key] = Array.from(i.selectedOptions).map(option => option.value).filter(value => value !== '').join(',') || null;
                return;
            }
            out[key] = i.value || null;
        });
        return out;
    }

    find('#editor').onsubmit = async e => {
        e.preventDefault();
        if (!signedIn) return;
        const json = {
            ...selected.json, ...values('#profile'),
            plant_care: values('#care'),
            product_system: values('#product')
        };
        const ecocrop = {...selected.ecocrop, ...values('#ecocrop')};
        find('#message').textContent = 'Sending for review…';
        find('#submit').disabled = true;
        try {
            const contribution = await request('/api/contributions', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({json, ecocrop})
            });
            find('#message').textContent = `Sent to the administrator for review. Reference: ${contribution.id}`;
        } catch (err) {
            find('#message').textContent = 'Could not submit: ' + err.message;
        } finally {
            find('#submit').disabled = false;
        }
    };
    find('#newPlant').onclick = async () => {
        selected = await request('/api/plants/template');
        render(true);
    };
    let timer;
    find('#search').oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(loadList, 180)
    };
    loadSession().catch(() => { signedIn = false; }).finally(() => {
        loadList().catch(err => find('#plantList').textContent = err.message);
    });
}

init()
