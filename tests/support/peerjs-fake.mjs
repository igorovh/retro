// In-memory PeerJS for tests. Keeps the real JSON channel's limit: PeerJS 1.5 drops bigger messages with only an error event.
export const JSON_LIMIT = 16_300;

const net = (globalThis.__fakePeerNet ??= { peers: new Map(), drop: () => false, sent: [] });

class Emitter {
  #on = new Map();
  on(ev, fn) {
    this.#on.set(ev, [...(this.#on.get(ev) ?? []), fn]);
    return this;
  }
  emit(ev, ...args) {
    for (const fn of this.#on.get(ev) ?? []) fn(...args);
  }
}

class Conn extends Emitter {
  open = false;
  other = null;
  constructor(peer, serialization) {
    super();
    this.peer = peer;
    this.serialization = serialization;
  }
  send(data) {
    if (!this.open) return;
    const json = JSON.stringify(data);
    if (this.serialization === 'json' && new TextEncoder().encode(json).byteLength >= JSON_LIMIT) {
      this.emit('error', Object.assign(new Error('Message too big for JSON channel'), { type: 'message-too-big' }));
      return;
    }
    net.sent.push(data);
    if (net.drop(data)) return;
    const to = this.other;
    setTimeout(() => to.open && to.emit('data', JSON.parse(json)), 1);
  }
  close() {
    for (const c of [this, this.other]) {
      if (!c.open) continue;
      c.open = false;
      setTimeout(() => c.emit('close'), 1);
    }
  }
}

let n = 0;
export class Peer extends Emitter {
  open = false;
  destroyed = false;
  disconnected = false;
  constructor(id) {
    super();
    this.id = typeof id === 'string' ? id : `peer-${++n}`;
    net.peers.set(this.id, this);
    setTimeout(() => {
      if (this.destroyed) return;
      this.open = true;
      this.emit('open', this.id);
    }, 1);
  }
  connect(id, opts = {}) {
    const mine = new Conn(id, opts.serialization ?? 'binary');
    const theirs = new Conn(this.id, mine.serialization);
    mine.other = theirs;
    theirs.other = mine;
    setTimeout(() => {
      const host = net.peers.get(id);
      if (!host || host.destroyed) return mine.emit('close');
      host.emit('connection', theirs);
      mine.open = theirs.open = true;
      theirs.emit('open');
      mine.emit('open');
    }, 1);
    return mine;
  }
  reconnect() {}
  destroy() {
    this.destroyed = true;
    this.open = false;
    net.peers.delete(this.id);
  }
}
