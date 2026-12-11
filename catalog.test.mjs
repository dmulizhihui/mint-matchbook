import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const data = JSON.parse(await readFile(new URL('./catalogue.json', import.meta.url), 'utf8'));
const normalProgram = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const extendedProgram = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const base58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function byteLength(key) {
  let number = 0n;
  for (const digit of key) {
    const index = base58.indexOf(digit);
    assert.notEqual(index, -1, 'invalid base58 character');
    number = number * 58n + BigInt(index);
  }
  return (key.match(/^1*/)[0].length) + (number ? Math.ceil(number.toString(16).length / 2) : 0);
}

function observed(timestamp) {
  assert.match(timestamp, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.ok(Date.parse(timestamp) <= Date.parse(data.asOf));
}

test('the full fixture is on one named mainnet and distinct by both CG ID and mint', () => {
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.network, 'solana-mainnet-beta');
  assert.equal(data.genesisHash, '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d');
  assert.equal(data.coingeckoEndpoint, 'https://api.coingecko.com/api/v3/coins/list?include_platform=true');
  assert.equal(data.rpcEndpoint, 'https://api.mainnet-beta.solana.com');
  observed(data.asOf);
  assert.ok(data.tokens.length >= 4 && data.tokens.length <= 6);
  assert.equal(new Set(data.tokens.map(t => t.mint)).size, data.tokens.length);
  assert.equal(new Set(data.tokens.map(t => t.coinId)).size, data.tokens.length);
});

test('every claimed mint has a CoinGecko entry, independent provenance and finalized RPC receipt', () => {
  for (const t of data.tokens) {
    assert.ok(t.name && t.symbol && t.issuerName && t.description);
    assert.equal(byteLength(t.mint), 32);
    assert.equal(t.coingeckoUrl, 'https://www.coingecko.com/en/coins/' + t.coinId);
    assert.equal(t.issuerMint, t.mint);
    assert.ok(['issuer', 'bridge-registry'].includes(t.sourceRole));
    assert.ok(['native', 'bridged'].includes(t.representation));
    assert.ok(t.aliases.length);
    for (const url of [t.issuerUrl, t.issuerEvidenceUrl]) {
      const origin = new URL(url);
      assert.equal(origin.protocol, 'https:');
      assert.ok(['developers.circle.com','docs.paxos.com','tether.to','raw.githubusercontent.com','github.com'].includes(origin.hostname));
    }
    for (const timestamp of [t.coingeckoCheckedAt, t.issuerCheckedAt, t.rpc.checkedAt]) observed(timestamp);
    assert.ok(Number.isSafeInteger(t.rpc.slot) && t.rpc.slot > 0);
    assert.equal(t.rpc.commitment, 'finalized');
    assert.equal(t.rpc.type, 'mint');
    assert.equal(t.rpc.initialized, true);
    assert.equal(t.rpc.executable, false);
    assert.equal(t.rpc.decimals, 6);
    assert.ok([normalProgram, extendedProgram].includes(t.rpc.programId));
  }
});

test('the two USDC search hits retain separate case-sensitive identities and histories', () => {
  const native = data.tokens.find(t => t.coinId === 'usd-coin');
  const bridged = data.tokens.find(t => t.coinId === 'usd-coin-wormhole-from-ethereum');
  assert.equal(native.symbol, 'USDC');
  assert.equal(bridged.symbol, 'USDCET');
  assert.equal(native.mint, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
  assert.equal(bridged.mint, 'A9mUU4qviSctJVPJdBJWkb28deg915LYJKrzQ19ji3FM');
  assert.ok(bridged.aliases.includes('USDC'));
  assert.equal(native.sourceRole, 'issuer');
  assert.equal(bridged.sourceRole, 'bridge-registry');
  assert.match(bridged.issuerUrl, /\/blob\/[a-f0-9]{40}\//);
  assert.equal(native.rpc.programId, bridged.rpc.programId);
  assert.equal(native.rpc.decimals, bridged.rpc.decimals);
  assert.notEqual(native.mint, bridged.mint);
});

test('PYUSD demonstrates Token-2022 and the executable control is a real non-mint', () => {
  assert.equal(data.tokens.find(t => t.coinId === 'paypal-usd').rpc.programId, extendedProgram);
  const control = data.nonMintExample;
  assert.equal(control.address, '11111111111111111111111111111111');
  assert.equal(byteLength(control.address), 32);
  assert.equal(control.rpc.type, 'program');
  assert.equal(control.rpc.executable, true);
  assert.equal(control.rpc.programId, 'NativeLoader1111111111111111111111111111111');
  assert.equal(control.rpc.commitment, 'finalized');
  assert.ok(Number.isSafeInteger(control.rpc.slot) && control.rpc.slot > 0);
  assert.equal(control.rpc.decimals, undefined);
  observed(control.rpc.checkedAt);
  assert.ok(!data.tokens.some(t => t.mint === control.address));
});
