import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const script = await fs.readFile(new URL('../audio.js', import.meta.url), 'utf8');
const game = await fs.readFile(new URL('../game.js', import.meta.url), 'utf8');
const ids = [...game.matchAll(/id:'([^']+)', cat:'sym'/g)].map(match => match[1]);
const lengths = { cough: 0.724989, sneeze: 0.394490, breath: 1.149592, retch: 0.85 };
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function harness({ failFetch = false, failDecode = false, suspended = false } = {}) {
  const contexts = [], requests = [], windowEvents = {}, documentEvents = {};
  let resumeResolve;
  class Param {
    value = 0;
    events = [];
    record(type, value, time) { assert.ok(Number.isFinite(value)); assert.ok(time >= 0); this.value = value; this.events.push({ type, value, time }); }
    setValueAtTime(value, time) { this.record('set', value, time); }
    linearRampToValueAtTime(value, time) { this.record('linear', value, time); }
    exponentialRampToValueAtTime(value, time) { assert.ok(value > 0); this.record('exponential', value, time); }
    cancelAndHoldAtTime(time) { this.events.push({ type: 'hold', time }); }
    cancelScheduledValues() {}
  }
  class Node {
    gain = new Param(); frequency = new Param(); playbackRate = new Param(); Q = { value: 0 };
    connects = []; stops = [];
    connect(target) { this.connects.push(target); }
    disconnect() {}
    start(time) { this.started = time; }
    stop(time) { this.stops.push(time); }
  }
  class Context {
    state = suspended ? 'suspended' : 'running'; currentTime = 1; sampleRate = 44100; destination = {}; sources = []; decoded = [];
    constructor() { contexts.push(this); }
    createGain() { return new Node(); }
    createDynamicsCompressor() { return Object.assign(new Node(), { threshold: {}, ratio: {}, attack: {}, release: {} }); }
    createBiquadFilter() { return new Node(); }
    createBuffer(channels, length, sampleRate) { return { duration: length / sampleRate, getChannelData: () => new Float32Array(length), kind: 'noise' }; }
    createBufferSource() { const node = new Node(); this.sources.push(node); return node; }
    createOscillator() { const node = new Node(); node.oscillator = true; this.sources.push(node); return node; }
    addEventListener(name, callback) { this.onstatechange = callback; }
    decodeAudioData(data) {
      this.decoded.push(data);
      if (failDecode) return Promise.reject(new Error('codec unavailable'));
      const key = new TextDecoder().decode(data);
      return Promise.resolve({ kind: key, duration: lengths[key] });
    }
    resume() {
      return new Promise(resolve => { resumeResolve = () => { this.state = 'running'; this.onstatechange?.(); resolve(); }; });
    }
    close() { this.state = 'closed'; return Promise.resolve(); }
  }
  let nextTimer = 0;
  const window = { AudioContext: Context, addEventListener: (name, fn) => { windowEvents[name] = fn; }, setTimeout: () => ++nextTimer, clearTimeout() {}, setInterval: () => ++nextTimer, clearInterval() {} };
  const document = { currentScript: { src: 'https://game.test/audio.js' }, hidden: false, addEventListener: (name, fn) => { documentEvents[name] = fn; } };
  vm.runInNewContext(script, { window, document, URL, performance: { now: () => 1000 }, fetch: async url => {
    requests.push(url.href);
    if (failFetch) throw new Error('offline');
    const name = url.pathname.split('/').at(-1).split('-')[0];
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode(name).buffer };
  } });
  return { api: window.GameAudio, contexts, requests, document, documentEvents, windowEvents, resume: () => resumeResolve(), flush };
}

