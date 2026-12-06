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
  const resumes = [], timers = new Map(), intervals = new Map();
  let now = 1000;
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
    state = suspended ? 'suspended' : 'running'; currentTime = 1; sampleRate = 44100; destination = {}; sources = []; decoded = []; suspendCalls = 0;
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
      return new Promise((resolve, reject) => { resumes.push({ resolve: () => { this.state = 'running'; this.onstatechange?.(); resolve(); }, reject }); });
    }
    suspend() { this.suspendCalls++; this.state = 'suspended'; this.onstatechange?.(); return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
  }
  let nextTimer = 0;
  const window = { AudioContext: Context, addEventListener: (name, fn) => { windowEvents[name] = fn; },
    setTimeout: (fn, ms) => { timers.set(++nextTimer, { fn, at: now + ms }); return nextTimer; }, clearTimeout: id => timers.delete(id),
    setInterval: fn => { intervals.set(++nextTimer, fn); return nextTimer; }, clearInterval: id => intervals.delete(id) };
  const document = { currentScript: { src: 'https://game.test/audio.js' }, hidden: false, addEventListener: (name, fn) => { documentEvents[name] = fn; } };
  vm.runInNewContext(script, { window, document, URL, performance: { now: () => now }, fetch: async url => {
    requests.push(url.href);
    if (failFetch) throw new Error('offline');
    const name = url.pathname.split('/').at(-1).split('-')[0];
    return { ok: true, arrayBuffer: async () => new TextEncoder().encode(name).buffer };
  } });
  return { api: window.GameAudio, contexts, requests, document, documentEvents, windowEvents, timers, intervals, resumes,
    resume: (index = resumes.length - 1) => resumes[index].resolve(), flush,
    async advance(ms) {
      const end = now + ms;
      while (true) {
        const next = [...timers].filter(([, item]) => item.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        timers.delete(next[0]); now = next[1].at; next[1].fn(); await flush();
      }
      now = end; await flush();
    },
    hide() { document.hidden = true; documentEvents.visibilitychange(); },
    show() { document.hidden = false; documentEvents.visibilitychange(); }
  };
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

test('returning from background watches a never-settling resume independently and rebuilds only once', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  h.hide(); h.contexts[0].state = 'interrupted'; h.show(); await flush();
  assert.equal(h.resumes.length, 1);
  await h.advance(350);
  assert.equal(h.contexts.length, 2, 'watchdog runs even if resume never resolves');
  await h.advance(2000);
  assert.equal(h.contexts.length, 2, 'a blocked recovery never loops through new contexts');
  h.windowEvents.focus(); await h.advance(2000);
  assert.equal(h.contexts.length, 2, 'focus after the deadline cannot start another automatic replacement');
});

test('a running context is refreshed after a real background visit, not on duplicate focus events', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  const ctx = h.contexts[0];
  h.hide(); h.show(); await flush();
  assert.equal(ctx.suspendCalls, 1, 'reset the WebKit output path even when state says running');
  h.windowEvents.focus(); await flush();
  assert.equal(ctx.suspendCalls, 1);
  h.resume(); await flush(); ctx.currentTime += 0.3;
  await h.advance(350);
  assert.equal(h.contexts.length, 1);
  assert.equal(h.api.needsRecovery(), false);
});

test('the first real interaction can rebuild an interrupted return before the watchdog expires', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  h.hide(); h.contexts[0].state = 'interrupted'; h.show(); await flush();
  await h.api.unlock(); await flush();
  assert.equal(h.contexts.length, 2, 'rebuild happens synchronously within the first gesture');
  h.api.playSymptom('sne', true);
  assert.equal(h.contexts[1].sources.at(-1).buffer.kind, 'sneeze');
});

test('a frozen running clock is replaced, while a healthy replacement clears recovery status', async () => {
  const h = harness();
  assert.equal(h.api.needsRecovery(), false, 'first launch is not a failed return');
  await h.api.unlock(); await flush();
  h.hide(); h.show(); await flush(); h.resume(); await flush();
  assert.equal(h.api.needsRecovery(), true);
  await h.advance(310);
  assert.equal(h.contexts.length, 2);
  h.contexts[1].currentTime += 0.3;
  await h.advance(310);
  assert.equal(h.api.needsRecovery(), false);
});

