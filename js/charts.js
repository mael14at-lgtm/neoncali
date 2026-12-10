// Petits graphiques SVG néon, sans dépendance.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let gid = 0;
function defs(color) {
  const id = 'g' + ++gid;
  return {
    id,
    svg: `<defs>
      <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
      </linearGradient>
      <filter id="${id}glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter></defs>`,
  };
}

const W = 340, H = 180, P = { l: 34, r: 12, t: 14, b: 26 };

function niceMax(v) {
  if (v <= 0) return 1;
  // Max divisible en 3 paliers ronds (1, 2, 2.5, 5 × 10^n) pour des graduations lisibles.
  const raw = v / 3, p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw);
  return step * 3;
}

function axes(max, labels, x) {
  const iw = W - P.l - P.r, ih = H - P.t - P.b;
  let s = '';
  for (let i = 0; i <= 3; i++) {
    const y = P.t + ih - (ih * i) / 3;
    s += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" class="grid"/>`;
    s += `<text x="${P.l - 6}" y="${y + 3}" text-anchor="end" class="tick">${Math.round((max * i) / 3)}</text>`;
  }
  const step = Math.max(1, Math.ceil(labels.length / 6));
  labels.forEach((l, i) => {
    if (i % step === 0 || i === labels.length - 1) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="tick">${esc(l)}</text>`;
  });
  return s;
}

export function lineChart(points, { color = '#00f0ff', unit = '' } = {}) {
  if (!points.length) return empty();
  const d = defs(color);
  const max = niceMax(Math.max(...points.map((p) => p.value)));
  const iw = W - P.l - P.r, ih = H - P.t - P.b;
  const x = (i) => P.l + (points.length === 1 ? iw / 2 : (iw * i) / (points.length - 1));
  const y = (v) => P.t + ih - (ih * v) / max;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${path} L${x(points.length - 1)},${P.t + ih} L${x(0)},${P.t + ih} Z`;
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="3.5" fill="${color}"><title>${esc(p.label)} : ${p.value}${unit}</title></circle>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">${d.svg}
    ${axes(max, points.map((p) => p.label), x)}
    <path d="${area}" fill="url(#${d.id}f)"/>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" filter="url(#${d.id}glow)"/>
    ${dots}</svg>`;
}

export function barChart(points, { color = '#ff2bd6', unit = '' } = {}) {
  if (!points.length) return empty();
  const d = defs(color);
  const max = niceMax(Math.max(...points.map((p) => p.value)));
  const iw = W - P.l - P.r, ih = H - P.t - P.b;
  const bw = (iw / points.length) * 0.6;
  const x = (i) => P.l + (iw / points.length) * (i + 0.5);
  const bars = points.map((p, i) => {
    const h = (ih * p.value) / max;
    return `<rect x="${x(i) - bw / 2}" y="${P.t + ih - h}" width="${bw}" height="${Math.max(h, 0)}" rx="4" fill="${color}" filter="url(#${d.id}glow)" opacity=".9"><title>${esc(p.label)} : ${p.value}${unit}</title></rect>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">${d.svg}${axes(max, points.map((p) => p.label), x)}${bars}</svg>`;
}

export function donut(parts) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return empty();
  const colors = ['#00f0ff', '#ff2bd6', '#b6ff00', '#8a5cff', '#ffb000', '#ff4d6d', '#2bff88', '#5cc8ff'];
  const r = 52, c = 2 * Math.PI * r;
  let off = 0;
  const arcs = parts.map((p, i) => {
    const len = (p.value / total) * c;
    const s = `<circle r="${r}" cx="70" cy="70" fill="none" stroke="${colors[i % colors.length]}" stroke-width="16" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)" style="filter:drop-shadow(0 0 4px ${colors[i % colors.length]})"/>`;
    off += len;
    return s;
  }).join('');
  const legend = parts.map((p, i) => `<li><i style="background:${colors[i % colors.length]}"></i>${esc(p.label)} <b>${Math.round((p.value / total) * 100)}%</b></li>`).join('');
  return `<div class="donut"><svg viewBox="0 0 140 140" width="140" height="140">${arcs}</svg><ul>${legend}</ul></div>`;
}

function empty() { return `<p class="muted center pad">Pas encore de données. Note une séance pour voir ta courbe.</p>`; }
