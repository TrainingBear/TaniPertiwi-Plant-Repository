async function initAdminReview() {
    const status = document.querySelector('#status');
    const queue = document.querySelector('#queue');
    let csrfToken = '';

    async function request(url, options = {}) {
        const headers = new Headers(options.headers || {});
        const method = (options.method || 'GET').toUpperCase();
        if (method !== 'GET' && csrfToken) headers.set('X-XSRF-TOKEN', csrfToken);
        const response = await fetch(url, {...options, headers});
        const body = response.status === 204 ? null : await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.message || body?.error || response.statusText);
        return body;
    }

    function node(tag, text, className) {
        const result = document.createElement(tag);
        if (text !== undefined && text !== null) result.textContent = text;
        if (className) result.className = className;
        return result;
    }

    function renderItem(item) {
        const card = node('article', null, 'contribution');
        const proposed = item.proposedRecord?.json || {};
        const current = item.currentRecord;
        const title = proposed.nama_ilmiah || proposed.common_name || 'New plant contribution';
        const top = node('div', null, 'contribution-top');
        const details = document.createElement('div');
        details.append(node('h2', title));
        details.append(node('div', `From ${item.contributorEmail || item.contributor} · Submitted ${item.submittedAt} · Base version ${item.baseVersion ?? 'new record'}`, 'metadata'));
        const state = node('span', item.status, `state ${item.status === 'STALE' ? 'stale' : ''}`);
        top.append(details, state);
        card.append(top);

        const comparison = node('div', null, 'record-comparison');
        const currentSection = document.createElement('section');
        currentSection.append(node('h3', current ? 'Published record' : 'No published record yet'));
        currentSection.append(node('pre', JSON.stringify(current ? {json: current, ecocrop: item.currentEcoCrop || null} : null, null, 2)));
        const proposedSection = document.createElement('section');
        proposedSection.append(node('h3', 'Proposed record'));
        proposedSection.append(node('pre', JSON.stringify(item.proposedRecord, null, 2)));
        comparison.append(currentSection, proposedSection);
        card.append(comparison);

        const form = node('div', null, 'review-form');
        const label = node('label', null, 'review-note');
        label.append(node('span', 'Review note'));
        const note = document.createElement('textarea');
        note.placeholder = 'Optional note for the contribution history';
        label.append(note);
        const reject = node('button', 'Reject', 'reject');
        reject.type = 'button';
        reject.onclick = () => review(item, 'reject', false, note.value, reject, approve);
        const approve = node('button', item.status === 'STALE' ? 'Approve against current record' : 'Approve', 'approve');
        approve.type = 'button';
        approve.onclick = () => {
            if (item.status === 'STALE' && !confirm('This proposal was made against an older version. Apply the full proposed record over the currently published version?')) return;
            review(item, 'approve', item.status === 'STALE', note.value, approve, reject);
        };
        form.append(label, reject, approve);
        card.append(form);
        return card;
    }

    async function review(item, decision, approveStale, note, primary, secondary) {
        primary.disabled = secondary.disabled = true;
        try {
            const query = approveStale ? '?approveStale=true' : '';
            const result = await request(`/api/admin/contributions/${encodeURIComponent(item.id)}/${decision}${query}`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({note})
            });
            status.textContent = result.status === 'STALE' ? 'This contribution became stale. Review the updated record before deciding.' : `Contribution ${result.status.toLowerCase()}.`;
            await loadQueue();
        } catch (error) {
            status.textContent = `Could not review contribution: ${error.message}`;
            status.className = 'error';
            primary.disabled = secondary.disabled = false;
        }
    }

    async function loadQueue() {
        status.className = '';
        status.textContent = 'Loading contributions…';
        queue.replaceChildren();
        try {
            const items = await request('/api/admin/contributions');
            if (!items.length) {
                status.textContent = '';
                queue.append(node('p', 'The review queue is clear.', 'empty'));
                return;
            }
            status.textContent = `${items.length} contribution${items.length === 1 ? '' : 's'} need review.`;
            items.forEach(item => queue.append(renderItem(item)));
        } catch (error) {
            status.textContent = `Could not load the review queue: ${error.message}`;
            status.className = 'error';
        }
    }

    try {
        const session = await request('/api/session');
        csrfToken = session.csrfToken || '';
        if (!session.admin) {
            status.textContent = 'This page is available to administrators only.';
            status.className = 'error';
            return;
        }
        await loadQueue();
    } catch (error) {
        status.textContent = `Could not initialize review queue: ${error.message}`;
        status.className = 'error';
    }
    document.querySelector('#refresh').addEventListener('click', loadQueue);
}

initAdminReview();
