// Loads the real src/net.ts with PeerJS and MQTT swapped for in-memory fakes.
import { build } from 'rolldown';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

class MemStorage {
  m = new Map();
  get length() {
    return this.m.size;
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k) {
    return this.m.get(k) ?? null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}

Object.assign(globalThis, {
  location: { search: '?lang=en', href: 'http://test/', origin: 'http://test', pathname: '/' },
  localStorage: new MemStorage(),
  sessionStorage: new MemStorage(),
  document: { documentElement: {}, querySelector: () => null },
  addEventListener() {},
  removeEventListener() {},
});
// NET_LOG=1 prints the session logs.
const print = (line) => process.env.NET_LOG && process.stderr.write(line + '\n');
console.info = print;
console.warn = print;

const file = join(mkdtempSync(join(tmpdir(), 'retro-net-')), 'net.mjs');
await build({
  input: here('../../src/net.ts'),
  platform: 'node',
  resolve: { alias: { peerjs: here('./peerjs-fake.mjs'), mqtt: here('./mqtt-fake.mjs') } },
  output: { file, format: 'esm', codeSplitting: false },
  logLevel: 'silent',
});

export const net = await import(pathToFileURL(file).href);
export const fakePeers = globalThis.__fakePeerNet;
