/* ============================================================
   HealtheonAI Workspace — render helpers + illustration engine
   Ported from the prototype's illustrations.js + the inline
   window.H helpers. Produces HTML strings (the screens are
   string-templated); mounted in React via <WorkspaceScreen>.

   Semi-realistic shaded HUMAN portraits + clearly-synthetic
   DIGITAL-HUMAN portraits for AI teammates. Pure inline SVG.
   ============================================================ */
import { PICS } from '../assets/pics'
import { byId, type Teammate } from './data'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Person = Record<string, any>

/* ---------- color math ---------- */
function shade(hex: string, p: number): string {
  hex = hex.replace('#', '')
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('')
  const n = parseInt(hex, 16)
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const t = p < 0 ? 0 : 255, a = Math.abs(p) / 100
  r = Math.round((t - r) * a) + r
  g = Math.round((t - g) * a) + g
  b = Math.round((t - b) * a) + b
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)
}
function hexA(hex: string, a: number): string {
  hex = hex.replace('#', '')
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('')
  const n = parseInt(hex, 16)
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
}
/* Deterministic id from the portrait's inputs. Screens must render the same
   HTML every time (React StrictMode renders twice and re-applies innerHTML
   when the strings differ, which detaches sub-tab / pager hosts). Identical
   inputs give identical <defs>, so a repeated id is harmless. */
function uid(seed: unknown): string {
  const str = JSON.stringify(seed) || ''
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  return 'g' + h.toString(36)
}
function seeded(id: string) {
  let s = 0
  for (let i = 0; i < id.length; i++) s = (s * 31 + id.charCodeAt(i)) >>> 0
  return function () { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296 }
}

/* ---------- hair ---------- */
function hairBack(style: string, gid: string): string {
  const f = 'url(#' + gid + 'hr)'
  switch (style) {
    case 'bob': return '<path d="M52,150 C44,92 64,40 100,40 C136,40 156,92 148,150 L130,150 L130,96 C124,76 114,68 100,68 C86,68 76,76 70,96 L70,150 Z" fill="' + f + '"/>'
    case 'longWave': return '<path d="M48,178 C40,150 50,150 52,118 C44,90 60,36 100,36 C140,36 156,90 148,118 C150,150 160,150 152,178 L130,174 C140,142 132,150 130,98 C124,76 114,68 100,68 C86,68 76,76 70,98 C68,150 60,142 70,174 Z" fill="' + f + '"/>'
    case 'bun': return '<circle cx="100" cy="38" r="16" fill="' + f + '"/>'
    case 'ponytail': return '<path d="M138,84 C168,90 170,132 158,156 C153,166 143,162 146,152 C153,128 150,106 132,96 Z" fill="' + f + '"/>'
    default: return ''
  }
}
function hairFront(style: string, gid: string, hairCol: string): string {
  const f = 'url(#' + gid + 'hr)', hi = shade(hairCol, 28)
  let base: string
  switch (style) {
    case 'bald': return ''
    case 'buzz': base = '<path d="M59,96 C57,56 80,42 100,42 C120,42 143,56 141,96 C137,74 124,66 100,66 C76,66 63,74 59,96 Z" fill="' + f + '" opacity="0.72"/>'; break
    case 'shortMan': base = '<path d="M58,100 C56,54 80,40 100,40 C120,40 144,54 142,100 C138,80 132,70 122,70 C116,80 110,82 100,82 C90,82 84,80 78,70 C68,70 62,80 58,100 Z" fill="' + f + '"/>'; break
    case 'sidePart': base = '<path d="M57,100 C55,54 80,40 100,40 C122,40 145,56 142,98 C140,82 130,72 118,72 C112,80 106,82 96,82 C86,82 74,82 70,74 C64,80 60,88 57,100 Z" fill="' + f + '"/>'; break
    case 'curlyAfro': { let c = ''; ([[100, 42, 21], [72, 50, 15], [128, 50, 15], [58, 72, 13], [142, 72, 13], [60, 94, 11], [140, 94, 11]] as number[][]).forEach((p) => { c += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + p[2] + '" fill="' + f + '"/>' }); base = c; break }
    case 'bob': base = '<path d="M58,100 C56,56 80,42 100,42 C120,42 144,56 142,100 C138,80 126,70 100,70 C74,70 62,80 58,100 Z" fill="' + f + '"/>'; break
    case 'bun': case 'ponytail': base = '<path d="M58,100 C56,54 80,42 100,42 C120,42 144,54 142,100 C138,80 126,68 100,68 C74,68 62,80 58,100 Z" fill="' + f + '"/>'; break
    case 'longWave': base = '<path d="M58,100 C56,56 80,42 100,42 C120,42 144,56 142,100 C138,80 126,70 100,70 C74,70 62,80 58,100 Z" fill="' + f + '"/>'; break
    default: base = '<path d="M58,98 C56,54 80,40 100,40 C122,40 145,56 142,98 C138,78 130,70 118,70 C120,82 110,84 100,84 C92,84 86,80 82,72 C70,72 62,82 58,98 Z" fill="' + f + '"/>'
  }
  const hl = '<g stroke="' + hi + '" stroke-width="1.8" fill="none" opacity="0.5" stroke-linecap="round"><path d="M78,56 Q92,47 110,51"/><path d="M70,70 Q86,59 104,61"/></g>'
  return base + hl
}

