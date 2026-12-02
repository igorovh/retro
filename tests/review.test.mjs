import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// src/ uses bundler-style imports without extensions, and i18n reads browser globals on import.
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (!spec.startsWith('.')) throw e;
      try {
        return next(`${spec}.ts`, ctx);
      } catch {
        return next(`${spec}/index.ts`, ctx);
      }
    }
  },
});
const memory = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
Object.assign(globalThis, {
  location: { search: '?lang=en', href: 'http://test/' },
  localStorage: memory(),
  document: { documentElement: {}, querySelector: () => null },
});
const { createRoom, reduce } = await import('../src/logic.ts');
const { migrateRoom, nextCard, prevCard } = await import('../src/review.ts');

const ready = () => {
  let s = createRoom('ABC', 'h', 'Host');
  s.members.g = { id: 'g', name: 'Guest', online: true, joinedAt: 1 };
  const col = s.columns[0].id;
  s = reduce(s, 'h', { type: 'goPhase', phase: 'writing' });
  for (const text of ['one', 'two', 'three']) s = reduce(s, 'g', { type: 'addCard', columnId: col, text });
  return reduce(s, 'h', { type: 'goPhase', phase: 'review' });
};

test('review starts with nothing revealed and the host can reveal any card first', () => {
  const s = ready();
  assert.deepEqual(s.revealed, []);
  assert.equal(s.reviewCurrent, '');
  const third = s.reviewOrder[2];
  const next = reduce(s, 'h', { type: 'reviewShow', id: third });
  assert.deepEqual(next.revealed, [third]);
  assert.equal(next.reviewCurrent, third);
});

test('only the host may reveal, only in review, and only existing cards', () => {
  const s = ready();
  const id = s.reviewOrder[0];
  assert.equal(reduce(s, 'g', { type: 'reviewShow', id }), s);
  assert.equal(reduce(s, 'stranger', { type: 'reviewShow', id }), s);
  assert.equal(reduce(s, 'h', { type: 'reviewShow', id: 'nope' }), s);
  assert.equal(reduce(s, 'h', { type: 'reviewShow', id: 42 }), s);
  const grouping = reduce(s, 'h', { type: 'goPhase', phase: 'grouping' });
  assert.equal(reduce(grouping, 'h', { type: 'reviewShow', id }), grouping);
});

test('showing a revealed card again only moves the spotlight', () => {
  let s = ready();
  const [a, b] = s.reviewOrder;
  s = reduce(s, 'h', { type: 'reviewShow', id: b });
  s = reduce(s, 'h', { type: 'reviewShow', id: a });
  const back = reduce(s, 'h', { type: 'reviewShow', id: b });
  assert.deepEqual(back.revealed, [b, a]);
  assert.equal(back.reviewCurrent, b);
  assert.equal(reduce(back, 'h', { type: 'reviewShow', id: b }), back);
});

test('"next" walks forward through what was shown, then reveals the next hidden card in order', () => {
  let s = ready();
  const [a, b, c] = s.reviewOrder;
  assert.equal(nextCard(s), a);
  s = reduce(s, 'h', { type: 'reviewShow', id: b });
  assert.equal(prevCard(s), undefined);
  assert.equal(nextCard(s), a);
  s = reduce(s, 'h', { type: 'reviewShow', id: a });
  assert.equal(prevCard(s), b);
  s = reduce(s, 'h', { type: 'reviewShow', id: prevCard(s) });
  assert.equal(nextCard(s), a);
  s = reduce(s, 'h', { type: 'reviewShow', id: nextCard(s) });
  assert.equal(nextCard(s), c);
  s = reduce(s, 'h', { type: 'reviewShow', id: c });
  assert.equal(nextCard(s), undefined);
});

test('a card added during review stays hidden until the host shows it', () => {
  let s = ready();
  s = reduce(s, 'h', { type: 'reviewShow', id: s.reviewOrder[0] });
  s = reduce(s, 'g', { type: 'addCard', columnId: s.columns[1].id, text: 'late' });
  const late = s.cards.at(-1).id;
  assert.equal(s.reviewOrder.at(-1), late);
  assert.ok(!s.revealed.includes(late));
  assert.equal(reduce(s, 'h', { type: 'reviewShow', id: late }).reviewCurrent, late);
});

test('leaving and re-entering review keeps what was revealed', () => {
  let s = ready();
  const [a, , c] = s.reviewOrder;
  s = reduce(s, 'h', { type: 'reviewShow', id: c });
  s = reduce(s, 'h', { type: 'reviewShow', id: a });
  s = reduce(s, 'h', { type: 'goPhase', phase: 'writing' });
  s = reduce(s, 'h', { type: 'goPhase', phase: 'review' });
  assert.deepEqual(s.revealed, [c, a]);
  assert.equal(s.reviewCurrent, a);
});

test('saves from before `revealed` keep every card up to the old index shown', () => {
  const s = ready();
  const { revealed: _r, reviewCurrent: _c, ...old } = s;
  const migrated = migrateRoom({ ...old, reviewIndex: 1 });
  assert.deepEqual(migrated.revealed, s.reviewOrder.slice(0, 2));
  assert.equal(migrated.reviewCurrent, s.reviewOrder[1]);
  assert.ok(!('reviewIndex' in migrated));
  assert.deepEqual(migrateRoom({ ...old, reviewOrder: [], reviewIndex: 0 }).revealed, []);
  assert.equal(migrateRoom(s), s);
  const next = reduce(migrated, 'h', { type: 'reviewShow', id: s.reviewOrder[2] });
  assert.deepEqual(next.revealed, s.reviewOrder);
});
