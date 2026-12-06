/* 合成配乐与症状反馈；自然录音来源和许可见 sfx/CREDITS.md。 */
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
  const SAMPLE_FILES = { cough: 'cough-natural', sneeze: 'sneeze-natural', breath: 'breath-natural', retch: 'retch-natural' };
  const sampleData = {};
  if (document.currentScript) {
    Object.keys(SAMPLE_FILES).forEach(function (name) {
      sampleData[name] = fetch(new URL('sfx/' + SAMPLE_FILES[name] + '.mp3', document.currentScript.src))
        .then(function (response) { return response.ok ? response.arrayBuffer() : null; })
        .catch(function () { return null; });
    });
  }

  const CUES = {
    researchPulse: [
      {pitch:108,endPitch:58,level:.15,duration:.16},
      {pitch:96,endPitch:53,level:.10,duration:.15,delay:.22}
    ],
    lastCall: [
      {pitch:116,endPitch:60,level:.18,duration:.14},
      {pitch:98,endPitch:50,level:.14,duration:.13,delay:.15},
      {shape:'triangle',pitch:294,endPitch:245,level:.065,duration:.52,delay:.34}
    ],
    winFear: [
      {shape:'noise',filter:['bandpass',920,.8],level:.12,attack:.24,duration:.85},
      {shape:'sine',pitch:294,endPitch:147,level:.11,attack:.12,duration:1.05},
      {pitch:151,endPitch:143,level:.08,duration:.7,delay:.36}
    ],
    winPain: [
      {pitch:97,endPitch:44,level:.23,duration:.19},
      {pitch:84,endPitch:41,level:.16,duration:.24,delay:.4},
      {shape:'triangle',pitch:196,endPitch:98,level:.08,attack:.08,duration:.8,delay:.62}
    ],
    winHatred: [
      {shape:'noise',filter:['lowpass',1450,.8],level:.23,duration:.17},
      {pitch:164,endPitch:49,level:.26,duration:.48},
      {shape:'triangle',pitch:196,endPitch:98,level:.12,duration:.36,delay:.19},
      {pitch:73,endPitch:49,level:.13,duration:.65,delay:.48}
    ],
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

  // 无声症状使用身体/医疗氛围，表达进化反馈，并非诊断录音。
  function heartbeats(delays, level, pitch) {
    return delays.flatMap(function (delay) {
      return [
        { pitch: pitch || 88, endPitch: 48, filter: ['lowpass', 190, 0.6], level: level, attack: 0.013, duration: 0.16, delay: delay },
        { pitch: (pitch || 88) * 0.78, endPitch: 43, filter: ['lowpass', 170, 0.6], level: level * 0.65, attack: 0.009, duration: 0.14, delay: delay + 0.17 }
      ];
    });
  }

  function breath(delay, level, rate) {
    return { sample: 'breath', level: level || 0.48, rate: rate || 1, delay: delay || 0, fallback: [
      { shape: 'noise', filter: ['bandpass', 780, 0.7], level: 0.10, attack: 0.19, hold: 0.06, duration: 0.66 },
      { shape: 'noise', filter: ['bandpass', 1150, 0.8], level: 0.07, attack: 0.12, duration: 0.46, delay: 0.53 }
    ] };
  }

  function rubs(delays, level, frequency) {
    return delays.map(function (delay, index) {
      return { shape: 'noise', filter: ['bandpass', frequency + index * 80, 0.7], level: level,
        attack: 0.045, duration: 0.16, delay: delay };
    });
  }

  function gut(delays, level) {
    return delays.flatMap(function (delay, index) {
      return [
        { pitch: 155 + index * 27, endPitch: 64, filter: ['lowpass', 310, 0.8], level: level, attack: 0.035, duration: 0.23, delay: delay },
        { shape: 'noise', filter: ['bandpass', 270 + index * 75, 2.3], level: level * 0.9, attack: 0.04, duration: 0.28, delay: delay + 0.04 }
      ];
    });
  }

  CUES.cough = [{ sample: 'cough', level: 0.5, fallback: CUES.cough }];
  const SYMPTOM_CUES = {
    nau: [...gut([0, 0.28], 0.075), breath(0.38, 0.29, 1.12)],
    vom: [{ sample: 'retch', level: 0.55, fallback: [
      { shape: 'sawtooth', pitch: 142, endPitch: 78, filter: ['bandpass', 420, 0.8], level: 0.10, attack: 0.06, duration: 0.37 },
      { shape: 'noise', filter: ['bandpass', 590, 0.7], level: 0.14, attack: 0.09, duration: 0.42, delay: 0.18 }
    ] }],
    dia: gut([0, 0.17, 0.45, 0.61], 0.095),
    dys: [...gut([0, 0.12, 0.38], 0.085), ...heartbeats([0.58], 0.12)],
    cou: CUES.cough,
    sne: [{ sample: 'sneeze', level: 0.64, fallback: [
      { shape: 'noise', filter: ['bandpass', 900, 0.7], level: 0.08, attack: 0.09, duration: 0.16 },
      { shape: 'noise', filter: ['bandpass', 1850, 0.6], level: 0.23, attack: 0.009, hold: 0.025, duration: 0.25, delay: 0.16 },
      { shape: 'sawtooth', pitch: 240, endPitch: 110, filter: ['lowpass', 1050, 0.7], level: 0.055, duration: 0.16, delay: 0.17 }
    ] }],
    pne: [breath(0, 0.64, 0.93), { sample: 'cough', level: 0.28, delay: 0.95, fallback: CUES.cough[0].fallback }],
    arf: [breath(0, 0.62, 1.4), breath(0.69, 0.48, 1.55), ...heartbeats([0.08, 0.52], 0.10)],
    ras: rubs([0, 0.22, 0.44], 0.13, 1550),
    swe: [breath(0, 0.41, 1.25), ...rubs([0.55, 0.78], 0.06, 1050)],
    les: [...rubs([0, 0.16, 0.36, 0.57], 0.105, 950), ...heartbeats([0.36], 0.085)],
    nec: [...heartbeats([0, 0.71], 0.16, 72), ...rubs([0.12, 0.55], 0.055, 430)],
    hem: heartbeats([0, 0.36, 0.83], 0.19, 77),
    fev: [...heartbeats([0, 0.43, 0.86], 0.15, 100), breath(0.25, 0.32, 1.25)],
    hea: [...heartbeats([0, 0.54], 0.20, 104), ...rubs([0.05], 0.032, 660)],
    ins: [breath(0, 0.35, 0.93), ...rubs([0.17, 0.48, 0.93], 0.085, 1250)],
    psy: [...heartbeats([0, 0.29, 0.88], 0.14, 110), breath(0.31, 0.31, 1.36)],
    com: [breath(0, 0.26, 0.82), ...heartbeats([0.16, 1.05], 0.11, 72)],
    mus: [breath(0, 0.46, 1.15), ...heartbeats([0.1], 0.12, 98)],
    joi: [...rubs([0, 0.09, 0.23], 0.09, 580), breath(0.26, 0.37, 1.2)],
    par: [breath(0, 0.32, 0.88), ...heartbeats([0.12, 0.92], 0.12, 81)],
    tof: [...heartbeats([0, 0.28, 0.83], 0.20, 76), breath(0.65, 0.29, 1.32)],
    ane: [...heartbeats([0, 0.47], 0.095, 72), breath(0.16, 0.35, 0.97)],
    imm: [breath(0, 0.30, 1.04), ...heartbeats([0.28, 0.87], 0.115, 84)]
  };
  const SYMPTOM_ALIASES = {cough:'cou',cough2:'cou',sneeze:'sne',fever:'fev',throat:'cou',fatigue:'mus',lung:'pne',breathless:'pne',hypoxemia:'pne',resp_failure:'pne',terminal:'pne',cardiac:'hem',critical:'arf',organ_failure:'tof',shock:'ane',clotting:'hem'};
  const EVOLUTION_CUES = {
    whisper: [
      breath(0, .25, 1.23),
      ...rubs([.09, .28, .52], .14, 1800),
      {shape:'noise', filter:['bandpass', 2850, 1.6], level:.09, attack:.12, duration:.36, delay:.66}
    ],
    possession: [
      {shape:'sawtooth',pitch:64,endPitch:260,filter:['lowpass',470,.8],level:.15,attack:.26,duration:.64},
      ...heartbeats([.62, .96], .26, 115),
      {shape:'triangle',pitch:118,endPitch:47,level:.19,attack:.02,duration:.86,delay:.62}
    ],
    air:[{shape:'noise',filter:['bandpass',1450,0.8],level:0.16,attack:0.015,duration:0.23},{shape:'triangle',pitch:350,endPitch:780,level:0.10,duration:0.24,delay:0.04}],
    water:[{shape:'sine',pitch:720,endPitch:520,level:0.10,duration:0.11},{shape:'sine',pitch:930,endPitch:760,level:0.09,duration:0.13,delay:0.11},{shape:'sine',pitch:1180,endPitch:950,level:0.08,duration:0.16,delay:0.22}],
    livestock:[{shape:'triangle',pitch:110,endPitch:78,filter:['lowpass',260,0.7],level:0.14,duration:0.15},{shape:'triangle',pitch:145,endPitch:96,filter:['lowpass',320,0.7],level:0.12,duration:0.16,delay:0.14}],
    rodent:[{shape:'noise',filter:['bandpass',620,1.2],level:0.11,duration:0.09},{shape:'triangle',pitch:250,endPitch:180,level:0.09,duration:0.13,delay:0.08}],
    insect:[{shape:'sawtooth',pitch:1450,endPitch:2050,filter:['bandpass',1900,1.2],level:0.07,duration:0.22},{shape:'sine',pitch:1100,endPitch:700,level:0.07,duration:0.17,delay:0.16}],
    blood:heartbeats([0,0.24],0.11,76),
    ability:[{shape:'triangle',pitch:280,endPitch:440,level:0.09,duration:0.16},{shape:'sine',pitch:680,endPitch:1180,level:0.08,duration:0.23,delay:0.08},{pitch:1380,endPitch:1120,level:0.045,duration:0.19,delay:0.16}],
    demon:[{shape:'triangle',pitch:146,endPitch:102,level:0.12,duration:0.38},{shape:'sawtooth',pitch:233,endPitch:196,filter:['lowpass',420,0.8],level:0.07,duration:0.48,delay:0.1},{shape:'sine',pitch:311,endPitch:294,level:0.045,duration:0.52,delay:0.19}]
  };

  // Each phrase has its own contour and timing. Layered chords arrive on
  // the visual impact rather than running an ambient loop.
  function phrase(shape, pitches, beats, duration, level=.09) {
    return pitches.map((pitch,i)=>({shape,pitch,endPitch:pitch*.91,delay:beats[i],
      duration,level,attack:Math.min(.08,duration/4),filter:['lowpass',1800,.8]}));
  }
  Object.assign(EVOLUTION_CUES, {
    flinch: [breath(0,.34,1.42),...phrase('sine',[695,460],[.13,.38],.19)],
    haunt: phrase('triangle',[311,329,294,277],[0,.21,.58,.91],.46),
    nightmare: [...phrase('sawtooth',[82,87,123],[0,.22,.55],.76,.055),...phrase('sine',[620,466],[.38,.84],.6)],
    ache: [...heartbeats([.08],.15,93),breath(.35,.28,.94)],
    stagger: [...rubs([0,.37,.83],.17,390),...heartbeats([.54],.16,78)],
    collapse: [...phrase('triangle',[147,98,55],[0,.31,.66],.52),breath(.75,.32,.81)],
    simmer: phrase('triangle',[111,117,124],[0,.27,.51],.21,.16),
    surge: [...rubs([.1,.43],.18,520),...phrase('sawtooth',[99,142,175],[0,.21,.39],.27,.09)],
    rupture: [...phrase('sine',[160,47,61],[.08,.66,.87],.46,.22),...rubs([.66,.73,.82],.23,740)],
    gaze: phrase('sine',[488,732],[0,.32],.56),
    bind: phrase('triangle',[196,294,392,196],[0,.21,.45,.73],.38),
    veil: [breath(0,.31,.88),...phrase('sine',[523,349],[.21,.52],.46)],
    erase: phrase('triangle',[587,554,415],[0,.24,.51],.42),
    sigil: phrase('triangle',[165,247,330,493],[0,.16,.36,.66],.53),
    frost: phrase('sine',[1200,1650,1460],[0,.18,.48],.26,.065),
    heat: [...rubs([0,.17,.31],.13,620),...phrase('triangle',[166,189],[.2,.51],.3)],
    shield: phrase('triangle',[245,368,490],[0,.12,.32],.34),
    weave: phrase('sine',[290,435,327,490],[0,.14,.28,.44],.27),
    gather: phrase('triangle',[275,327,412],[0,.19,.36],.24),
    travel: [...rubs([0,.21,.46,.65],.15,470)]
  });
  const cueAliases={soar:'air',drift:'air',tide:'water',scurry:'rodent',hover:'insect',pulse:'blood'};

  const musicVoices = new Set();
  const symptomVoices = new Set();
  const symptomVolumes = new Map();
  let context, master, musicBus, effectBus, noise;
  let samples = {};
  let muted = false, musicEnabled = false, masterOpen = false, pageActive = true;
  let resumePending = null, pendingCue = null;
  let resumeStartedAt = 0, contextWasRunning = false;
  let musicTimer = null, clockCheck = null, step = 0, nextStepAt = 0;
  let recoveryEpoch = 0, recovering = false, needsOutputRefresh = false, rebuildOnGesture = false;
  let autoRebuiltThisReturn = false;
  let lastSymptomAt = -Infinity;
  let symptomEndsAt = -Infinity, lastSymptomNotes = null;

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
      if (spec.rate) source.playbackRate.value = spec.rate;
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
    if (activeVoices === symptomVoices) symptomVolumes.set(source, volume.gain);
    source.onended = function () {
      if (activeVoices) activeVoices.delete(source);
      symptomVolumes.delete(source);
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

      noise = nextContext.createBuffer(1, Math.ceil(nextContext.sampleRate * 1.2), nextContext.sampleRate);
      const noiseSamples = noise.getChannelData(0);
      for (let i = 0; i < noiseSamples.length; i++) noiseSamples[i] = Math.random() * 2 - 1;
      nextContext.addEventListener('statechange', function () {
        if (context === nextContext) syncAudio();
      });
      context = nextContext;
      Object.keys(sampleData).forEach(function (name) {
        sampleData[name].then(function (data) {
          // decodeAudioData may detach its input. Keep the downloaded bytes for a replacement context.
          if (data && context === nextContext) return nextContext.decodeAudioData(data.slice(0));
        }).then(function (sample) {
          if (sample && context === nextContext) samples[name] = sample;
        }).catch(function () {
          // 录音无法加载时，保留合成音作为反馈。
        });
      });
    } catch (error) {
      nextContext.close().catch(function () {});
      throw error;
    }
  }

  function discardContext() {
    const previous = context;
    cancelRecovery();
    disconnectMusic();
    stopSymptoms();
    master.disconnect();
    context = master = musicBus = effectBus = noise = null;
    samples = {};
    resumePending = pendingCue = null;
    contextWasRunning = false;
    needsOutputRefresh = rebuildOnGesture = false;
    lastSymptomAt = symptomEndsAt = -Infinity;
    lastSymptomNotes = null;
    if (previous.state !== 'closed') previous.close().catch(function () {});
  }

  function unlock(fromGesture = true) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || !audible()) return Promise.resolve(false);
    try {
      let replaced = false;
      if (context) {
        const stalled = fromGesture && contextWasRunning && resumePending && context.state !== 'running'
          && performance.now() - resumeStartedAt >= RECOVERY_DELAY_MS;
        // A real touch can replace a broken return immediately; do not lose its activation
        // by waiting for the old resume/suspend promise or the watchdog first.
        if (context.state === 'closed' || stalled || (fromGesture && (rebuildOnGesture || needsOutputRefresh))) {
          discardContext();
          replaced = true;
        }
      }
      if (!context) {
        replaced = replaced || rebuildOnGesture;
        createContext(AudioContext);
        needsOutputRefresh = rebuildOnGesture = false;
      }
      if (context.state === 'running') {
        syncAudio();
        if (replaced) watchRecovery(false);
        return Promise.resolve(true);
      }
      if (!fromGesture && resumePending) return resumePending;
      // A fresh user gesture can unlock a context whose earlier resume is still pending.
      if (!recovering) watchRecovery(false);
      const attempt = resumeContext(false);
      return attempt;
    } catch (error) {
      return Promise.resolve(false);
    }
  }

  function cancelRecovery() {
    recoveryEpoch++;
    if (clockCheck !== null) window.clearTimeout(clockCheck);
    clockCheck = null;
    recovering = false;
  }

  function resumeContext(resetOutput) {
    const target = context;
    const epoch = recoveryEpoch;
    const current = function () { return context === target && recoveryEpoch === epoch && audible(); };
    if (!resumePending) resumeStartedAt = performance.now();
    // WebKit can return as "running" with a disconnected output. A single suspend/resume
    // cycle after a genuine background visit also covers its "interrupted" state.
    const resumed = resetOutput && typeof target.suspend === 'function'
      ? target.suspend().then(function () { return current() ? target.resume() : false; })
      : target.resume();
    const attempt = Promise.resolve(resumed).then(function () {
      if (!current()) return false;
      if (resumePending === attempt) {
        resumePending = null;
        syncAudio();
      }
      return target.state === 'running';
    }, function () {
      if (current() && resumePending === attempt) {
        resumePending = null;
        pendingCue = null;
      }
      return false;
    });
    resumePending = attempt;
    return attempt;
  }

  function watchRecovery(allowRebuild) {
    if (!context || !audible() || clockCheck !== null) return;
    recovering = true;
    const target = context;
    const epoch = recoveryEpoch;
    const time = target.currentTime;
    // Start before invoking resume: on iOS its promise can remain pending forever.
    clockCheck = window.setTimeout(function () {
      if (context !== target || recoveryEpoch !== epoch || !audible()) return;
      clockCheck = null;
      recovering = false;
      if (target.state === 'running' && target.currentTime > time) {
        needsOutputRefresh = rebuildOnGesture = false;
        resumePending = null;
        syncAudio();
        return;
      }
      rebuildOnGesture = true;
      if (allowRebuild && !autoRebuiltThisReturn) {
        autoRebuiltThisReturn = true;
        discardContext();
        unlock(false);
        // Only one automatic replacement per return; policy-blocked audio waits for
        // a real interaction instead of repeatedly creating more AudioContexts.
        rebuildOnGesture = true;
        watchRecovery(false);
      }
    }, RECOVERY_DELAY_MS);
  }

  function stopSymptoms() {
    symptomVolumes.forEach(function (gain, source) {
      fade(gain, 0.0001, 0.022);
      source.stop(context.currentTime + 0.025);
    });
    symptomVolumes.clear();
    symptomVoices.clear();
    symptomEndsAt = -Infinity;
    lastSymptomNotes = null;
  }

  function resolveNotes(notes) {
    return notes.flatMap(function (spec) {
      if (!spec.sample) return [spec];
      const sample = samples[spec.sample];
      if (sample) {
        const duration = sample.duration / (spec.rate || 1);
        return [{ buffer: sample, rate: spec.rate, level: spec.level, delay: spec.delay,
          attack: 0.005, hold: Math.max(0, duration - 0.025), duration: duration }];
      }
      return spec.fallback.map(function (fallback) {
        return Object.assign({}, fallback, { delay: (spec.delay || 0) + (fallback.delay || 0) });
      });
    });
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
    const isSymptom = symptom || notes === CUES.cough;
    if (isSymptom && !manual && now - lastSymptomAt < 0.45) return;
    if (isSymptom && notes === lastSymptomNotes && now < symptomEndsAt) return;
    const resolved = resolveNotes(notes);
    if (isSymptom) {
      // 换症状时淡出上一段；连续点击同一卡片不会叠成噪声。
      stopSymptoms();
      lastSymptomAt = now;
      lastSymptomNotes = notes;
      symptomEndsAt = now + 0.006 + Math.max.apply(null, resolved.map(function (spec) {
        return (spec.delay || 0) + spec.duration;
      }));
    }
    resolved.forEach(function (spec) { voice(effectBus, now + 0.006, spec, isSymptom ? symptomVoices : null); });
  }

  function leavePage() {
    cancelRecovery();
    autoRebuiltThisReturn = false;
    needsOutputRefresh = needsOutputRefresh || contextWasRunning;
    resumePending = pendingCue = null;
    if (context) stopSymptoms();
    syncAudio();
  }

  function returnToPage() {
    if (!context || !audible()) return;
    if (recovering) return;
    if (!needsOutputRefresh && !rebuildOnGesture && context.state === 'running') {
      syncAudio();
      return;
    }
    rebuildOnGesture = true;
    watchRecovery(contextWasRunning);
    if (needsOutputRefresh && context.state !== 'closed') {
      needsOutputRefresh = false;
      try { resumeContext(true); } catch (error) { /* watchdog / next gesture retries */ }
    } else {
      unlock(false);
    }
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
    playEvolution: function (kind) { playCue(EVOLUTION_CUES[kind]||EVOLUTION_CUES[cueAliases[kind]]||CUES.evolve, true, true); },
    playSymptom: function (nodeId, manual) { var cue=nodeId.indexOf('dm_')===0?EVOLUTION_CUES.demon:SYMPTOM_CUES[nodeId]||SYMPTOM_CUES[SYMPTOM_ALIASES[nodeId.replace(/^cv_/, '')]]||SYMPTOM_CUES.imm;playCue(cue,true,manual); },
    setMuted: function (value) {
      muted = Boolean(value);
      if (muted) {
        cancelRecovery();
        resumePending = null;
        pendingCue = null;
        if (context) stopSymptoms();
      }
      syncAudio();
    },
    isMuted: function () { return muted; },
    needsRecovery: function () {
      return !muted && (rebuildOnGesture || Boolean(context) && (needsOutputRefresh || context.state !== 'running'));
    },
    setMusic: function (value) {
      musicEnabled = Boolean(value);
      syncAudio();
    }
  };
})();
