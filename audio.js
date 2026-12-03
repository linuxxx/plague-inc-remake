/* 浏览器合成的配乐与反馈音，咳嗽使用一段公有领域录音。 */
(function () {
  'use strict';

  const STEP_SECONDS = 30 / 76;
  const RECOVERY_DELAY_MS = 300;
  const HARMONY = [
    { root: 40, pad: [52, 59, 65] },
    { root: 36, pad: [48, 55, 62] },
    { root: 33, pad: [45, 52, 60] },
    { root: 35, pad: [47, 53, 62] }
  ];
  const PULSES = [
    [1, 0, 0, 0.56, 0, 0.7, 0, 0],
    [1, 0, 0.6, 0, 0, 0.77, 0, 0.48],
    [1, 0, 0, 0, 0.78, 0, 0.6, 0],
    [1, 0, 0.55, 0, 0.8, 0, 0, 0]
  ];
  const SIGNALS = { 11: 69, 19: 67, 30: 65, 38: 64, 46: 60, 52: 65, 59: 62 };
  // Cough 2，ezwa，公有领域。https://commons.wikimedia.org/wiki/File:Cough_2.ogg
  const coughData = document.currentScript && fetch(new URL('sfx/cough-natural.mp3', document.currentScript.src))
    .then(function (response) { return response.ok ? response.arrayBuffer() : null; })
    .catch(function () { return null; });

  const CUES = {
    dna: [
      { shape: 'noise', filter: ['bandpass', 2600, 0.8], level: 0.20, duration: 0.058 },
      { pitch: 500, endPitch: 155, level: 0.18, duration: 0.095 },
      { shape: 'triangle', pitch: 690, endPitch: 1090, level: 0.10, duration: 0.12, delay: 0.018 },
      { pitch: 1420, endPitch: 1200, level: 0.055, duration: 0.17, delay: 0.057 }
    ],
    bio: [
      { shape: 'noise', filter: ['bandpass', 720, 1.1], level: 0.26, duration: 0.18 },
      { shape: 'triangle', pitch: 200, endPitch: 58, level: 0.24, duration: 0.25 },
      { pitch: 390, endPitch: 225, level: 0.08, duration: 0.16, delay: 0.035 }
    ],
    start: [
      { shape: 'triangle', pitch: 145, endPitch: 75, level: 0.16, duration: 0.29 },
      { pitch: 175, endPitch: 240, level: 0.11, duration: 0.24, delay: 0.07 },
      { pitch: 350, level: 0.065, duration: 0.19, delay: 0.13 }
    ],
    evolve: [
      { shape: 'triangle', pitch: 330, level: 0.10, duration: 0.12 },
      { shape: 'triangle', pitch: 494, level: 0.10, duration: 0.16, delay: 0.073 },
      { pitch: 660, level: 0.10, duration: 0.28, delay: 0.142 }
    ],
    cough: [
      { shape: 'noise', filter: ['bandpass', 960, 0.78], level: 0.26, attack: 0.012, hold: 0.022, duration: 0.19 },
      { shape: 'sawtooth', pitch: 152, endPitch: 92, filter: ['bandpass', 650, 1.05], level: 0.12,
        attack: 0.013, hold: 0.012, duration: 0.13, delay: 0.004 },
      { shape: 'noise', filter: ['bandpass', 1840, 0.72], level: 0.12, attack: 0.021, duration: 0.22, delay: 0.07 }
    ],
    news: [
      { shape: 'triangle', pitch: 282, endPitch: 252, level: 0.11, duration: 0.18 },
      { shape: 'triangle', pitch: 360, endPitch: 302, level: 0.10, duration: 0.25, delay: 0.13 }
    ],
    win: [
      { shape: 'triangle', pitch: 131, level: 0.14, attack: 0.025, duration: 0.85 },
      { pitch: 196, level: 0.12, attack: 0.025, duration: 0.72, delay: 0.14 },
      { pitch: 294, level: 0.085, attack: 0.045, duration: 0.79, delay: 0.28 }
    ],
    lose: [
      { shape: 'triangle', pitch: 196, endPitch: 170, level: 0.12, attack: 0.018, duration: 0.45 },
      { pitch: 147, endPitch: 125, level: 0.12, duration: 0.52, delay: 0.19 },
      { shape: 'triangle', pitch: 110, endPitch: 64, level: 0.095, duration: 0.8, delay: 0.38 }
    ]
  };

  function symptomNotes(first, second, delay) {
    return [
      { shape: 'triangle', pitch: first, level: 0.085, duration: 0.12 },
      { pitch: second, level: 0.065, duration: 0.13, delay: delay }
    ];
  }

  const SYMPTOM_CUES = {
    nau: symptomNotes(325, 262, 0.082),
    vom: [
      { shape: 'noise', filter: ['bandpass', 560, 0.9], level: 0.12, attack: 0.018, duration: 0.16 },
      { shape: 'triangle', pitch: 172, endPitch: 109, level: 0.085, duration: 0.14, delay: 0.048 }
    ],
    dia: symptomNotes(382, 298, 0.047),
    dys: symptomNotes(216, 162, 0.105),
    cou: CUES.cough,
    sne: [
      { shape: 'noise', filter: ['bandpass', 910, 0.9], level: 0.075, attack: 0.035, duration: 0.09 },
      { shape: 'noise', filter: ['bandpass', 1750, 0.72], level: 0.19, attack: 0.011, duration: 0.15, delay: 0.065 }
    ],
    pne: [
      { shape: 'noise', filter: ['bandpass', 800, 1.2], level: 0.12, attack: 0.067, duration: 0.25 },
      { pitch: 231, endPitch: 189, level: 0.055, duration: 0.11, delay: 0.13 }
    ],
    arf: [
      { shape: 'noise', filter: ['bandpass', 490, 1.2], level: 0.13, attack: 0.05, duration: 0.21 },
      { shape: 'noise', filter: ['bandpass', 710, 0.82], level: 0.085, attack: 0.035, duration: 0.15, delay: 0.19 }
    ],
    ras: [
      { shape: 'noise', filter: ['bandpass', 1940, 1.25], level: 0.11, duration: 0.067 },
      { shape: 'noise', filter: ['bandpass', 1460, 1.1], level: 0.09, duration: 0.086, delay: 0.066 }
    ],
    swe: [
      { shape: 'noise', filter: ['bandpass', 1180, 1.35], level: 0.11, attack: 0.047, duration: 0.16 },
      { pitch: 414, endPitch: 287, level: 0.045, duration: 0.13, delay: 0.045 }
    ],
    les: symptomNotes(431, 357, 0.065),
    nec: symptomNotes(247, 130, 0.07),
    hem: symptomNotes(182, 176, 0.145),
    fev: symptomNotes(540, 720, 0.11),
    hea: symptomNotes(463, 412, 0.09),
    ins: symptomNotes(493, 493, 0.145),
    psy: symptomNotes(520, 318, 0.055),
    com: symptomNotes(365, 195, 0.12),
    mus: symptomNotes(295, 225, 0.038),
    joi: symptomNotes(611, 465, 0.06),
    par: symptomNotes(284, 171, 0.10),
    tof: symptomNotes(155, 117, 0.13),
    ane: symptomNotes(408, 263, 0.09),
    imm: symptomNotes(354, 453, 0.115)
  };

  const musicVoices = new Set();
  let context, master, musicBus, effectBus, noise, coughSample;
  let muted = false, musicEnabled = false, masterOpen = false, pageActive = true;
  let resumePending = null, pendingCue = null;
  let resumeStartedAt = 0, contextWasRunning = false;
  let musicTimer = null, clockCheck = null, step = 0, nextStepAt = 0;
  let lastSymptomAt = -Infinity;
  let coughEndsAt = -Infinity;

  function fade(param, target, duration) {
    const now = context.currentTime;
    if (param.cancelAndHoldAtTime) {
      param.cancelAndHoldAtTime(now);
    } else {
      const level = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(level, now);
    }
    param.linearRampToValueAtTime(target, now + duration);
  }

  function voice(bus, time, spec, activeVoices) {
    const start = time + (spec.delay || 0);
    const end = start + spec.duration;
    const volume = context.createGain();
    let source;

    if (spec.buffer || spec.shape === 'noise') {
      source = context.createBufferSource();
      source.buffer = spec.buffer || noise;
    } else {
      source = context.createOscillator();
      source.type = spec.shape || 'sine';
      source.frequency.setValueAtTime(spec.pitch, start);
      if (spec.endPitch) source.frequency.exponentialRampToValueAtTime(spec.endPitch, end);
    }

    let filter;
    if (spec.filter) {
      filter = context.createBiquadFilter();
      filter.type = spec.filter[0];
      filter.frequency.value = spec.filter[1];
      filter.Q.value = spec.filter[2];
      source.connect(filter);
      filter.connect(volume);
    } else {
      source.connect(volume);
    }

    const peak = start + (spec.attack || 0.004);
    const release = peak + (spec.hold || 0);
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.linearRampToValueAtTime(spec.level, peak);
    volume.gain.setValueAtTime(spec.level, release);
    volume.gain.exponentialRampToValueAtTime(0.0001, end);
    volume.connect(bus);

    if (activeVoices) activeVoices.add(source);
    source.onended = function () {
      if (activeVoices) activeVoices.delete(source);
      source.disconnect();
      if (filter) filter.disconnect();
      volume.disconnect();
    };
    source.start(start);
    source.stop(end);
  }

  function frequency(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  function musicStep(position, time) {
    const bar = Math.floor(position / 8);
    const subdivision = position % 8;
    const chord = HARMONY[Math.floor(bar / 2)];
    const accent = PULSES[bar % PULSES.length][subdivision];

    if (position % 16 === 0) {
      chord.pad.forEach(function (note, index) {
        voice(musicBus, time, {
          shape: index === 0 ? 'triangle' : 'sine', pitch: frequency(note),
          level: index === 0 ? 0.022 : 0.015, filter: ['lowpass', 620, 0.4],
          attack: 1.5 + index * 0.22, hold: 1.9, duration: 6
        }, musicVoices);
      });
    }

    if (accent) {
      const bass = frequency(chord.root + (subdivision === 7 ? 12 : 0));
      voice(musicBus, time, {
        shape: 'triangle', pitch: bass, endPitch: bass * 0.97,
        level: 0.12 * accent, filter: ['lowpass', 370, 0.5], attack: 0.014, duration: 0.30
      }, musicVoices);
    }

    if (subdivision === 0 || (bar % 2 === 1 && subdivision === 5)) {
      voice(musicBus, time, { pitch: 116, endPitch: 49, level: 0.095, duration: 0.23 }, musicVoices);
    }

    const signal = SIGNALS[position];
    if (signal) {
      const pitch = frequency(signal);
      voice(musicBus, time, { pitch: pitch, level: 0.028, attack: 0.18, duration: 1.26 }, musicVoices);
      voice(musicBus, time, {
        pitch: pitch * 1.003, level: 0.012, attack: 0.23, duration: 1.16, delay: 0.29
      }, musicVoices);
    }
  }

  function audible() {
    return !muted && pageActive && !document.hidden;
  }

  function scheduleMusic() {
    if (!context || context.state !== 'running' || !audible()) return;
    const now = context.currentTime;
    if (nextStepAt < now - 0.05) {
      const missed = Math.ceil((now - nextStepAt) / STEP_SECONDS);
      step += missed;
      nextStepAt += missed * STEP_SECONDS;
    }
    while (nextStepAt < now + 0.24) {
      musicStep(step % (HARMONY.length * 16), nextStepAt);
      nextStepAt += STEP_SECONDS;
      step++;
    }
  }

  function stopMusicTimer() {
    if (musicTimer !== null) window.clearInterval(musicTimer);
    musicTimer = null;
  }

  function disconnectMusic() {
    stopMusicTimer();
    musicVoices.forEach(function (source) { source.disconnect(); });
    musicVoices.clear();
  }

  function syncMusic() {
    if (context.state !== 'running') {
      disconnectMusic();
      musicBus.gain.cancelScheduledValues(context.currentTime);
      musicBus.gain.setValueAtTime(0, context.currentTime);
      return;
    }
    const shouldPlay = musicEnabled && audible();
    if (shouldPlay && musicTimer === null) {
      step = 0;
      nextStepAt = context.currentTime + 0.02;
      fade(musicBus.gain, 0.8, 0.09);
      scheduleMusic();
      musicTimer = window.setInterval(scheduleMusic, 75);
    } else if (!shouldPlay && musicTimer !== null) {
      stopMusicTimer();
      fade(musicBus.gain, 0, 0.15);
      musicVoices.forEach(function (source) {
        source.stop(context.currentTime + 0.16);
      });
    }
  }

  function syncAudio() {
    if (!context) return;
    if (context.state === 'closed') {
      disconnectMusic();
      return;
    }
    if (context.state === 'running') contextWasRunning = true;
    if (audible() !== masterOpen) {
      masterOpen = audible();
      fade(master.gain, masterOpen ? 1 : 0, 0.04);
    }
    syncMusic();
    if (context.state === 'running' && pendingCue) {
      const cue = pendingCue;
      pendingCue = null;
      playCue(cue.notes, cue.symptom, cue.manual);
    }
  }

  function createContext(AudioContext) {
    const nextContext = new AudioContext();
    try {
      master = nextContext.createGain();
      musicBus = nextContext.createGain();
      effectBus = nextContext.createGain();
      const compressor = nextContext.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.20;
      musicBus.gain.value = 0;
      masterOpen = audible();
      master.gain.value = masterOpen ? 1 : 0;
      musicBus.connect(compressor);
      effectBus.connect(compressor);
      compressor.connect(master);
      master.connect(nextContext.destination);

      noise = nextContext.createBuffer(1, Math.ceil(nextContext.sampleRate * 0.25), nextContext.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      nextContext.addEventListener('statechange', function () {
        if (context === nextContext) syncAudio();
      });
      context = nextContext;
      if (coughData) {
        coughData.then(function (data) {
          // decodeAudioData may detach its input. Keep the downloaded bytes for a replacement context.
          if (data && context === nextContext) return nextContext.decodeAudioData(data.slice(0));
        }).then(function (sample) {
          if (context === nextContext) coughSample = sample;
        }).catch(function () {
          // 录音无法加载时，保留合成音作为反馈。
        });
      }
    } catch (error) {
      nextContext.close().catch(function () {});
      throw error;
    }
  }

  function discardContext() {
    const previous = context;
    if (clockCheck !== null) window.clearTimeout(clockCheck);
    clockCheck = null;
    disconnectMusic();
    master.disconnect();
    context = master = musicBus = effectBus = noise = coughSample = null;
    resumePending = pendingCue = null;
    contextWasRunning = false;
    lastSymptomAt = coughEndsAt = -Infinity;
    if (previous.state !== 'closed') previous.close().catch(function () {});
  }

  function unlock(fromGesture = true) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || !audible()) return Promise.resolve(false);
    try {
      if (context) {
        const stalled = fromGesture && contextWasRunning && resumePending && context.state !== 'running'
          && performance.now() - resumeStartedAt >= RECOVERY_DELAY_MS;
        if (context.state === 'closed' || stalled) discardContext();
      }
      if (!context) createContext(AudioContext);
      if (context.state === 'running') {
        syncAudio();
        return Promise.resolve(true);
      }
      if (!fromGesture && resumePending) return resumePending;
      // A fresh user gesture can unlock a context whose earlier resume is still pending.
      if (!resumePending) resumeStartedAt = performance.now();
      const target = context;
      const attempt = target.resume().then(function () {
        if (target !== context) return false;
        if (resumePending === attempt) {
          resumePending = null;
          syncAudio();
        }
        return target.state === 'running';
      }, function () {
        if (resumePending === attempt) {
          resumePending = null;
          pendingCue = null;
        }
        return false;
      });
      resumePending = attempt;
      return attempt;
    } catch (error) {
      return Promise.resolve(false);
    }
  }

  function playCue(notes, symptom, manual) {
    if (!Array.isArray(notes) || !context || !audible()) return;
    if (context.state !== 'running') {
      if (resumePending && (manual || !pendingCue || !pendingCue.manual)) {
        pendingCue = { notes: notes, symptom: symptom, manual: manual };
      }
      return;
    }
    const now = context.currentTime;
    if (symptom && !manual && now - lastSymptomAt < 0.45) return;
    const isCough = notes === CUES.cough;
    if (isCough && now < coughEndsAt) return;
    if (symptom) lastSymptomAt = now;
    if (isCough) {
      coughEndsAt = now + 0.006 + (coughSample ? coughSample.duration : 0.29);
      if (coughSample) {
        voice(effectBus, now + 0.006, {
          buffer: coughSample, level: 0.5, attack: 0.005,
          hold: coughSample.duration - 0.02, duration: coughSample.duration
        });
        return;
      }
    }
    notes.forEach(function (spec) { voice(effectBus, now + 0.006, spec); });
  }

  function leavePage() {
    if (clockCheck !== null) window.clearTimeout(clockCheck);
    clockCheck = null;
    resumePending = pendingCue = null;
    syncAudio();
  }

  function returnToPage() {
    if (!context || !audible()) return;
    unlock(false).then(function (running) {
      if (!running || !context || !audible() || clockCheck !== null) return;
      const target = context;
      const time = target.currentTime;
      clockCheck = window.setTimeout(function () {
        clockCheck = null;
        // Some mobile interruptions leave the audio clock frozen while state still says running.
        if (context === target && audible() && target.state === 'running' && target.currentTime === time) {
          discardContext();
          unlock(false);
        }
      }, RECOVERY_DELAY_MS);
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) leavePage();
    else returnToPage();
  });
  window.addEventListener('pagehide', function () {
    pageActive = false;
    leavePage();
  });
  window.addEventListener('pageshow', function () {
    pageActive = true;
    returnToPage();
  });
  window.addEventListener('focus', returnToPage);

  window.GameAudio = {
    unlock: unlock,
    play: function (name) { playCue(CUES[name], false); },
    playSymptom: function (nodeId, manual) { playCue(SYMPTOM_CUES[nodeId], true, manual); },
    setMuted: function (value) {
      muted = Boolean(value);
      if (muted) pendingCue = null;
      syncAudio();
    },
    isMuted: function () { return muted; },
    setMusic: function (value) {
      musicEnabled = Boolean(value);
      syncAudio();
    }
  };
})();
