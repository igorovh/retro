import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { net, fakePeers } from './support/net.mjs';
import { JSON_LIMIT } from './support/peerjs-fake.mjs';
import { viewFor } from '../src/view.ts';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bytes = (m) => new TextEncoder().encode(JSON.stringify(m)).byteLength;
const sessions = [];
after(() => sessions.forEach((s) => s.destroy()));

async function until(ok, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (ok()) return true;
    await sleep(50);
  }
  return ok();
}

/** A host save in the voting phase with `cards` notes by `people` guests, each of whom used all their votes. */
function seedVoting(code, people, cards) {
  const hostId = 'host-' + code;
  net.initHost(code, hostId, 'Host');
  const s = net.hostSave(code);
  const col = s.columns[0].id;
  const ids = Array.from({ length: people }, (_, i) => `guest-${code}-${String(i).padStart(2, '0')}`);
  for (const id of ids) s.members[id] = { id, name: `Osoba ${id.slice(-2)}`, online: false, joinedAt: 1 };
  s.cards = Array.from({ length: cards }, (_, i) => ({
    id: `card${String(i).padStart(6, '0')}`,
    columnId: col,
    authorId: ids[i % people],
    text: `Notatka ${i}: zażółć gęślą jaźń, deploy w piątek znowu się wysypał i nikt nie wiedział czemu`,
    hidden: false,
    createdAt: 1,
  }));
  s.groups = s.cards.map((c) => ({ id: 'g' + c.id, title: '', columnId: col, cardIds: [c.id] }));
  s.votes = Object.fromEntries(ids.map((id, i) => [id, [0, 1, 2].map((k) => s.groups[(i * 3 + k) % cards].id)]));
  s.phase = 'voting';
  localStorage.setItem('sketchretro:host:' + code, JSON.stringify(s));
  return { hostId, guestIds: ids };
}

function join(code, hostId, guestId) {
  const host = new net.HostSession(code, hostId, 'Host');
  const guest = new net.ClientSession(code, guestId, 'Guest');
  sessions.push(host, guest);
  return { host, guest, phase: () => guest.getSnapshot().state?.phase };
}

test('the summary reaches a P2P guest when it outgrows the 16 kB PeerJS JSON message', async () => {
  // Showing the results adds everyone's votes, so a room that fit during voting can stop fitting.
  const { hostId, guestIds } = seedVoting('BIGSUM', 15, 46);
  const { host, guest, phase } = join('BIGSUM', hostId, guestIds[0]);
  assert.ok(await until(() => phase() === 'voting', 3000), 'the guest got the voting view');

  host.send({ type: 'goPhase', phase: 'summary' });
  const summary = { t: 'state', s: viewFor(host.exportCopy(), guestIds[0]) };
  const voting = { t: 'state', s: viewFor({ ...host.exportCopy(), phase: 'voting' }, guestIds[0]) };
  assert.ok(bytes(voting) < JSON_LIMIT && bytes(summary) >= JSON_LIMIT, `voting ${bytes(voting)} B fits, summary ${bytes(summary)} B does not`);

  assert.ok(await until(() => phase() === 'summary', 3000), `guest stayed in ${phase()}`);
  assert.deepEqual(guest.getSnapshot().state.votes, host.exportCopy().votes);
});

test('a P2P guest catches up within seconds after the phase change is lost', async () => {
  const { hostId, guestIds } = seedVoting('LOSTPH', 3, 6);
  const { host, phase } = join('LOSTPH', hostId, guestIds[0]);
  assert.ok(await until(() => phase() === 'voting', 3000), 'the guest got the voting view');

  let lost = false;
  fakePeers.drop = (m) => m.t === 'state' && m.s.phase === 'summary' && !lost && (lost = true);
  host.send({ type: 'goPhase', phase: 'summary' });
  try {
    assert.ok(await until(() => phase() === 'summary', 12_000), `guest stayed in ${phase()}`);
    assert.ok(lost);
  } finally {
    fakePeers.drop = () => false;
  }
});