/* ---------- the portrait (bust, 0 0 200 220) ---------- */
function personInner(p: Person, opts?: Person): string {
  opts = opts || {}
  const syn = !!opts.synthetic, accent = opts.accent || '#4a5ce0'
  const id = uid([p, opts])
  const skin = p.skin || '#eebd9a', hairCol = p.hairColor || '#3a2a20', cloth = p.cloth || '#3f465d'
  const eyeCol = p.eye || '#5b3a26', lip = p.lip || '#bd7a68'
  const skHi = shade(skin, 15), skSh = shade(skin, -15), skDeep = shade(skin, -30)
  const aGlow = shade(accent, 42), aBright = shade(accent, 28)

  const defs = '<defs>'
    + '<radialGradient id="' + id + 'sk" cx="42%" cy="34%" r="74%"><stop offset="0" stop-color="' + skHi + '"/><stop offset="52%" stop-color="' + skin + '"/><stop offset="100%" stop-color="' + skSh + '"/></radialGradient>'
    + '<linearGradient id="' + id + 'hr" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="' + shade(hairCol, 24) + '"/><stop offset="60%" stop-color="' + hairCol + '"/><stop offset="100%" stop-color="' + shade(hairCol, -22) + '"/></linearGradient>'
    + '<linearGradient id="' + id + 'cl" x1="0.1" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="' + shade(cloth, 12) + '"/><stop offset="100%" stop-color="' + shade(cloth, -18) + '"/></linearGradient>'
    + (syn ? '<radialGradient id="' + id + 'ha" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + hexA(accent, 0) + '"/><stop offset="58%" stop-color="' + hexA(accent, 0.42) + '"/><stop offset="78%" stop-color="' + hexA(accent, 0.14) + '"/><stop offset="100%" stop-color="' + hexA(accent, 0) + '"/></radialGradient>' : '')
    + '</defs>'

  const halo = syn
    ? '<circle cx="100" cy="90" r="82" fill="url(#' + id + 'ha)"/>'
      + '<circle cx="100" cy="88" r="70" fill="none" stroke="' + hexA(accent, 0.55) + '" stroke-width="2"/>'
      + '<circle cx="100" cy="88" r="76" fill="none" stroke="' + hexA(accent, 0.22) + '" stroke-width="1"/>'
    : ''

  let bgParts = ''
  if (syn) {
    const rnd = seeded((p.name || 'x') + accent)
    for (let i = 0; i < 7; i++) {
      const ang = rnd() * Math.PI * 2, rad = 64 + rnd() * 30, x = 100 + Math.cos(ang) * rad, y = 90 + Math.sin(ang) * rad * 0.9
      const kind = Math.floor(rnd() * 3), s = 2 + rnd() * 3.2, op = (0.3 + rnd() * 0.45).toFixed(2)
      if (kind === 0) bgParts += '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="' + s.toFixed(1) + '" fill="' + aGlow + '" opacity="' + op + '"/>'
      else if (kind === 1) bgParts += '<rect x="' + (x - s).toFixed(0) + '" y="' + (y - s).toFixed(0) + '" width="' + (s * 2).toFixed(0) + '" height="' + (s * 2).toFixed(0) + '" rx="1" fill="' + aBright + '" opacity="' + op + '" transform="rotate(45 ' + x.toFixed(0) + ' ' + y.toFixed(0) + ')"/>'
      else bgParts += '<g stroke="' + aGlow + '" stroke-width="1.4" opacity="' + op + '"><line x1="' + (x - s).toFixed(0) + '" y1="' + y.toFixed(0) + '" x2="' + (x + s).toFixed(0) + '" y2="' + y.toFixed(0) + '"/><line x1="' + x.toFixed(0) + '" y1="' + (y - s).toFixed(0) + '" x2="' + x.toFixed(0) + '" y2="' + (y + s).toFixed(0) + '"/></g>'
    }
  }

  const clothing = '<path d="M20,220 C22,156 60,138 100,138 C140,138 178,156 180,220 Z" fill="url(#' + id + 'cl)"/>'
    + '<g stroke="' + shade(cloth, -20) + '" stroke-width="2.5" opacity="0.28" fill="none" stroke-linecap="round"><path d="M72,158 Q80,188 75,220"/><path d="M128,158 Q120,188 125,220"/></g>'
  let collar = ''
  if (p.clothType === 'blazer') {
    collar = '<path d="M100,146 L78,156 L88,184 L100,158 Z" fill="' + shade(cloth, 8) + '"/><path d="M100,146 L122,156 L112,184 L100,158 Z" fill="' + shade(cloth, 8) + '"/>'
      + '<path d="M100,148 L91,172 L100,200 L109,172 Z" fill="' + (p.shirt || '#f4f5f3') + '"/>'
      + (p.tie ? '<path d="M100,156 L95,167 L100,202 L105,167 Z" fill="' + p.tie + '"/>' : '')
  } else if (p.clothType === 'scrubs') {
    collar = '<path d="M100,148 L85,168 L93,178 L100,160 L107,178 L115,168 Z" fill="' + shade(cloth, -14) + '"/>'
  } else {
    collar = '<path d="M100,148 C91,160 87,170 85,184 L115,184 C113,170 109,160 100,148 Z" fill="' + shade(cloth, -12) + '" opacity="0.55"/>'
  }
  if (syn) collar += '<path d="M78,150 Q100,166 122,150" fill="none" stroke="' + hexA(accent, 0.6) + '" stroke-width="1.6"/><circle cx="100" cy="160" r="2.6" fill="' + aGlow + '"/>'

  const neck = '<path d="M89,124 L89,146 Q100,152 111,146 L111,124 Z" fill="url(#' + id + 'sk)"/>'
    + '<ellipse cx="100" cy="128" rx="19" ry="7" fill="' + skDeep + '" opacity="0.32"/>'

  const ears = '<ellipse cx="60" cy="101" rx="7" ry="10" fill="url(#' + id + 'sk)"/><ellipse cx="60" cy="101" rx="3" ry="5" fill="' + skSh + '" opacity="0.5"/>'
    + '<ellipse cx="140" cy="101" rx="7" ry="10" fill="url(#' + id + 'sk)"/><ellipse cx="140" cy="101" rx="3" ry="5" fill="' + skSh + '" opacity="0.5"/>'

  const head = '<ellipse cx="100" cy="96" rx="40" ry="46" fill="url(#' + id + 'sk)"/>'
    + '<path d="M62,98 Q64,138 100,150 Q136,138 138,98 Q132,120 100,126 Q68,120 62,98 Z" fill="' + skSh + '" opacity="0.20"/>'
    + '<ellipse cx="95" cy="76" rx="20" ry="12" fill="' + skHi + '" opacity="0.4"/>'
    + '<ellipse cx="78" cy="111" rx="7.5" ry="4.5" fill="' + shade(lip, -6) + '" opacity="0.16"/><ellipse cx="122" cy="111" rx="7.5" ry="4.5" fill="' + shade(lip, -6) + '" opacity="0.16"/>'

  const brows = '<path d="M73,86 Q84,79 96,84 Q85,83 73,89 Z" fill="' + shade(hairCol, -6) + '"/>'
    + '<path d="M127,86 Q116,79 104,84 Q115,83 127,89 Z" fill="' + shade(hairCol, -6) + '"/>'

  function eye(cx: number): string {
    const iris = syn ? aBright : eyeCol
    return '<g>'
      + '<ellipse cx="' + cx + '" cy="99" rx="9.6" ry="6.3" fill="#fbf8f5"/>'
      + (syn ? '<circle cx="' + cx + '" cy="99" r="7.4" fill="' + hexA(accent, 0.30) + '"/>' : '')
      + '<circle cx="' + cx + '" cy="99" r="4.7" fill="' + iris + '"/>'
      + '<circle cx="' + cx + '" cy="99" r="4.7" fill="none" stroke="' + shade(iris, -22) + '" stroke-width="0.8"/>'
      + '<circle cx="' + cx + '" cy="99" r="2.3" fill="#1c1714"/>'
      + (syn ? '<circle cx="' + cx + '" cy="99" r="4.7" fill="none" stroke="' + aGlow + '" stroke-width="0.9"/>' : '')
      + '<circle cx="' + (cx - 1.7) + '" cy="97.2" r="1.4" fill="#fff"/>'
      + '<path d="M' + (cx - 10) + ',97 Q' + cx + ',90 ' + (cx + 10) + ',97" fill="none" stroke="' + shade(skin, -38) + '" stroke-width="1.7" stroke-linecap="round"/>'
      + '<path d="M' + (cx - 9) + ',103.5 Q' + cx + ',106.5 ' + (cx + 9) + ',103.5" fill="none" stroke="' + shade(skin, -18) + '" stroke-width="1" stroke-linecap="round" opacity="0.6"/>'
      + '</g>'
  }
  const eyes = eye(84) + eye(116)

  const nose = '<path d="M97,90 Q92,104 95,112 Q100,115 105,112 Q108,104 103,90 Z" fill="' + skSh + '" opacity="0.22"/>'
    + '<ellipse cx="100" cy="109" rx="3.4" ry="2.4" fill="' + skHi + '" opacity="0.45"/>'
    + '<ellipse cx="94.5" cy="111" rx="1.7" ry="1.2" fill="' + skDeep + '" opacity="0.4"/><ellipse cx="105.5" cy="111" rx="1.7" ry="1.2" fill="' + skDeep + '" opacity="0.4"/>'
    + '<path d="M95,112 Q100,116 105,112" fill="none" stroke="' + skSh + '" stroke-width="1.4" stroke-linecap="round"/>'

  const lips = '<path d="M87,121 Q100,115 113,121 Q100,124 87,121 Z" fill="' + shade(lip, -14) + '"/>'
    + '<path d="M87,121 Q100,129 113,121 Q100,132 87,121 Z" fill="' + lip + '"/>'
    + '<path d="M87,121 Q100,123 113,121" stroke="' + shade(lip, -32) + '" stroke-width="1.2" fill="none"/>'
    + '<ellipse cx="100" cy="127" rx="4.2" ry="1.3" fill="' + shade(lip, 18) + '" opacity="0.5"/>'

  let beard = ''
  if (p.beard === 'full') beard = '<path d="M62,104 C64,150 84,168 100,168 C116,168 136,150 138,104 C132,118 118,128 100,128 C82,128 68,118 62,104 Z" fill="url(#' + id + 'hr)"/>'
  else if (p.beard === 'stubble') beard = '<path d="M64,110 C68,148 86,166 100,166 C114,166 132,148 136,110 C130,122 118,130 100,130 C82,130 70,122 64,110 Z" fill="' + hairCol + '" opacity="0.26"/>'

  let glasses = ''
  if (p.glasses) glasses = '<g fill="none" stroke="' + (p.glassCol || '#3a3330') + '" stroke-width="2.2"><rect x="71" y="90" width="23" height="18" rx="8"/><rect x="106" y="90" width="23" height="18" rx="8"/><path d="M94,99 h12"/><path d="M71,95 l-9,-3"/><path d="M129,95 l9,-3"/></g>'

  let syntheticFace = ''
  if (syn) {
    syntheticFace += '<ellipse cx="100" cy="97" rx="41" ry="47" fill="' + hexA(accent, 0.10) + '"/>'
    let sl = ''
    for (let y = 72; y <= 124; y += 8) { sl += '<line x1="64" y1="' + y + '" x2="136" y2="' + y + '" stroke="' + hexA(accent, 0.10) + '" stroke-width="1"/>' }
    syntheticFace += sl
    syntheticFace += '<g stroke="' + hexA(accent, 0.6) + '" stroke-width="1" fill="none">'
      + '<path d="M66,86 L74,80 L78,90 Z"/><path d="M74,80 L84,82 L78,90 Z"/><path d="M66,86 L70,96 L78,90 Z"/></g>'
      + '<circle cx="71" cy="88" r="2.4" fill="' + aGlow + '"/>'
      + '<line x1="73" y1="88" x2="84" y2="88" stroke="' + hexA(accent, 0.5) + '" stroke-width="1"/>'
    syntheticFace += '<path d="M138,94 Q141,60 116,45" fill="none" stroke="' + aGlow + '" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>'
    syntheticFace += '<circle cx="120" cy="106" r="1.5" fill="' + aGlow + '"/><circle cx="124" cy="112" r="1.2" fill="' + aGlow + '"/>'
  }

  return defs + halo + bgParts + hairBack(p.style, id) + clothing + collar + neck + ears + head
    + hairFront(p.style, id, hairCol) + beard + brows + eyes + nose + lips + glasses + syntheticFace
}

/* ---------- wrappers ---------- */
function personAvatar(p: Person, sizeCls?: string, ring?: string): string {
  if (p.img) {
    return '<div class="' + (sizeCls || 'w-10 h-10') + ' rounded-full overflow-hidden shrink-0 ' + (ring || 'ring-2 ring-white') + '" style="background:#e7ece9">'
      + '<img src="' + p.img + '" alt="' + p.name + '" class="w-full h-full object-cover" style="object-position:center ' + (p.imgY || '30%') + '"/></div>'
  }
  return '<div class="' + (sizeCls || 'w-10 h-10') + ' rounded-full overflow-hidden shrink-0 ' + (ring || 'ring-2 ring-white') + '" style="background:' + (p.bg || '#ece4dc') + '">'
    + '<svg viewBox="28 42 144 144" class="w-full h-full" preserveAspectRatio="xMidYMid slice">' + personInner(p, {}) + '</svg></div>'
}

function videoTile(p: Person, opts?: Person): string {
  opts = opts || {}
  const syn = !!opts.synthetic, accent = opts.accent || '#4a5ce0'
  const bg1 = p.scene1 || (syn ? '#e4e8fc' : '#eef0fd'), bg2 = p.scene2 || (syn ? '#cfe0f5' : '#e7ecf8')
  let scenery: string
  if (syn) {
    scenery = '<g opacity="0.5"><rect x="0" y="0" width="200" height="200" fill="none"/>'
      + '<g stroke="' + hexA(accent, 0.18) + '" stroke-width="1">' + [30, 70, 110, 150, 190].map((x) => '<line x1="' + x + '" y1="0" x2="' + x + '" y2="200"/>').join('') + [30, 70, 110, 150, 190].map((y) => '<line x1="0" y1="' + y + '" x2="200" y2="' + y + '"/>').join('') + '</g></g>'
  } else if (opts.clinic) {
    scenery = '<g opacity="0.5"><rect x="10" y="0" width="58" height="200" fill="' + shade(bg1, 8) + '"/><path d="M28,40 h26 M41,27 v26" stroke="#7bc3ab" stroke-width="6" stroke-linecap="round"/><rect x="150" y="58" width="46" height="92" rx="6" fill="' + shade(bg2, 6) + '"/></g>'
  } else {
    scenery = '<g opacity="0.5"><rect x="148" y="0" width="52" height="200" fill="' + shade(bg2, 6) + '"/><rect x="158" y="38" width="32" height="46" rx="3" fill="' + shade(bg2, -6) + '"/><circle cx="38" cy="38" r="20" fill="' + shade(bg1, 8) + '"/></g>'
  }
  const chrome = ''
    + '<div class="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/35 backdrop-blur-sm"><span class="w-1.5 h-1.5 rounded-full bg-red-400 softpulse"></span><span class="text-[8.5px] font-bold text-white tracking-wide">LIVE</span></div>'
    + (syn ? '<div class="absolute top-2 right-2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full" style="background:' + hexA(accent, 0.92) + '"><span class="text-white text-[8.5px] font-extrabold tracking-wide">✦ AI</span></div>'
      : (opts.speaking ? '<div class="absolute top-2 right-2 flex items-end gap-[2px] h-3 text-white/90">' + [0, 1, 2, 3].map((i) => '<span class="wave-bar" style="animation-delay:' + (i * 0.13) + 's"></span>').join('') + '</div>' : '<div class="absolute top-2 right-2 w-5 h-5 rounded-full bg-black/35 flex items-center justify-center"><span class="material-symbols-outlined text-white text-[12px]">mic_off</span></div>'))
    + '<div class="absolute bottom-1.5 left-2 right-2 flex items-center justify-between"><span class="px-1.5 py-0.5 rounded-md bg-black/40 backdrop-blur-sm text-[9px] font-bold text-white truncate max-w-[76%]">' + p.name + '</span><span class="px-1 py-0.5 rounded bg-black/40 text-[8px] font-semibold text-white/90">' + (opts.role || p.role || '') + '</span></div>'
  return '<div class="relative rounded-[14px] overflow-hidden" style="height:' + (opts.h || 108) + 'px;background:linear-gradient(160deg,' + bg1 + ',' + bg2 + ')' + (syn ? ';box-shadow:inset 0 0 0 1.5px ' + hexA(accent, 0.5) : '') + '">'
    + (p.scene && !syn
      ? '<img src="' + p.scene + '" alt="' + p.name + '" class="block w-full h-full object-cover" style="object-position:center ' + (p.sceneY || '24%') + '"/>'
      : '<svg viewBox="0 0 200 200" class="absolute inset-0 w-full h-full" preserveAspectRatio="xMidYMid slice">' + scenery + '<g transform="translate(36,42) scale(0.66)">' + personInner(p, { synthetic: syn, accent: accent }) + '</g></svg>')
    + chrome + '</div>'
}

/* ---------- AI teammate thumbnail (photoreal) ---------- */
function agentThumb(t: Teammate, opts?: Person): string {
  opts = opts || {}
  const accent = t.accent || '#3346d3'
  const face = opts.variant === 'face'
  const src = face ? (t.img || t.scene) : (t.scene || t.img)
  const pos = face ? 'center 26%' : ((opts as Person).imgPos || 'center 32%')
  const marker = opts.marker === false ? '' :
    '<div class="absolute top-1.5 left-1.5 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full" style="background:rgba(255,255,255,0.92);box-shadow:0 0 10px ' + hexA(accent, 0.5) + '"><span class="text-[8.5px] font-extrabold tracking-wide" style="color:' + accent + '">✦ AI</span></div>'
  const emblem = opts.emblem === false ? '' :
    '<div class="absolute left-1/2 -translate-x-1/2 flex items-center justify-center rounded-xl bg-white/92" style="bottom:7%;width:30px;height:30px;box-shadow:0 0 12px ' + hexA(accent, 0.45) + '"><span class="material-symbols-outlined ms-fill text-[18px]" style="color:' + accent + '">' + t.icon + '</span></div>'
  return '<div class="relative overflow-hidden ' + (opts.cls || 'rounded-2xl') + '" style="' + (opts.style || 'aspect-ratio:1') + ';background:#dde6e9">'
    + '<img src="' + src + '" alt="' + t.name + '" class="block w-full h-full object-cover" style="object-position:' + pos + '"/>'
    + marker + emblem + '</div>'
}

/* small AI chip — glowing accent ring marks it as synthetic */
function agentChip(t: Teammate, sizeCls?: string): string {
  const accent = t.accent || '#3346d3'
  return '<div class="' + (sizeCls || 'w-8 h-8') + ' rounded-full overflow-hidden shrink-0" style="box-shadow:0 0 0 1.5px #fff,0 0 0 3px ' + hexA(accent, 0.7) + ',0 0 9px ' + hexA(accent, 0.45) + '">'
    + '<img src="' + (t.img || t.scene) + '" alt="' + t.name + '" class="w-full h-full object-cover" style="object-position:center 28%"/></div>'
}

/* ---------- people ---------- */
const PEOPLE: Record<string, Person> = {
  maria: { name: 'Maria Holt', role: 'VP Rev Cycle', img: PICS.maria_face, scene: PICS.maria, imgY: '30%', sceneY: '22%', bg: '#efe6f0' },
  devon: { name: 'Devon Reyes', role: 'SVP Client Ops', skin: '#a9744d', hairColor: '#221a15', style: 'shortMan', clothType: 'blazer', cloth: '#2f3a4a', shirt: '#eef1f4', tie: '#4a5ce0', beard: 'stubble', eye: '#3a2418', lip: '#9c5e4e', bg: '#e7eaf6' },
  drCho: { name: 'Dr. Elena Cho', role: 'Cardiology', skin: '#f1d2b6', hairColor: '#241b16', style: 'longWave', clothType: 'scrubs', cloth: '#4f9a86', steth: true, glasses: true, glassCol: '#2f4a44', eye: '#3c2a1e', lip: '#c47e6c', bg: '#eef0fd' },
  drOkafor: { name: 'Dr. A. Okafor', role: 'Cardiology', img: PICS.okafor_face, scene: PICS.okafor, imgY: '26%', sceneY: '18%', bg: '#eef0fd' },
  sara: { name: 'Sara Lin, CCS', role: 'Lead Coder', skin: '#f0cda8', hairColor: '#2b211c', style: 'bob', clothType: 'top', cloth: '#9b6aa8', eye: '#46301f', lip: '#c47e6c', bg: '#f1e7f6' },
  janelle: { name: 'Janelle Brooks, CCS', role: 'Lead Coder', skin: '#6b3f24', hairColor: '#1c1410', style: 'curlyAfro', clothType: 'top', cloth: '#3f7c6c', eye: '#241610', lip: '#8a5040', bg: '#e3f0e9' },
  kp: { name: 'Priya Kade', role: 'Denials Mgr', skin: '#cf9a6e', hairColor: '#231a14', style: 'ponytail', clothType: 'blazer', cloth: '#6a5aa0', shirt: '#f4f5f3', eye: '#34221a', lip: '#b06f5c', bg: '#ece8f7' },
  jl: { name: 'James Lowe', role: 'Contract Lead', skin: '#e8b89a', hairColor: '#7a5a3a', style: 'sidePart', clothType: 'blazer', cloth: '#3a5a8a', shirt: '#eef1f4', beard: 'stubble', eye: '#4a3526', lip: '#b87867', bg: '#e6ecf6' },
}

function userPerson(v?: string): Person { return PEOPLE[v === 'rcm' ? 'devon' : 'maria'] }
function clinicianOnCall(): Person { return PEOPLE.drOkafor }
function revLead(v?: string): Person { return PEOPLE[v === 'rcm' ? 'devon' : 'maria'] }
function coder(v?: string): Person { return PEOPLE[v === 'rcm' ? 'janelle' : 'sara'] }

/* ---------- base render helpers (from the prototype's window.H) ---------- */
function icon(n: string, cls?: string): string { return '<span class="material-symbols-outlined ' + (cls || '') + '">' + n + '</span>' }
function ficon(n: string, cls?: string): string { return '<span class="material-symbols-outlined ms-fill ' + (cls || '') + '">' + n + '</span>' }
function avatar(initials: string, sizeCls?: string, gradCls?: string, txtCls?: string): string {
  return '<div class="' + (sizeCls || 'w-9 h-9') + ' rounded-full bg-gradient-to-br ' + (gradCls || 'from-primary to-tertiary') + ' flex items-center justify-center text-white font-bold font-manrope shadow-sm ' + (txtCls || 'text-[12px]') + '">' + initials + '</div>'
}
function modeBadge(mode: string): string {
  const m = ({
    shadow: ['Shadow', 'bg-slate-100 text-slate-600 border-slate-200', 'visibility'],
    copilot: ['Copilot', 'bg-secondary-fixed/60 text-on-secondary-fixed-variant border-secondary-fixed', 'co_present'],
    autopilot: ['Autopilot', 'bg-primary-container/60 text-on-primary-container border-primary/20', 'auto_mode'],
  } as Record<string, string[]>)[mode]
  return '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ' + m[1] + '">'
    + '<span class="material-symbols-outlined text-[12px]">' + m[2] + '</span>' + m[0] + '</span>'
}

export const H = {
  icon, ficon, avatar, modeBadge,
  personInner, personAvatar, videoTile, agentThumb, agentChip, teamScene,
  PEOPLE, userPerson, clinicianOnCall, revLead, coder, shade, hexA,
}

/* ---------- team scene (humans + AI, photoreal) ---------- */
function teamScene(_cfg: unknown, opts?: Person): string {
  opts = opts || {}
  const aria = byId('aria')
  function tile(src: string, name: string, sub: string, isAI: boolean, accent: string, pos?: string): string {
    return '<div class="relative flex-1 rounded-xl overflow-hidden h-full" style="' + (isAI ? 'box-shadow:0 0 0 2px ' + hexA(accent, 0.7) + ',0 0 12px ' + hexA(accent, 0.4) : 'box-shadow:0 0 0 1.5px rgba(255,255,255,0.7)') + '">'
      + '<img src="' + src + '" class="w-full h-full object-cover" style="object-position:' + (pos || 'center 26%') + '"/>'
      + (isAI ? '<div class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full" style="background:rgba(255,255,255,0.92)"><span class="text-[8px] font-extrabold" style="color:' + accent + '">✦ AI</span></div>' : '')
      + '<div class="absolute bottom-0 inset-x-0 px-2 py-1 bg-gradient-to-t from-black/55 to-transparent"><p class="text-[10px] font-bold text-white leading-none">' + name + '</p><p class="text-[8px] text-white/80">' + sub + '</p></div>'
      + '</div>'
  }
  return '<div class="relative rounded-2xl overflow-hidden w-full p-2.5 flex gap-2" style="height:' + (opts.h || 150) + 'px;background:linear-gradient(150deg,#e7f1ec,#e3e8fb 60%,#f2e6f6)">'
    + tile(PEOPLE.maria.scene, 'Maria Holt', 'VP, Revenue Cycle', false, '#3346d3', 'center 22%')
    + tile(aria.scene, 'Sophia', 'Orchestrator', true, aria.accent, 'center 30%')
    + tile(PEOPLE.drOkafor.scene, 'Dr. Okafor', 'Cardiology', false, '#3f465d', 'center 18%')
    + '<div class="absolute left-1/2 -translate-x-1/2 bottom-1 flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/85 backdrop-blur-sm"><span class="w-1.5 h-1.5 rounded-full bg-primary softpulse"></span><span class="text-[9px] font-bold text-primary uppercase tracking-wide">Human + AI · live</span></div>'
    + '</div>'
}
