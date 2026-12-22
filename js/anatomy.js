export function muscleMapSVG(primary = [], secondary = []) {
  const p = new Set(primary || []);
  const sSet = new Set(secondary || []);
  // Anatomical visual: engaged muscles in red, others neutral (Gymvisual-like highlight)
  const color = (name) => p.has(name) ? '#e63b2e' : sSet.has(name) ? '#f3a7a2' : '#e7eaee';
  const stroke = (name) => (p.has(name) || sSet.has(name)) ? '#c43a2f' : '#cfd5dd';
  const op = (name) => (p.has(name) || sSet.has(name)) ? '1' : '0.78';
  const m = (name, d) => `<path d="${d}" fill="${color(name)}" stroke="${stroke(name)}" stroke-width="0.8" opacity="${op(name)}"><title>${name}</title></path>`;
  const skin = '#f1f3f5';
  const skinS = '#cfd5dd';

  const front = `
  <g transform="translate(10,12)">
    <text x="50" y="6" text-anchor="middle" font-size="7.5" fill="#6b7280" font-family="sans-serif" font-weight="600">FRONT</text>
    <!-- head -->
    <ellipse cx="50" cy="24" rx="9" ry="10" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
    <!-- neck -->
    ${m('neck','M45 33 L55 33 L56 42 L44 42 Z')}
    <!-- traps (upper) -->
    ${m('traps','M44 42 L36 48 L44 46 Z M56 42 L64 48 L56 46 Z')}
    <!-- deltoids -->
    ${m('shoulders','M36 48 C29 50 25 56 24 64 L31 66 L38 54 Z')}
    ${m('shoulders','M64 48 C71 50 75 56 76 64 L69 66 L62 54 Z')}
    <!-- chest -->
    ${m('chest','M38 54 L50 58 L62 54 L62 69 L50 74 L38 69 Z')}
    <!-- biceps -->
    ${m('biceps','M24 64 L31 66 L33 86 L25 88 C22 80 22 72 24 64 Z')}
    ${m('biceps','M76 64 L69 66 L67 86 L75 88 C78 80 78 72 76 64 Z')}
    <!-- forearms -->
    ${m('forearms','M25 88 L33 86 L31 112 L23 110 Z')}
    ${m('forearms','M75 88 L67 86 L69 112 L77 110 Z')}
    <!-- hands -->
    <path d="M23 110 L31 112 L30 120 L22 118 Z M77 110 L69 112 L70 120 L78 118 Z" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
    <!-- abs -->
    ${m('abdominals','M40 74 L50 76 L60 74 L59 104 L50 106 L41 104 Z')}
    <!-- obliques -->
    ${m('abdominals','M38 69 L40 74 L41 104 L36 96 Z')}
    ${m('abdominals','M62 69 L60 74 L59 104 L64 96 Z')}
    <!-- hip flexor / abductors -->
    ${m('abductors','M33 96 L41 104 L40 120 L32 116 Z')}
    ${m('abductors','M67 96 L59 104 L60 120 L68 116 Z')}
    <!-- adductors -->
    ${m('adductors','M41 104 L50 108 L59 104 L57 126 L50 130 L43 126 Z')}
    <!-- quads -->
    ${m('quadriceps','M34 120 L50 130 L48 166 L36 166 Z')}
    ${m('quadriceps','M66 120 L50 130 L52 166 L64 166 Z')}
    <!-- knees -->
    <path d="M36 166 L48 166 L48 174 L36 174 Z M52 166 L64 166 L64 174 L52 174 Z" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
    <!-- calves/shins (front shows tibialis area but dataset uses calves) -->
    ${m('calves','M36 174 L48 174 L46 202 L38 202 Z')}
    ${m('calves','M64 174 L52 174 L54 202 L62 202 Z')}
    <!-- feet -->
    <path d="M36 202 L48 202 L50 212 L34 212 Z M52 202 L64 202 L66 212 L50 212 Z" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
  </g>`;

  const back = `
  <g transform="translate(140,12)">
    <text x="50" y="6" text-anchor="middle" font-size="7.5" fill="#6b7280" font-family="sans-serif" font-weight="600">BACK</text>
    <ellipse cx="50" cy="24" rx="9" ry="10" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
    ${m('neck','M45 33 L55 33 L56 42 L44 42 Z')}
    <!-- traps -->
    ${m('traps','M44 42 L56 42 L60 54 L50 60 L40 54 Z')}
    <!-- rear delts -->
    ${m('shoulders','M36 48 C29 50 25 56 24 64 L31 66 L40 54 Z')}
    ${m('shoulders','M64 48 C71 50 75 56 76 64 L69 66 L60 54 Z')}
    <!-- triceps -->
    ${m('triceps','M24 64 L31 66 L33 88 L25 90 C22 82 22 72 24 64 Z')}
    ${m('triceps','M76 64 L69 66 L67 88 L75 90 C78 82 78 72 76 64 Z')}
    <!-- forearms -->
    ${m('forearms','M25 90 L33 88 L31 112 L23 110 Z')}
    ${m('forearms','M75 90 L67 88 L69 112 L77 110 Z')}
    <path d="M23 110 L31 112 L30 120 L22 118 Z M77 110 L69 112 L70 120 L78 118 Z" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
    <!-- middle back / rhomboids -->
    ${m('middle back','M40 54 L50 60 L60 54 L58 76 L50 80 L42 76 Z')}
    <!-- lats -->
    ${m('lats','M31 66 L42 76 L43 98 L34 96 Z')}
    ${m('lats','M69 66 L58 76 L57 98 L66 96 Z')}
    <!-- lower back -->
    ${m('lower back','M43 80 L57 80 L57 102 L43 102 Z')}
    <!-- glutes -->
    ${m('glutes','M36 102 L50 106 L50 126 L35 122 Z')}
    ${m('glutes','M64 102 L50 106 L50 126 L65 122 Z')}
    <!-- hamstrings -->
    ${m('hamstrings','M35 126 L50 126 L48 166 L36 166 Z')}
    ${m('hamstrings','M65 126 L50 126 L52 166 L64 166 Z')}
    <path d="M36 166 L48 166 L48 174 L36 174 Z M52 166 L64 166 L64 174 L52 174 Z" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
    <!-- calves -->
    ${m('calves','M36 174 L48 174 L46 202 L38 202 Z')}
    ${m('calves','M64 174 L52 174 L54 202 L62 202 Z')}
    <path d="M36 202 L48 202 L50 212 L34 212 Z M52 202 L64 202 L66 212 L50 212 Z" fill="${skin}" stroke="${skinS}" stroke-width="0.8"/>
  </g>`;

  return `<svg viewBox="0 0 280 235" xmlns="http://www.w3.org/2000/svg" class="muscle-map" role="img" aria-label="Muscle map">
    <rect x="0" y="0" width="280" height="235" rx="12" fill="#f7f8fa"/>
    ${front}
    ${back}
  </svg>`;
}

export function muscleLegendHTML(primary=[], secondary=[], t, muscleLabel) {
  const items = [];
  for (const m of primary) items.push(`<div class="muscle-legend-item"><span class="dot primary"></span><span>${muscleLabel(m)} <span class="muted small">(${t('exercises.primary').toLowerCase()})</span></span></div>`);
  for (const m of secondary) items.push(`<div class="muscle-legend-item"><span class="dot secondary"></span><span>${muscleLabel(m)} <span class="muted small">(${t('exercises.secondary').toLowerCase()})</span></span></div>`);
  if (!items.length) return `<span class="muted small">-</span>`;
  return `<div class="muscle-map-labels">${items.join('')}</div>`;
}
