import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

function createHarness() {
  const values = new Map();
  const localStorage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(String(key), String(value)),
    removeItem: key => values.delete(String(key))
  };
  const sandbox = {
    crypto: webcrypto, TextEncoder, TextDecoder, structuredClone, localStorage,
    btoa: value => Buffer.from(value, 'binary').toString('base64'),
    atob: value => Buffer.from(value, 'base64').toString('binary')
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  const source = readFileSync(new URL('../account-crypto.js', import.meta.url), 'utf8');
  vm.runInContext(source, sandbox, { filename: 'account-crypto.js' });
  return { api: sandbox.LPAccountCrypto, localStorage };
}

test('client account crypto setup, UID binding, recovery, rotation and local envelope', async () => {
  const { api, localStorage } = createHarness();
  const uid = 'test-user-uid-001';
  const passphrase = 'Frase longa e exclusiva de teste 2026';
  const nextPassphrase = 'Outra frase de teste longa e exclusiva 2026';
  const created = await api.create(passphrase, uid);

  assert.equal(created.profile.format, 'lifepacs-account-e2ee-v1');
  assert.equal(created.profile.iterations, 600000);
  assert.equal(created.profile.cipher, 'AES-256-GCM');
  assert.equal(created.recoveryKey.length, 43);
  await assert.rejects(api.changePassphrase(nextPassphrase), 'normal create() must not retain raw DEK bytes in RAM');

  const payload = { amount: 12345, note: 'PRIVATE_TEST_VALUE' };
  const envelope = await api.encryptObject(payload, uid, 'cloud-payload');
  assert.equal(JSON.stringify(envelope).includes('PRIVATE_TEST_VALUE'), false);
  assert.deepEqual(JSON.parse(JSON.stringify(await api.decryptObject(envelope, uid, 'cloud-payload'))), payload);
  await assert.rejects(api.decryptObject(envelope, 'other-user', 'cloud-payload'));
  await assert.rejects(api.decryptObject(envelope, uid, 'different-purpose'));

  const binary = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
  const binaryEnvelope = await api.encryptBytes(binary, uid, 'vault-file:doc-1');
  const binaryClear = await api.decryptBytes(binaryEnvelope, uid, 'vault-file:doc-1');
  assert.deepEqual(Array.from(binaryClear), Array.from(binary));
  await assert.rejects(api.decryptBytes(binaryEnvelope, uid, 'vault-file:doc-2'));

  const tampered = { ...envelope };
  const changedCiphertext = Buffer.from(tampered.ciphertext, 'base64');
  changedCiphertext[0] ^= 0x01;
  tampered.ciphertext = changedCiphertext.toString('base64');
  await assert.rejects(api.decryptObject(tampered, uid, 'cloud-payload'));

  const legacyKey = 'lifepacs_local_state_v1';
  localStorage.setItem(legacyKey, JSON.stringify(payload));
  api.lock();
  await assert.rejects(api.persistLocal(payload, uid, true));
  assert.equal(localStorage.getItem(legacyKey), JSON.stringify(payload));
  await assert.rejects(api.unlock('incorrect passphrase', created.profile, uid));
  await api.unlock(passphrase, created.profile, uid);
  await assert.rejects(api.changePassphrase(nextPassphrase), 'normal unlock() must not retain raw DEK bytes in RAM');

  await api.persistLocal(payload, uid);
  assert.equal(localStorage.getItem(legacyKey), JSON.stringify(payload), 'default persistence must not discard an unclassified legacy snapshot');
  await api.persistLocal(payload, uid, true);
  assert.equal(localStorage.getItem(legacyKey), null, 'an imported guest snapshot is removed after encrypted local persistence');

  localStorage.setItem(legacyKey, JSON.stringify({ ...payload, _ownerUid: 'different-user' }));
  await api.persistLocal(payload, uid, true);
  assert.notEqual(localStorage.getItem(legacyKey), null, 'a legacy snapshot owned by another UID must be preserved');

  const stored = localStorage.getItem('lifepacs_local_state_v1:' + encodeURIComponent(uid));
  assert.ok(stored);
  assert.equal(stored.includes('PRIVATE_TEST_VALUE'), false);
  const record = api.readLocalEnvelope(uid);
  assert.deepEqual(JSON.parse(JSON.stringify(await api.decryptLocalEnvelope(record, uid))), payload);
  assert.equal(api.readLocalEnvelope('different-user'), null);

  api.lock();
  await api.unlockWithRecovery(created.recoveryKey, created.profile, uid, false);
  await assert.rejects(api.changePassphrase(nextPassphrase), 'offline recovery must not retain raw DEK bytes in RAM');
  api.lock();
  await api.unlockWithRecovery(created.recoveryKey, created.profile, uid);
  const rotated = await api.changePassphrase(nextPassphrase);
  await assert.rejects(api.changePassphrase(nextPassphrase + '!'), 'raw DEK bytes must be zeroed immediately after changePassphrase()');
  api.lock();
  await assert.rejects(api.unlock(passphrase, rotated, uid));
  await api.unlock(nextPassphrase, rotated, uid);
  assert.equal(api.isUnlockedFor(uid), true);
  api.lock();
  assert.equal(api.isUnlockedFor(uid), false);
});