test('all 24 symptom entries schedule finite short cues; cough and sneeze use distinct local recordings', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  assert.equal(ids.length, 24);
  assert.equal(h.requests.length, 4);
  const ctx = h.contexts[0];
  for (const id of ids) {
    ctx.currentTime += 3;
    const from = ctx.sources.length;
    h.api.playSymptom(id, true);
    const sources = ctx.sources.slice(from);
    assert.ok(sources.length > 0, id);
    for (const source of sources) {
      assert.ok(source.stops[0] > source.started, id);
      assert.ok(source.stops[0] - ctx.currentTime < 1.9, id);
      if (source.buffer?.kind === 'noise') assert.ok(source.buffer.duration >= source.stops[0] - source.started);
    }
    if (id === 'cou' || id === 'sne' || id === 'vom') {
      assert.equal(sources.length, 1);
      assert.equal(sources[0].buffer.kind, { cou: 'cough', sne: 'sneeze', vom: 'retch' }[id]);
    }
  }
});

test('rapid repeats do not stack; a different manual cue fades the previous cue', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  const ctx = h.contexts[0];
  h.api.playSymptom('cou', true);
  const cough = ctx.sources[0];
  h.api.playSymptom('cou', true);
  assert.equal(ctx.sources.length, 1);
  h.api.playSymptom('sne', true);
  assert.equal(ctx.sources.length, 2);
  assert.equal(cough.stops.at(-1), ctx.currentTime + 0.025);
  ctx.currentTime += 1;
  h.api.playSymptom('sne', true);
  assert.equal(ctx.sources.length, 3);
});

test('muting and hiding stop symptoms; later unmute does not replay stale audio', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  const ctx = h.contexts[0];
  h.api.playSymptom('sne', true);
  const first = ctx.sources[0];
  h.api.setMuted(true);
  assert.equal(first.stops.at(-1), ctx.currentTime + 0.025);
  h.api.playSymptom('cou', true);
  h.api.setMuted(false);
  assert.equal(ctx.sources.length, 1);
  h.api.playSymptom('sne', true);
  assert.equal(ctx.sources.length, 2);
  h.document.hidden = true; h.documentEvents.visibilitychange();
  assert.equal(ctx.sources[1].stops.at(-1), ctx.currentTime + 0.025);
  h.api.playSymptom('cou', true);
  assert.equal(ctx.sources.length, 2);
});

for (const failure of ['failFetch', 'failDecode']) test(`${failure}: every symptom still has a short fallback without delayed duplicate playback`, async () => {
  const h = harness({ [failure]: true }); await h.api.unlock(); await flush();
  const ctx = h.contexts[0];
  for (const id of ids) {
    ctx.currentTime += 3;
    const before = ctx.sources.length;
    h.api.playSymptom(id, true);
    assert.ok(ctx.sources.length > before, id);
    assert.ok(ctx.sources.slice(before).every(source => !source.buffer || source.buffer.kind === 'noise'), id);
    const after = ctx.sources.length;
    await flush();
    assert.equal(ctx.sources.length, after, id);
  }
});

test('resuming plays only latest manual cue, and mute clears the pending cue', async () => {
  const h = harness({ suspended: true }); const resume = h.api.unlock(); await flush();
  h.api.playSymptom('cou', true);
  h.api.playSymptom('sne', true);
  h.api.playSymptom('pne');
  h.resume(); await resume;
  assert.equal(h.contexts[0].sources.length, 1);
  assert.equal(h.contexts[0].sources[0].buffer.kind, 'sneeze');
  h.contexts[0].state = 'suspended';
  const second = h.api.unlock();
  h.api.playSymptom('cou', true);
  h.api.setMuted(true);
  h.resume(); await second;
  h.api.setMuted(false);
  assert.equal(h.contexts[0].sources.length, 1);
});

test('a replacement AudioContext decodes all retained sample bytes and plays again', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  const old = h.contexts[0]; old.state = 'closed';
  await h.api.unlock(); await flush();
  assert.equal(h.contexts.length, 2);
  const fresh = h.contexts[1];
  assert.equal(fresh.decoded.length, 4);
  assert.notEqual(fresh.decoded[0], old.decoded[0]);
  h.api.playSymptom('sne', true);
  assert.equal(fresh.sources[0].buffer.kind, 'sneeze');
  assert.equal(h.requests.length, 4);
});
