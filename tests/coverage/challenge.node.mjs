import test from 'node:test';
import assert from 'node:assert/strict';
import { act, makeDeck, newMatch } from '../../src/engine.ts';
import { decode, encode, saveKey } from '../../src/save.ts';

test('a restored Draw Four resolves before match scoring, and rematch confirmation preserves the result', async () => {
  const pack = makeDeck();
  const number = (spectrum, value) =>
    pack.find(card => card.spectrum === spectrum && card.kind === 'number' && card.value === value);
  const wild = pack.find(card => card.kind === 'draw4');
  const opening = number('coral', 7);
  const state = newMatch(41);
  state.hands = [[number('gold', 3), number('mint', 5)], [wild], [number('azure', 4)]];
  state.discard = [opening];
  const inPlay = new Set([opening, ...state.hands.flat()].map(card => card.id));
  state.deck = pack.filter(card => !inPlay.has(card.id));
  state.active = 'coral';
  state.current = 1;
  state.direction = -1;
  state.scores[1] = 249;
  const pending = act(state, 1, { type: 'play', id: wild.id, spectrum: 'gold' });
  assert.equal(pending.phase, 'challenge');
  assert.equal(pending.current, 0);
  let stored = encode(pending);
  assert.deepEqual(decode(stored), pending);

  const nodes = new Map();
  const listeners = new Map();
  const timers = new Map();
  let timerId = 0;
  class Element {
    children = [];
    handlers = new Map();
    classList = { toggle() {} };
    open = false;
    constructor(id) { this.id = id; }
    append(child) { this.children.push(child); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    focus() { document.activeElement = this; }
    addEventListener(event, callback) { this.handlers.set(event, callback); }
    showModal() { this.open = true; }
    close() { this.open = false; this.handlers.get('close')?.(); }
  }
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, new Element(id));
    return nodes.get(id);
  };
  Object.assign(globalThis, {
    document: {
      querySelector: () => get('app'),
      getElementById: get,
      createElement: () => new Element(),
      addEventListener: (event, callback) => listeners.set(event, callback),
    },
    window: { addEventListener: (event, callback) => listeners.set(event, callback) },
    localStorage: {
      getItem(key) { assert.equal(key, saveKey); return stored; },
      setItem(key, value) { assert.equal(key, saveKey); stored = value; },
    },
    setTimeout(callback) { timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
  });
  await import('../../src/main.ts');

  assert.match(get('direction').textContent, /You → Sol → Mira/);
  assert.match(get('turn').textContent, /accept four or challenge/);
  assert.match(get('feedback').textContent, /Saved match restored/);
  assert.equal(get('accept4').hidden, false);
  assert.equal(get('challenge4').hidden, false);
  assert.equal(get('draw').disabled, true);
  get('draw').onclick();
  assert.deepEqual(decode(stored), pending);
  get('accept4').focus();
  get('accept4').onclick();

  const won = decode(stored);
  assert.deepEqual(won, act(pending, 0, { type: 'accept4' }));
  assert.equal(won.phase, 'match');
  assert.equal(won.winner, 1);
  assert.equal(won.hands[0].length - pending.hands[0].length, 4);
  assert.equal(won.scores[1] - pending.scores[1], won.award);
  assert.equal(get('accept4').hidden, true);
  assert.equal(get('challenge4').hidden, true);
  assert.match(get('result-title').textContent, /Mira takes the night/);
  assert.equal(get('next-round').textContent, 'Play a rematch');
  assert.equal(get('result').open, true);
  assert.equal(timers.size, 0);

  get('view-table').onclick();
  assert.equal(get('result').open, false);
  assert.equal(get('show-result').hidden, false);
  get('show-result').onclick();
  assert.equal(get('result').open, true);
  get('next-round').onclick();
  assert.equal(get('result').open, false);
  assert.equal(get('confirm').open, true);
  get('confirm').close();
  assert.deepEqual(decode(stored), won);
  assert.equal(timers.size, 0);
});
