/**
 * @module memory-card-databank
 * @description "Replace in Databank" for the Memory Card export.
 *
 * ## Flow (safe order)
 * 1. Require a selected character (group chats / no chat → clear message).
 * 2. Find this card's previous attachments for the character — only names that
 *    match the strict `<card>__<folder>__<file>.txt` / `<card>__README.txt`
 *    pattern (see isCardAttachmentName). Nothing else is ever touched.
 * 3. Confirm, listing every attachment that will be removed and added.
 * 4. Upload all new files first. If any upload fails, the new uploads are rolled
 *    back and the old card is left exactly as it was.
 * 5. Only then unregister the old attachments (by URL) and delete their files via
 *    ST's `POST /api/files/delete` — the same call ST's own Data Bank uses — and
 *    emit FILE_ATTACHMENT_DELETED so Vector Storage purges their stale vectors.
 */

import { seAlert, seConfirm } from '../core/dialogs.js';
import { uploadToDatabank } from './databank.js';
import { databankNameFor, isCardAttachmentName, estimateTokens } from './memory-card-utils.js';

/** Server file URLs that ST's delete endpoint accepts (user files folder only). */
const USER_FILES_URL = /^\/?user\/files\//;

/** The selected character and its attachment key, or null when none is selected. */
function getTargetCharacter() {
    const context = SillyTavern.getContext();
    const id = context.characterId;
    const char = (id === undefined || id === null) ? null : context.characters?.[id];
    if (!char?.avatar) return null;
    return { context, avatar: char.avatar, charName: char.name || char.avatar };
}

/** Previous attachments of this exact card for the character. */
function findPreviousCard(context, avatar, cardName) {
    const list = context.extensionSettings?.character_attachments?.[avatar];
    return Array.isArray(list) ? list.filter(a => isCardAttachmentName(a?.name, cardName)) : [];
}

function buildConfirmMessage(charName, cardName, toRemove, toAdd) {
    const tokens = toAdd.reduce((sum, f) => sum + estimateTokens(f.content), 0);
    const removeLines = toRemove.length
        ? toRemove.map(a => `  − ${a.name}`)
        : ['  (none — this card has not been injected for this character yet)'];
    return [
        `Replace Memory Card "${cardName}" in ${charName}'s Databank?`,
        '',
        `REMOVE ${toRemove.length} previous file(s) — unregistered and deleted from the server:`,
        ...removeLines,
        '',
        `ADD ${toAdd.length} file(s), ~${tokens.toLocaleString()} tokens:`,
        ...toAdd.map(f => `  + ${f.name}`),
        '',
        `Only attachments named "${cardName}__…" are touched. Every other Databank file is left alone.`,
        'New files are uploaded first; the old ones are removed only if every upload succeeds.',
    ].join('\n');
}

/** Remove attachments from the character's list (matched by URL) and from disabled_attachments. */
function unregister(context, avatar, attachments) {
    const urls = new Set(attachments.map(a => a.url));
    const list = context.extensionSettings?.character_attachments?.[avatar];
    if (Array.isArray(list)) {
        for (let i = list.length - 1; i >= 0; i--) if (urls.has(list[i]?.url)) list.splice(i, 1);
    }
    const disabled = context.extensionSettings?.disabled_attachments;
    if (Array.isArray(disabled)) context.extensionSettings.disabled_attachments = disabled.filter(u => !urls.has(u));
    context.saveSettingsDebounced();
}

/** Delete one uploaded file from ST's user files folder. Resolves true on success. */
async function deleteServerFile(context, url) {
    if (typeof url !== 'string' || !USER_FILES_URL.test(url)) return false;
    try {
        const response = await fetch('/api/files/delete', {
            method: 'POST',
            headers: { ...context.getRequestHeaders?.(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: url }),
        });
        if (!response.ok) return false;
        const evt = context.event_types?.FILE_ATTACHMENT_DELETED;
        if (evt) await context.eventSource?.emit(evt, url);
        return true;
    } catch (err) {
        console.warn('[Summary Editor] Memory Card: could not delete', url, err);
        return false;
    }
}

/** Unregister attachments, then delete their files. Resolves with the number of failed deletes. */
async function removeAttachments(context, avatar, attachments) {
    if (attachments.length === 0) return 0;
    unregister(context, avatar, attachments);
    let failed = 0;
    for (const att of attachments) if (!await deleteServerFile(context, att.url)) failed++;
    return failed;
}

/** Upload every file; on any failure roll back what was uploaded and rethrow. */
async function uploadAll(target, toAdd, onProgress) {
    const added = [];
    try {
        for (const file of toAdd) {
            added.push(await uploadToDatabank(target.context, file.name, file.content));
            onProgress?.(added.length, toAdd.length);
        }
    } catch (err) {
        await removeAttachments(target.context, target.avatar, added);
        throw err;
    }
    return added;
}

/**
 * Replace this card's files in the selected character's Databank.
 * @param {string} cardName - Sanitised card name.
 * @param {Array<{path: string, content: string}>} files - Output of buildMemoryCard.
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<boolean>} True when the card was replaced.
 */
export async function replaceCardInDatabank(cardName, files, onProgress) {
    const target = getTargetCharacter();
    if (!target) {
        await seAlert('Select a single character in SillyTavern first (open their chat).\n\nMemory Cards are stored as character Databank attachments, so group chats and the welcome screen can\'t be used.', 'Memory Card');
        return false;
    }
    const toRemove = findPreviousCard(target.context, target.avatar, cardName);
    const toAdd = files.map(f => ({ name: databankNameFor(cardName, f.path), content: f.content }));
    const ok = await seConfirm(buildConfirmMessage(target.charName, cardName, toRemove, toAdd),
        { title: 'Replace in Databank', danger: toRemove.length > 0 });
    if (!ok) return false;

    try {
        await uploadAll(target, toAdd, onProgress);
    } catch (err) {
        console.error('[Summary Editor] Memory Card upload failed:', err);
        await seAlert(`Upload failed: ${err.message}\n\nNothing was removed — the previous card (if any) is unchanged, and partial uploads were rolled back.`, 'Memory Card');
        return false;
    }
    const failed = await removeAttachments(target.context, target.avatar, toRemove);
    const failNote = failed
        ? `\n\n${failed} old file(s) were unregistered but could not be deleted from the server (they remain in user/files).`
        : '';
    await seAlert(`Memory Card "${cardName}" is now in ${target.charName}'s Databank.\nAdded ${toAdd.length} file(s), removed ${toRemove.length} old one(s).${failNote}`, 'Memory Card');
    return true;
}