test('rapid hide/show invalidates stale resume callbacks and does not replay old effects', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  h.hide(); h.contexts[0].state = 'interrupted'; h.show(); await flush();
  h.api.playSymptom('cou', true);
  h.hide(); h.show(); await flush();
  h.resume(0); await flush();
  assert.equal(h.contexts[0].sources.length, 0, 'old manual cue was cancelled when hidden');
  await h.api.unlock(); await flush();
  const fresh = h.contexts[1];
  h.resume(1); await flush();
  assert.equal(fresh.sources.length, 0, 'old-context resolution cannot play into a new context');
  fresh.currentTime += 0.3;
  await h.advance(350);
  assert.equal(h.contexts.length, 2);
  assert.equal(h.api.needsRecovery(), false);
});

test('muting cancels background watchdogs and leaves music preference intact for a later gesture', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  h.api.setMusic(true);
  assert.equal(h.intervals.size, 1);
  h.hide(); h.contexts[0].state = 'interrupted'; h.show(); await flush();
  h.api.playSymptom('sne', true);
  h.api.setMuted(true);
  await h.advance(1000);
  assert.equal(h.contexts.length, 1);
  assert.equal(h.api.isMuted(), true);
  assert.equal(h.api.needsRecovery(), false);
  assert.equal(h.intervals.size, 0);
  h.resume(); await flush();
  assert.equal(h.intervals.size, 0, 'late browser resume must not restart muted music');
  h.api.setMuted(false); await h.api.unlock(); await flush();
  assert.equal(h.intervals.size, 1, 'music preference survives recovery without duplicate schedulers');
  assert.equal(h.api.isMuted(), false);
});

test('policy-blocked automatic replacement waits for a gesture and unlocks within that gesture', async () => {
  const h = harness({ suspended: true });
  const initial = h.api.unlock(); h.resume(); await initial; await flush();
  h.hide(); h.contexts[0].state = 'interrupted'; h.show(); await flush();
  await h.advance(350);
  assert.equal(h.contexts.length, 2);
  await h.advance(1000);
  assert.equal(h.contexts.length, 2);
  assert.equal(h.api.needsRecovery(), true);
  const gesture = h.api.unlock();
  assert.equal(h.contexts.length, 3, 'replacement is created before returning from the gesture');
  h.api.playSymptom('sne', true);
  h.resume(); await gesture; await flush();
  assert.ok(h.contexts[2].sources.length > 0, 'the same tap receives sound feedback');
  h.contexts[2].currentTime += 0.3;
  await h.advance(350);
  assert.equal(h.api.needsRecovery(), false);
});

test('unmuting after a muted background visit refreshes the output in that same gesture', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  h.api.setMusic(true); h.api.setMuted(true);
  h.hide(); h.show(); await h.advance(1000);
  assert.equal(h.contexts.length, 1, 'muted foreground does not start recovery audio');
  h.api.setMuted(false); await h.api.unlock(); await flush();
  assert.equal(h.contexts.length, 2, 'the unmute gesture replaces the stale background output');
  assert.equal(h.intervals.size, 1);
  assert.equal(h.api.isMuted(), false);
});

test('research warnings and the three endings each have a distinct, muteable short cue', async () => {
  const h = harness(); await h.api.unlock(); await flush();
  const ctx = h.contexts[0], signatures = new Set();
  for (const name of ['researchPulse','lastCall','winFear','winPain','winHatred']) {
    const first = ctx.sources.length;
    h.api.play(name);
    const voices = ctx.sources.slice(first);
    assert(voices.length > 0, name);
    assert(voices.every(v => v.stops[0] > v.started && v.stops[0] - ctx.currentTime < 1.5), name);
    signatures.add(JSON.stringify(voices.map(v => [v.started,v.stops[0],v.frequency.events])));
  }
  assert.equal(signatures.size, 5);
  h.api.setMuted(true);
  const count = ctx.sources.length;
  h.api.play('lastCall');
  assert.equal(ctx.sources.length, count);
});
