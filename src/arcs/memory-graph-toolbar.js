/**
 * @module memory-graph-toolbar
 * @description Wires the Memory Graph toolbar (templates/partials/arcs/memory-graph.html):
 * node-type filters, Fit, Explode, Physics on/off and the find-node search box.
 *
 * Listeners are attached to the graph root, so they disappear with it on destroy.
 * Button states are plain classes — nothing is persisted (UI state is ephemeral).
 */

const ON = 'se-mg-on';

/**
 * @param {Element} root - The `.se-mg-root` element.
 * @param {{
 *   getFilters: () => Object<string, boolean>,
 *   setFilter: (kind: string, on: boolean) => void,
 *   fit: () => void,
 *   explode: () => void,
 *   setPhysics: (on: boolean) => void,
 *   focusSearch: (query: string) => boolean,
 * }} api
 */
export function bindMemoryGraphToolbar(root, api) {
    const physicsBtn = root.querySelector('[data-mg-action="physics"]');
    const filters = api.getFilters();
    for (const btn of root.querySelectorAll('[data-mg-filter]')) {
        btn.classList.toggle(ON, !!filters[btn.dataset.mgFilter]);
    }

    const actions = {
        fit:     () => api.fit(),
        explode: () => { physicsBtn.classList.add(ON); api.explode(); },
        physics: () => api.setPhysics(physicsBtn.classList.toggle(ON)),
    };

    root.querySelector('.se-mg-toolbar').addEventListener('click', (e) => {
        const filterBtn = e.target.closest('[data-mg-filter]');
        if (filterBtn) {
            api.setFilter(filterBtn.dataset.mgFilter, filterBtn.classList.toggle(ON));
            return;
        }
        const actionBtn = e.target.closest('[data-mg-action]');
        if (actionBtn) actions[actionBtn.dataset.mgAction]?.();
    });

    _bindSearch(root.querySelector('#se-mg-search'), api.focusSearch);
}

/** Enter focuses the best match; a miss flashes the box red until the next keystroke. */
function _bindSearch(input, focusSearch) {
    if (!input) return;
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.stopPropagation(); // the document-level Escape handler would close the whole editor modal
            input.value = '';
            input.classList.remove('se-mg-miss');
            return;
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        input.classList.toggle('se-mg-miss', !focusSearch(input.value));
    });
    input.addEventListener('input', () => input.classList.remove('se-mg-miss'));
}
