// Choreography is selected from the trait record so sound and movement agree,
// including traits (such as Possession) outside the symptoms tab.
(function (root) {
  const scenes = {
    cou: 'cough', cv_cough2: 'cough', fev: 'fever', cv_fever: 'fever',
    Whispers: 'whisper', Possession: 'possession',
    'Enhanced Possession': 'possession', 'Supreme Possession': 'possession'
  };
  const families = {
    flinch: ['Fear','Feeding On Fear'], haunt: ['Flash Image','Phantoms','Hoarding Horror'],
    nightmare: ['Gluttony of Terror','Night-Terrors','Hell','Altered Reality','Mindless Terror'],
    ache: ['Pain','Sensitive','Headache','Painful Nostalgia'],
    stagger: ['Impaired Movement','Clot','Impalement','Suffocate'],
    collapse: ['Heart Break','Suicidal','Despair'],
    simmer: ['Hatred','Hateful Brooding','Hot Temper','Malice'],
    surge: ['Adrenaline Rage','Murderous','Malicious Cunning'],
    rupture: ['Ghoul','Bladed Arm','Enemy Priority','Explosive Rage'],
    gaze: ['Shrewd Gaze','Farsighted','Visionary Grasp','Demonic Influence'],
    bind: ['Additive Focus','Multiplicative Focus','Exponential Focus','Total Control'],
    soar: ['Head In The Clouds','Aviator','cv_air_routes'],
    tide: ['Seafaring','Naval Mind','cv_sea_routes'],
    veil: ['Increased Host Understanding','Moderate Host Understanding','Total Host Understanding'],
    erase: ['Alter Memory','Selective Ambiguity','Selective Amnesia'],
    sigil: ['Sins','Sins II','Sins III'],
    cramp: ['nau','vom','dia','dys','hem','mus','joi','cv_clotting','cv_cardiac'],
    scratch: ['ras','les','nec'], sway: ['ins','psy','com','par','tof','ane','imm','cv_fatigue','cv_critical','cv_terminal','cv_shock','cv_organ_failure'],
    pant: ['pne','arf','cv_lung','cv_breathless','cv_hypoxemia','cv_resp_failure','cv_throat'],
    sneeze: ['sne'], fever: ['hea','swe'],
    drift: ['cv_pre','cv_pre2','cv_pre3','cv_aerosol2','cv_aerosol3','cv_silent'],
    travel: ['cv_commute','cv_land_routes','cv_sparse'],
    gather: ['cv_indoor','cv_household','cv_household2','cv_gathering']
  };
  for (const [pose,keys] of Object.entries(families)) for (const key of keys) scenes[key]=pose;
  const routes = {air:'drift',water:'tide',livestock:'herd',rodent:'scurry',insect:'hover',blood:'pulse'};
  function forNode(node) {
    const named = scenes[node.originalName || node.id];
    if (named) return named;
    if (node.pathway) return routes[node.pathway];
    if (node.cat==='abi') {
      if (/^cold/.test(node.id)) return 'frost';
      if (/^(heat|arid|env)/.test(node.id)) return 'heat';
      if (/^(drug|hard|immune|cv_escape)/.test(node.id)) return 'shield';
      return 'weave';
    }
  }
  // Short environmental scenes use silhouettes at map scale.
  const emblems = {
    drift:'M8 35h38q12 0 10-8t-14 2M18 45h43q13 0 9 9t-12-1M10 54h23',
    tide:'M6 48q10-13 20 0t20 0 20 0M10 59q10-12 20 0t20 0 20 0M23 38h36l-8 8H30zM38 37V17l14 17H38',
    soar:'m9 48 24-9 7-22 5 1-1 18 20-5 6 2-26 12-7 17-4-1 2-15-13 4z',
    herd:'M12 44q-5-7 1-13l7 3q13-5 27-1l8 6 8-1 5-8-1 14-9 5-7-2-2 14h-5l-1-14H29l-4 14h-5l2-18z',
    travel:'M11 49h57M19 43V29h30l13 9v8H19zM27 47a4 4 0 1 0 .1 0m25 0a4 4 0 1 0 .1 0',
    scurry:'M6 54q14 9 19-3 6-17 23-12l5-7q8-4 8 6l8 9-10 5H33m3-1-5 7m22-8 6 5',
    hover:'M24 28q-2-14 13 4l5 11q5-24 18-18 6 7-18 19m-13 5 20-13m-13 7-7 12m11-14 12 3',
    pulse:'M12 49h14l6-13 6 24 7-16h22M40 12q-16 18 0 21 15-2 0-21z',
    gather:'m7 39 15-14 16 14m-27-3v20h22V36m6 6 14-13 16 13m-26-3v20h21V39',
    frost:'M40 17v51M18 29l44 27M18 56l44-27M32 22l8 8 8-8m-27 25 8 1-1 9m23-8 8-1-1 9',
    heat:'M19 59q-7-9 1-18t0-17m18 35q-7-9 1-18t0-17m18 35q-7-9 1-18t0-17',
    shield:'M40 16 62 24v14q0 18-22 30-22-12-22-30V24zM28 42l8 8 16-17',
    weave:'M23 15c0 25 34 27 34 54m0-54c0 25-34 27-34 54M25 24h30M31 32h18M30 54h20M25 63h30'
  };
  const omens = {
    flinch:'M15 17v9m-8-7 5 8',haunt:'M9 46q-3-28 9-28t7 29l-8-5zM51 29q3-16 11-14t8 24l-9-3z',
    nightmare:'M3 32q36-39 74 0Q40 60 3 32Zm27-1a10 10 0 1 0 20 0 10 10 0 1 0-20 0',
    ache:'m60 27-6 8 6 1-6 8',stagger:'m55 26-9 14 9-1-8 14M15 60l-6 3',collapse:'M4 64h15l7-7 6 12 5-6h38',
    simmer:'m52 29 9-5-1 8 9-1',surge:'m9 45 16-6m-17 15 13-5',rupture:'m3 61 18-7 5 5 13-10 9 8 7-3 22 8m-34-7-6 12',
    gaze:'M10 27q29-22 60 0-30 21-60 0Zm24 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0',
    bind:'M8 24q16 21 31 11t30 14M12 51q14-16 27-7t27-20',
    veil:'M10 15q32 14 60 0l-7 41-23 12-24-14z',erase:'M8 32q18-14 35 0t29-1m-52 12q8-7 15-2m13 8 13-2',
    sigil:'M40 10 65 56H15zM40 66 15 24h50z'
  };
  const gloves = {
    cough: 'M40 34 Q52 44 53 39 L48 26',
    fever: 'M40 34 Q57 40 54 29 L46 17',
    whisper: 'M40 34 Q48 44 49 37 L45 24',
    possession: 'M40 34 Q52 34 57 29 L65 27'
  };
  const spirit = '<g class="spirit"><path d="M8 12 Q17 17 20 7 L22 16 Q31 26 19 31 Q12 36 4 28 Q10 30 10 24 Q5 17 8 12Z" fill="#463257" stroke="#c09bcf" stroke-width="1.4"/><path d="m12 20 4 2m2-1 3-3" stroke="#fff1ec" stroke-width="2"/></g>';
  function art(pose) {
    if (emblems[pose]) return `<svg class="trait-actor emblem" viewBox="0 0 80 84" aria-hidden="true"><g class="emblem-mark" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${emblems[pose]}"/></g></svg>`;
    const gestures = {
      brace:'M40 34q14 10 13-1l-7-10', clutch:'M40 34q13 15 6 14l-14-8',
      fist:'M40 34q9 13 13 10l-1-9', reach:'M40 34q12 4 15-2l9-7'
    };
    const arm = gloves[pose] || (/flinch|haunt|nightmare|veil|sneeze|scratch/.test(pose) ? gestures.brace :
      /simmer|surge|rupture/.test(pose) ? gestures.fist :
      /gaze|bind|sigil|erase/.test(pose) ? gestures.reach : gestures.clutch);
    const occult = pose === 'whisper' || pose === 'possession' || !!omens[pose];
    const sleeve = occult ? '#6d648c' : '#488384';
    return `<svg viewBox="0 0 80 84" aria-hidden="true" class="trait-actor">
      <ellipse cx="40" cy="78" rx="18" ry="3" fill="#0b101a" opacity=".63"/>
      <g class="actor-body" stroke-linejoin="round" stroke-linecap="round">
        <path d="m32 49-3 12-3 13 6 1 8-19 4 19h7l-3-23Z" fill="#424858" stroke="#242430" stroke-width="2"/>
        <path d="m25 73-3 4q0 2 11 0v-4m10 0 1 5h11q1-3-6-5" fill="#211e2a" stroke="#8b8588"/>
        <g class="actor-torso">
          <path d="m35 31-6 4-5 14 3 2 8-13" fill="${sleeve}" stroke="#263c44" stroke-width="2"/>
          <path d="m27 48-3 1-1 6q3 4 5-2l1-3" fill="#e3a98b"/>
          <path d="M33 29 Q40 26 45 31 L47 50 Q39 54 29 50 L30 38Z" fill="${sleeve}" stroke="#263c44" stroke-width="2"/>
          <path d="m33 46 11 2m-12 1 7 1" fill="none" stroke="#9dc3bc" opacity=".55"/>
          <path d="m37 25-1 5q5 4 8 0l-1-6" fill="#c68c78"/>
          <g class="actor-head"><path d="M33 17 Q32 7 44 8 Q51 10 50 18 L52 22 L49 23 Q48 30 41 28 Q35 26 33 17Z" fill="#efbb98" stroke="#694850" stroke-width="1.4"/>
          <path d="M33 23 Q25 12 35 7 Q44 2 51 11 L49 15 Q43 15 41 11 Q40 17 36 18 L35 23Z" fill="#352f38" stroke="#62505a"/>
          <path d="m44 18 4 1m-3 6 3-1" fill="none" stroke="#633f44" stroke-width="1.5"/>
          <path class="actor-eye" d="m44 18 4 1" stroke="#fff5aa" stroke-width="2.5"/></g>
          <g class="actor-arm"><path d="${arm}" fill="none" stroke="#293d48" stroke-width="6.5"/>
          <path d="${arm}" fill="none" stroke="#edb395" stroke-width="4.4"/>
          <path d="m39 33 6 4" stroke="${sleeve}" stroke-width="8"/></g>
        </g>
      </g>
      ${pose === 'whisper' || pose === 'possession' ? spirit : ''}
      ${omens[pose] ? `<path class="omen" d="${omens[pose]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      ${pose === 'cough' ? '<path class="breath-lines" d="m57 24 5-2m-5 6 8 1" stroke="#d7e8dd" stroke-width="2" stroke-linecap="round"/>' : ''}
      ${pose === 'whisper' ? '<path class="whisper-lines" d="M20 24q4-4 8-2m-9 6q7-3 12-1" stroke="#cfb2dd" fill="none" stroke-linecap="round"/>' : ''}
    </svg>`;
  }
  root.EvolutionScenes = { forNode, art };
})(window);
