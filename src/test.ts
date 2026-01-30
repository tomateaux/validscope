import { valid } from './main.ts';

const entryValid = {
  data: { content: 'hello' },
  policy: { kind: 'time', label: 'valid', from: 10, to: 20 },
} as const;

const entryInvalid = {
  data: { content: 'bye' },
  policy: { kind: 'time', label: 'invalid', from: 10, to: 20 },
} as const;

const entryNoPolicy = {
  data: { content: 'no-policy' },
} as const;

const entryZoneValid = {
  data: { content: 'zone-hello' },
  policy: { kind: 'zone', label: 'valid', zone: 'shop' },
} as const;

const entryZoneInvalid = {
  data: { content: 'zone-bye' },
  policy: { kind: 'zone', label: 'invalid', zone: 'shop' },
} as const;

function expectEqual(name: string, actual: unknown, expected: unknown) {
  if (actual !== expected) {
    throw new Error(`${name}: expected ${String(expected)}, got ${String(actual)}`);
  }
  console.log(`✅ ${name}: ${String(actual)}`);
}

function expectThrows(name: string, fn: () => unknown, message?: string) {
  try {
    fn();
    throw new Error(`${name}: expected to throw, but did not`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (message != null && msg !== message) {
      throw new Error(`${name}: expected error "${message}", got "${msg}"`);
    }
    console.log(`✅ ${name}: threw "${msg}"`);
  }
}

function run() {
  // within range
  expectEqual('T1 valid within range', valid(entryValid, { timestamp: 15 }), 'valid');
  expectEqual('T2 invalid within range', valid(entryInvalid, { timestamp: 15 }), 'invalid');

  // out of range => unknown
  expectEqual('T3 out of range => unknown', valid(entryValid, { timestamp: 30 }), 'unknown');

  // missing timestamp => error
  expectThrows(
    'T4 missing timestamp',
    () => valid(entryValid, {}),
    'timestamp is required'
  );

  // missing policy => error
  expectThrows(
    'T5 missing policy',
    () => valid(entryNoPolicy as any, { timestamp: 15 }),
    'policy is required'
  );

  expectEqual(
    'Z1 valid within zone',
    valid(entryZoneValid, { location: 'shop' }),
    'valid'
  );

  expectEqual(
    'Z2 invalid within zone',
    valid(entryZoneInvalid, { location: 'shop' }),
    'invalid'
  );
  
  expectEqual(
    'Z3 out of zone => unknown',
    valid(entryZoneValid, { location: 'lobby' }),
    'unknown'
  );

  expectThrows(
    'Z4 missing location',
    () => valid(entryZoneValid, {}),
    'location is required'
  );

  console.log('🎉 All tests passed');
}

run();
