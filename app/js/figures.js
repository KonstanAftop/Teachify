// Graphs and shapes: drawing them, and the dialog that adds them.
function graph(b) {
  const a = Number(b.a),
    c = Number(b.c),
    d = Number(b.b);
  const clip = 'clip' + String(b.id).replace(/[^\w-]/g, '');
  let grid = '',
    path = '';
  for (let i = 0; i <= 400; i += 25) grid += `<path d="M ${i} 0 V 400 M 0 ${i} H 400" class="g-grid"/>`;
  for (let i = 0; i <= 400; i++) {
    let x = (i - 200) / 25,
      y = b.form === 'linear' ? a * x + d : b.form === 'quadratic' ? a * x * x + d * x + c : a * Math.sin(x) + d;
    let py = 200 - y * 25;
    path += `${i ? 'L' : 'M'}${i},${py} `;
  }
  return `<svg viewBox="0 0 440 440" width="400" role="img" aria-label="Graph of the equation"><defs><clipPath id="${clip}"><rect width="400" height="400"/></clipPath></defs><g class="graph" transform="translate(20 20)">${grid}<path d="M0 200 H400 M200 0 V400" class="g-axis"/><g clip-path="url(#${clip})"><path d="${path}" fill="none" class="g-curve" stroke-width="3"/></g><text x="385" y="218" font-size="12">x</text><text x="210" y="12" font-size="12">y</text><text x="205" y="215" font-size="10">0</text><text x="323" y="215" font-size="10">5</text><text x="70" y="215" font-size="10">−5</text></g></svg>`;
}
function shape(b) {
  let svg = {
    square: '<rect x="85" y="35" width="180" height="180"/>',
    triangle: '<path d="M175 25 L295 220 H55 Z"/>',
    circle: '<circle cx="175" cy="125" r="95"/>',
    cube: '<path d="M65 85 L175 30 L285 85 L285 195 L175 250 L65 195 Z M65 85 L175 140 L285 85 M175 140 V250"/><path d="M175 30 V140" stroke-dasharray="5 5"/>',
    sphere:
      '<circle cx="175" cy="135" r="105"/><ellipse cx="175" cy="135" rx="105" ry="32"/><ellipse cx="175" cy="135" rx="42" ry="105"/>',
    cylinder: '<path d="M75 65 V220 C75 265 275 265 275 220 V65"/><ellipse cx="175" cy="65" rx="100" ry="35"/>',
  }[b.form];
  return `<svg viewBox="0 0 350 290" width="350" role="img" aria-label="${escapeHtml(b.label)}"><g class="shape" stroke-width="2.5">${svg}</g></svg>`;
}
let visualKind = 'graph';
function openVisual(type) {
  visualKind = type;
  $('visualTitle').textContent = type === 'graph' ? 'Graph' : 'Shape';
  let opts =
    type === 'graph'
      ? [
          ['linear', 'y = ax + b'],
          ['quadratic', 'y = ax² + bx + c'],
          ['sine', 'y = a sin(x) + b'],
        ]
      : [
          ['square', 'Square'],
          ['triangle', 'Triangle'],
          ['circle', 'Circle'],
          ['cube', 'Cube'],
          ['sphere', 'Sphere'],
          ['cylinder', 'Cylinder'],
        ];
  $('visualSelect').innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  $('coefficients').hidden = type !== 'graph';
  syncCoefficients();
  $('visual').showModal();
}
function syncCoefficients() {
  $('c').parentElement.hidden = $('visualSelect').value !== 'quadratic';
}
$('visualSelect').onchange = syncCoefficients;
$('addGraph').onclick = () => openVisual('graph');
$('addShape').onclick = () => openVisual('shape');
$('saveVisual').onclick = e => {
  e.preventDefault();
  let a = Number($('a').value),
    b = Number($('b').value),
    c = Number($('c').value);
  if (![a, b, c].every(Number.isFinite)) return;
  let form = $('visualSelect').value,
    label = $('visualSelect').selectedOptions[0].textContent;
  if (visualKind === 'graph')
    label =
      form === 'linear'
        ? `y = ${a}x + (${b})`
        : form === 'quadratic'
          ? `y = ${a}x² + (${b})x + (${c})`
          : `y = ${a} sin(x) + (${b})`;
  addBookObject({ type: visualKind, form, label, a, b, c });
  $('visual').close();
  resumeWriting();
};
