/**
 * @module vis-loader
 * @description Lazy loader for vis-network (standalone UMD build, exposes global `vis`).
 *
 * Same pattern as three.js in codex-voxel.js: try the vendored copy in `lib/` first
 * (gitignored, present locally via deploy), then fall back to the pinned CDN build
 * for fresh git installs. Loaded only the first time the Memory Graph opens.
 */

import { EXT_PATH } from '../core/constants.js';

const VIS_VERSION = '10.1.7';
const LOCAL_SRC   = `${EXT_PATH}/lib/vis-network.min.js`;
const CDN_SRC     = `https://cdn.jsdelivr.net/npm/vis-network@${VIS_VERSION}/standalone/umd/vis-network.min.js`;

/** @type {Promise<any>|null} Shared in-flight load so concurrent callers wait on one request. */
let _loading = null;

/** @returns {any} The vis global when it has a Network constructor, else null. */
function visGlobal() {
    return typeof vis !== 'undefined' && vis?.Network ? vis : null;
}

/**
 * Append a classic <script> tag and resolve once it has run.
 * @param {string} src
 * @returns {Promise<void>}
 */
function injectScript(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src     = src;
        s.async   = true;
        s.onload  = () => resolve();
        s.onerror = () => { s.remove(); reject(new Error(`Failed to load ${src}`)); };
        document.head.appendChild(s);
    });
}

/**
 * Load vis-network once. Resolves to the `vis` namespace, or null when both the
 * local copy and the CDN fail (a later call retries).
 * @returns {Promise<any>}
 */
export function loadVisNetwork() {
    if (visGlobal()) return Promise.resolve(visGlobal());
    if (_loading) return _loading;
    _loading = (async () => {
        for (const src of [LOCAL_SRC, CDN_SRC]) {
            try {
                await injectScript(src);
                if (visGlobal()) return visGlobal();
            } catch { /* try the next source */ }
        }
        console.warn('[Summary Editor] vis-network failed to load from lib/ and CDN');
        return null;
    })();
    const pending = _loading;
    pending.then(v => { if (!v) _loading = null; });
    return pending;
}
