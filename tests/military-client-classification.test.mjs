import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// The browser's copy of the military classifier (src/config/military.ts). The
// seeder's copy is covered by tests/military-flight-classification.test.mjs;
// both must agree, or the map relabels what the seeder published.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('client military classifier (2026-11-19 production audit)', () => {
  let client;
  before(async () => {
    // src/config/military.ts reads import.meta.env at load, so bundle it as the app does.
    const result = await build({
      entryPoints: [join(root, 'src/config/military.ts')],
      bundle: true,
      define: { 'import.meta.env': '{"DEV":false}' },
      format: 'esm',
      logLevel: 'silent',
      platform: 'node',
      write: false,
    });
    client = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
  });

  it('keeps Luxembourg civil hexes out of the NATO block', () => {
    // Luxair LX-LGS, Luxair LX-LQJ, the start of the Luxembourg allocation, and
    // the hexes on either side of the NATO E-3A block.
    for (const hex of ['4D00C3', '4D00DA', '4D0000', '4D03BF', '4D03D1']) {
      assert.equal(client.isKnownMilitaryHex(hex), undefined, `${hex} should be civilian`);
    }
  });

  it('classifies only the E-3A block 4D03C0-4D03D0 as NATO', () => {
    for (const hex of ['4D03C0', '4D03C8', '4D03D0']) {
      assert.equal(client.isKnownMilitaryHex(hex)?.operator, 'nato', `${hex} should be NATO`);
    }
  });

  it('reads AF1/AF2 as Air Force One/Two only on a US DoD hex', () => {
    assert.equal(client.identifyByCallsign('AF23M', 'France', '394A0A'), undefined, 'Air France AF23M');
    assert.equal(client.identifyByCallsign('AF1', 'France', '394A0A'), undefined, 'AF1 on a French hex');
    assert.equal(client.identifyByCallsign('AF1234', 'United States', 'ADFDF8'), undefined, 'AF plus a flight number');
    const airForceOne = client.identifyByCallsign('AF1', 'United States', 'ADFDF8');
    assert.equal(airForceOne?.operator, 'usaf');
    assert.equal(airForceOne?.aircraftType, 'vip');
  });
});
