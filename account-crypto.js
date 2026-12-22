/* LIFEPACS account-level client-side encryption.
 * A random per-account DEK is wrapped by a user passphrase and a
 * high-entropy recovery code. The DEK is non-exportable in Web Crypto
 * after import; a short-lived byte copy is held ONLY during recovery
 * passphrase rotation and immediately zeroed once re-wrapped.
 */
(() => {
    'use strict';

    const ITERATIONS = 600000;
    const FORMAT = 'lifepacs-account-e2ee-v1';
    const LOCAL_FORMAT = 'lifepacs-local-encrypted-v1';
    const LOCAL_KEY = 'lifepacs_local_state_v1';
    const localKeyFor = uid => LOCAL_KEY + ':' + encodeURIComponent(String(uid));
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    let activeUid = '';
    let accountKey = null;
    let rawAccountKey = null;
    let accountProfile = null;
    let localWriteQueue = Promise.resolve();

    function assertCrypto() {
        if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
            throw new Error('Web Crypto indisponível. Abra o LIFEPACS por HTTPS em um navegador atualizado.');
        }
    }
    function randomBytes(size) { return crypto.getRandomValues(new Uint8Array(size)); }
    function toBase64(value) {
        const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(binary);
    }
    function fromBase64(value) {
        const binary = atob(String(value || ''));
        const result = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
        return result;
    }
    function toBase64Url(value) { return toBase64(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
    function fromBase64Url(value) {
        const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
        return fromBase64(normalized + '='.repeat((4 - normalized.length % 4) % 4));
    }
    function aad(uid, purpose) { return encoder.encode('LIFEPACS|ACCOUNT|V1|' + String(uid) + '|' + String(purpose)); }

    async function deriveWrappingKey(secret, salt, iterations) {
        assertCrypto();
        const material = await crypto.subtle.importKey('raw', encoder.encode(String(secret)), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey(
            { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
            material,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
    }

    async function wrapRawKey(rawKey, secret, uid, purpose) {
        const salt = randomBytes(16);
        const iv = randomBytes(12);
        const wrappingKey = await deriveWrappingKey(secret, salt, ITERATIONS);
        const ciphertext = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv, additionalData: aad(uid, 'key-wrap|' + purpose) },
            wrappingKey,
            rawKey
        );
        return { kdf: 'PBKDF2-SHA256', iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
    }

    async function unwrapRawKey(wrapped, secret, uid, purpose) {
        if (!wrapped || !wrapped.salt || !wrapped.iv || !wrapped.ciphertext) throw new Error('Envelope de chave inválido.');
        const iterations = Number(wrapped.iterations);
        if (!Number.isSafeInteger(iterations) || iterations < 100000 || iterations > 2000000) throw new Error('Parâmetros de derivação inválidos.');
        const salt = fromBase64(wrapped.salt);
        const iv = fromBase64(wrapped.iv);
        const ciphertext = fromBase64(wrapped.ciphertext);
        if (salt.length !== 16 || iv.length !== 12 || ciphertext.length !== 48) throw new Error('Envelope de chave corrompido.');
        const wrappingKey = await deriveWrappingKey(secret, salt, iterations);
        return new Uint8Array(await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv, additionalData: aad(uid, 'key-wrap|' + purpose) },
            wrappingKey,
            ciphertext
        ));
    }

    async function installRawKey(rawKey, uid, profile, retainRaw = false) {
        const keyCopy = retainRaw ? rawKey.slice() : null;
        const imported = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        lock();
        accountKey = imported;
        rawAccountKey = keyCopy;
        activeUid = String(uid);
        accountProfile = structuredClone(profile);
    }

    function requireUnlocked(uid) {
        if (!accountKey || !activeUid || activeUid !== String(uid)) throw new Error('A criptografia desta conta ainda não foi desbloqueada.');
    }

    async function create(passphrase, uid) {
        assertCrypto();
        if (!uid) throw new Error('UID da conta ausente.');
        if (typeof passphrase !== 'string' || passphrase.length < 14) throw new Error('Use uma frase-senha de pelo menos 14 caracteres.');
        const rawKey = randomBytes(32);
        const recoveryKey = toBase64Url(randomBytes(32));
        try {
            const profile = {
                format: FORMAT, version: 1, cipher: 'AES-256-GCM', kdf: 'PBKDF2-SHA256',
                iterations: ITERATIONS,
                passphraseWrap: await wrapRawKey(rawKey, passphrase, uid, 'passphrase'),
                recoveryWrap: await wrapRawKey(rawKey, recoveryKey, uid, 'recovery'),
                createdAt: new Date().toISOString()
            };
            await installRawKey(rawKey, uid, profile, false);
            return { profile: structuredClone(profile), recoveryKey };
        } finally { rawKey.fill(0); }
    }

    async function unlock(passphrase, profile, uid) {
        assertCrypto();
        if (!profile || profile.format !== FORMAT || Number(profile.version) !== 1) throw new Error('Formato de criptografia da conta não reconhecido.');
        lock();
        const rawKey = await unwrapRawKey(profile.passphraseWrap, passphrase, uid, 'passphrase');
        try { await installRawKey(rawKey, uid, profile, false); }
        finally { rawKey.fill(0); }
        return true;
    }

    async function unlockWithRecovery(recoveryKey, profile, uid, allowPassphraseRotation = true) {
        assertCrypto();
        if (!profile || profile.format !== FORMAT || Number(profile.version) !== 1) throw new Error('Formato de criptografia da conta não reconhecido.');
        lock();
        const rawKey = await unwrapRawKey(profile.recoveryWrap, recoveryKey, uid, 'recovery');
        try { await installRawKey(rawKey, uid, profile, Boolean(allowPassphraseRotation)); }
        finally { rawKey.fill(0); }
        return true;
    }

    function clearRawKey() {
        if (rawAccountKey) rawAccountKey.fill(0);
        rawAccountKey = null;
    }

    async function changePassphrase(passphrase) {
        if (!accountKey || !rawAccountKey || !activeUid || !accountProfile) throw new Error('Use o código de recuperação antes de trocar a frase-senha.');
        if (typeof passphrase !== 'string' || passphrase.length < 14) throw new Error('Use uma frase-senha de pelo menos 14 caracteres.');
        try {
            accountProfile.passphraseWrap = await wrapRawKey(rawAccountKey, passphrase, activeUid, 'passphrase');
            accountProfile.iterations = ITERATIONS;
            return getProfile();
        } finally {
            clearRawKey();
        }
    }

    async function encryptBytes(bytes, uid, purpose) {
        requireUnlocked(uid);
        const iv = randomBytes(12);
        const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        const encrypted = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv, additionalData: aad(uid, purpose) }, accountKey, input
        );
        return { version: 1, iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(encrypted)) };
    }

    async function decryptBytes(envelope, uid, purpose) {
        requireUnlocked(uid);
        if (!envelope || Number(envelope.version) !== 1 || !envelope.iv || !envelope.ciphertext) throw new Error('Dados criptografados inválidos.');
        const iv = fromBase64(envelope.iv);
        const ciphertext = fromBase64(envelope.ciphertext);
        if (iv.length !== 12 || ciphertext.length < 16) throw new Error('Dados criptografados corrompidos.');
        return new Uint8Array(await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv, additionalData: aad(uid, purpose) }, accountKey, ciphertext
        ));
    }

    async function encryptObject(value, uid, purpose = 'cloud-payload') {
        return encryptBytes(encoder.encode(JSON.stringify(value)), uid, purpose);
    }
    async function decryptObject(envelope, uid, purpose = 'cloud-payload') {
        return JSON.parse(decoder.decode(await decryptBytes(envelope, uid, purpose)));
    }

    async function persistLocal(state, uid, clearLegacyPlaintext = false) {
        requireUnlocked(uid);
        // Serialize local writes so a slower older encryption cannot overwrite a newer snapshot.
        const snapshot = structuredClone(state);
        const ownerUid = String(uid);
        localWriteQueue = localWriteQueue.catch(() => {}).then(async () => {
            requireUnlocked(ownerUid);
            const payload = await encryptObject(snapshot, ownerUid, 'local-state');
            const record = {
                format: LOCAL_FORMAT,
                ownerUid,
                crypto: getProfile(),
                payload,
                updatedAt: Date.now()
            };
            localStorage.setItem(localKeyFor(ownerUid), JSON.stringify(record));
            // The old shared snapshot may contain plaintext. Remove it only after the
            // encrypted, UID-scoped copy is written, and only when the caller has
            // established that this legacy snapshot belongs to this account.
            if (clearLegacyPlaintext) {
                try {
                    const legacy = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
                    if (legacy && (!legacy._ownerUid || legacy._ownerUid === ownerUid)) {
                        localStorage.removeItem(LOCAL_KEY);
                    }
                } catch {}
            }
        });
        await localWriteQueue;
        return true;
    }

    function readLocalEnvelope(uid) {
        try {
            const raw = localStorage.getItem(localKeyFor(uid));
            if (!raw) return null;
            const value = JSON.parse(raw);
            if (value?.format !== LOCAL_FORMAT || value.ownerUid !== String(uid) || !value.crypto || !value.payload) return null;
            return value;
        } catch { return null; }
    }
    async function decryptLocalEnvelope(record, uid) {
        if (!record || record.format !== LOCAL_FORMAT || record.ownerUid !== String(uid)) throw new Error('Backup local não pertence a esta conta.');
        return decryptObject(record.payload, uid, 'local-state');
    }
    function getProfile() { return accountProfile ? structuredClone(accountProfile) : null; }
    function isUnlockedFor(uid) { return Boolean(accountKey && activeUid === String(uid)); }
    function lock() {
        accountKey = null;
        if (rawAccountKey) rawAccountKey.fill(0);
        rawAccountKey = null;
        accountProfile = null;
        activeUid = '';
    }

    window.LPAccountCrypto = Object.freeze({
        format: FORMAT, localFormat: LOCAL_FORMAT, iterations: ITERATIONS,
        create, unlock, unlockWithRecovery, changePassphrase, clearRawKey,
        encryptObject, decryptObject, encryptBytes, decryptBytes,
        persistLocal, readLocalEnvelope, decryptLocalEnvelope,
        getProfile, isUnlockedFor, lock
    });
})();