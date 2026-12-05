// Choreography is selected from the trait record so sound and movement agree,
// including traits (such as Possession) outside the symptoms tab.
(function (root) {
  const scenes = {
    cou: 'cough', cv_cough2: 'cough', fev: 'fever', cv_fever: 'fever',
    Whispers: 'whisper', Possession: 'possession',
    'Enhanced Possession': 'possession', 'Supreme Possession': 'possession'
  };
  const gloves = {
    cough: 'M40 34 Q52 44 53 39 L48 26',
    fever: 'M40 34 Q57 40 54 29 L46 17',
    whisper: 'M40 34 Q48 44 49 37 L45 24',
    possession: 'M40 34 Q52 34 57 29 L65 27'
  };
  const spirit = '<g class="spirit"><path d="M8 12 Q17 17 20 7 L22 16 Q31 26 19 31 Q12 36 4 28 Q10 30 10 24 Q5 17 8 12Z" fill="#463257" stroke="#c09bcf" stroke-width="1.4"/><path d="m12 20 4 2m2-1 3-3" stroke="#fff1ec" stroke-width="2"/></g>';
  function art(pose) {
    const occult = pose === 'whisper' || pose === 'possession';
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
          <g class="actor-arm"><path d="${gloves[pose]}" fill="none" stroke="#293d48" stroke-width="6.5"/>
          <path d="${gloves[pose]}" fill="none" stroke="#edb395" stroke-width="4.4"/>
          <path d="m39 33 6 4" stroke="${sleeve}" stroke-width="8"/></g>
        </g>
      </g>
      ${occult ? spirit : ''}
      ${pose === 'cough' ? '<path class="breath-lines" d="m57 24 5-2m-5 6 8 1" stroke="#d7e8dd" stroke-width="2" stroke-linecap="round"/>' : ''}
      ${pose === 'whisper' ? '<path class="whisper-lines" d="M20 24q4-4 8-2m-9 6q7-3 12-1" stroke="#cfb2dd" fill="none" stroke-linecap="round"/>' : ''}
    </svg>`;
  }
  root.EvolutionScenes = { forNode: node => scenes[node.originalName || node.id], art };
})(window);
