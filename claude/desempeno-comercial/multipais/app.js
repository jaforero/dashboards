/* /claude/desempeno-comercial/multipais/ · pantallas. El cálculo vive en calc.js y los textos en i18n.js.
   Privacidad: un CSV del usuario se lee con File.text() y se queda en memoria (ST.mis). Antes de leerlo se apaga
   la analítica (ga-disable). No se escribe en localStorage nada más que idioma y tema. */
(function () {
  'use strict';
  const C = window.PipeCalc, STR = window.STR, LBL = window.LBL_EN || {};
  const $ = id => document.getElementById(id);
  const GA_OFF = 'ga-disable-G-MQ3K8EVKV0';
  const ORIG = '../';
  const TABS = ['resumen', 'pipeline', 'donde', 'perdidas', 'tendencia', 'decidir', 'datos'];
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  const track = (n, p) => { try { window.track && window.track(n, p); } catch (e) { } };

  let LANG = window.__lang0 === 'en' ? 'en' : 'es';
  const ST = { mode: 'ej', tab: 'resumen', F: { pais: '', segmento: '', vendedor: '' }, dim: 'canal_origen', dimLoss: 'pais', ej: null, mis: null, misMsg: null, M: null, stalled: [] };
  const cur = () => ST.mode === 'mis' && ST.mis ? ST.mis : ST.ej;

  /* ---------- texto y formato ---------- */
  function T(k, p) { const s = STR[k]; if (!s) return k; return s[LANG === 'en' ? 1 : 0].replace(/\{(\w+)\}/g, (m, a) => p && p[a] != null ? p[a] : a === 'url' ? ORIG + (LANG === 'en' ? '?lang=en' : '') : ''); }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const loc = () => LANG === 'en' ? 'en-US' : 'es-CO';
  const num = (v, d) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d == null ? 0 : d }).format(v);
  const pct = (v, d) => v == null ? T('na') : num(v * 100, d == null ? 1 : d) + (LANG === 'en' ? '%' : ' %');
  const usd = v => '$' + num(Math.round(v), 0);
  function money(v) {
    if (v == null) return T('na'); const a = Math.abs(v);
    if (a >= 1e6) return '$' + num(v / 1e6, 2) + 'M';
    if (a >= 1e3) return '$' + num(v / 1e3, 0) + 'K';
    return '$' + num(v, 0);
  }
  const pNum = p => p == null ? '—' : p < 0.001 ? (LANG === 'en' ? '0.001' : '0,001') : num(p, 3);
  const pOp = p => p == null ? '' : p < 0.001 ? '< ' + pNum(p) : '= ' + pNum(p);
  const L = v => LANG === 'en' && LBL[v] ? LBL[v] : v;
  const fdate = n => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(n * 864e5));
  const fmonth = (ym, short) => new Intl.DateTimeFormat(loc(), short ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z'));
  const fq = q => LANG === 'en' ? q.replace('-T', ' Q') : q.replace('-T', ' T');
  const listJoin = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + T('and') + a[a.length - 1];
  const dimName = d => T('d.' + d).toLowerCase();

  /* ---------- gráficos SVG ---------- */
  const SVGNS = 'xmlns="http://www.w3.org/2000/svg"';
  /* Ancho útil del gráfico: en pantallas angostas las etiquetas van encima de la barra para no exigir scroll lateral. */
  function chartW() { const el = document.querySelector('.wrap'); const w = (el ? el.clientWidth : 700) - 90; return Math.max(220, Math.min(620, w)); }
  function niceMax(v) { const steps = [0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1]; for (const s of steps) if (v <= s) return s; return 1; }
  /* puntos con intervalo: filas = [{label, v, lo, hi, hit, note}] */
  function dotCI(rows, avg, aria) {
    const W = chartW(), nar = W < 480, lw = nar ? 8 : 176, rw = nar ? 56 : 64, rh = nar ? 46 : 30, top = 22, H = top + rows.length * rh + 26;
    const mx = niceMax(Math.max.apply(null, rows.map(r => r.hi).concat([avg || 0])) * 1.05), x = v => lw + (W - lw - rw) * v / mx;
    let g = '';
    const ticks = []; for (let t = 0; t <= mx + 1e-9; t += mx <= 0.4 ? 0.1 : 0.2) ticks.push(t);
    ticks.forEach(t => { g += `<line class="gl" x1="${x(t)}" x2="${x(t)}" y1="${top - 6}" y2="${H - 22}"/><text class="ax" x="${x(t)}" y="${H - 6}" text-anchor="middle">${pct(t, 0)}</text>`; });
    if (avg != null) g += `<line x1="${x(avg)}" x2="${x(avg)}" y1="${top - 10}" y2="${H - 22}" stroke="var(--text-muted)" stroke-width="1.5" stroke-dasharray="4 3"/><text class="ax" x="${x(avg)}" y="${top - 12}" text-anchor="middle">${pct(avg)}</text>`;
    rows.forEach((r, i) => {
      const y = top + i * rh + (nar ? 30 : rh / 2), cl = r.hit ? 's-ia' : 's-cmp';
      g += nar ? `<text x="${lw}" y="${y - 12}" class="lab${r.hit ? ' s-ia' : ''}" style="font-weight:${r.hit ? 700 : 600}">${esc(r.label)}</text>`
        : `<text x="${lw - 10}" y="${y + 4}" text-anchor="end" class="lab${r.hit ? ' s-ia' : ''}" style="font-weight:${r.hit ? 700 : 600}">${esc(r.label)}</text>`;
      g += `<line class="${cl}" x1="${x(r.lo)}" x2="${x(r.hi)}" y1="${y}" y2="${y}" stroke-width="3" stroke-linecap="round" style="opacity:${r.hit ? 1 : .55}"/>`;
      g += `<circle class="${cl}" cx="${x(r.v)}" cy="${y}" r="6"/>`;
      g += `<text x="${x(r.hi) + 8}" y="${y + 4}" class="ax" style="font-size:12px;fill:var(--text)">${pct(r.v)}</text>`;
    });
    return `<svg ${SVGNS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}">${g}</svg>`;
  }
  /* barras horizontales: [{label, v, txt, hit}] */
  function hbars(rows, aria, o) {
    o = o || {}; const W = chartW(), nar = W < 480, lw = nar ? 0 : (o.lw || 200), rw = nar ? 134 : (o.rw || 150), rh = nar ? 48 : 32, H = rows.length * rh + 8;
    const mx = Math.max.apply(null, rows.map(r => r.v)) || 1, x = v => (W - lw - rw) * v / mx;
    let g = '';
    rows.forEach((r, i) => {
      const y = 4 + i * rh, by = nar ? y + 20 : y + 5, bh = nar ? 20 : rh - 12;
      g += nar ? `<text x="0" y="${y + 13}" class="lab" style="font-weight:600;font-size:11px">${esc(r.label)}</text>`
        : `<text x="${lw - 10}" y="${y + 20}" text-anchor="end" class="lab" style="font-weight:600">${esc(r.label)}</text>`;
      g += `<rect x="${lw}" y="${by}" width="${Math.max(2, x(r.v))}" height="${bh}" rx="4" fill="${r.hit ? 'var(--primary)' : r.muted ? 'var(--border)' : 'var(--l1)'}"/>`;
      g += `<text x="${lw + Math.max(2, x(r.v)) + 8}" y="${by + bh / 2 + 4}" class="ax" style="font-size:${nar ? 11 : 12}px;fill:var(--text)">${esc(r.txt)}</text>`;
    });
    return `<svg ${SVGNS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}">${g}</svg>`;
  }
  /* columnas por mes: [{label, v, muted}] + línea de referencia */
  function cols(rows, ref, aria, fmt) {
    const W = Math.max(560, rows.length * 28 + 70), H = 230, l = 58, b = 34, t = 14, iw = W - l - 10, ih = H - b - t;
    const mx = Math.max.apply(null, rows.map(r => r.v).concat([ref || 0])) * 1.12 || 1, y = v => t + ih - ih * v / mx, bw = iw / rows.length;
    let g = '';
    [0, 0.25, 0.5, 0.75, 1].forEach(f => { const v = mx * f; g += `<line class="gl" x1="${l}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; });
    rows.forEach((r, i) => {
      const x0 = l + i * bw + bw * 0.15, w = bw * 0.7;
      g += `<rect x="${x0}" y="${y(r.v)}" width="${w}" height="${Math.max(0, t + ih - y(r.v))}" rx="3" fill="${r.muted ? 'var(--border)' : 'var(--primary)'}"/>`;
      if (i % 3 === 0 || i === rows.length - 1) g += `<text class="ax" x="${x0 + w / 2}" y="${H - 12}" text-anchor="middle">${esc(r.label)}</text>`;
    });
    if (ref != null) g += `<line x1="${l}" x2="${W - 10}" y1="${y(ref)}" y2="${y(ref)}" stroke="var(--navy)" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    return `<svg ${SVGNS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}">${g}</svg>`;
  }
  function figure(cap, svg, table, id) {
    return `<figure class="chart"><figcaption id="${id}">${cap}</figcaption><div class="chart-scroll" tabindex="0" role="region" aria-labelledby="${id}">${svg}</div>${table ? `<details class="data"><summary>${T('tbl.show')}</summary>${table}</details>` : ''}</figure>`;
  }
  function table(head, rows, cap, numCols) {
    numCols = numCols || [];
    const th = head.map((h, i) => `<th scope="col"${numCols.indexOf(i) >= 0 ? ' class="num"' : ''}>${h}</th>`).join('');
    const tb = rows.map(r => '<tr' + (r.cls ? ` class="${r.cls}"` : '') + '>' + r.c.map((c, i) => i === 0 ? `<th scope="row">${c}</th>` : `<td${numCols.indexOf(i) >= 0 ? ' class="num"' : ''}>${c}</td>`).join('') + '</tr>').join('');
    return `<div class="tbl-wrap" tabindex="0" role="region" aria-label="${esc(cap)}"><table><caption>${esc(cap)}</caption><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`;
  }
  const card = (h, body, cls) => `<section class="card${cls ? ' ' + cls : ''}">${h ? `<h2>${h}</h2>` : ''}${body}</section>`;
  const verdict = (sig, html) => `<p class="verdict ${sig ? 'yes' : 'no'}">${html}</p>`;

  /* ---------- modelo derivado ---------- */
  function derive() {
    const D = cur(); const M = C.build(D.rows, ST.F);
    M.win = {}; C.DIMS.forEach(d => M.win[d] = C.winBy(M.rows, d));
    const R = M.referral; M.refTest = C.chi2([[R.ref.won, R.ref.n - R.ref.won], [R.otros.won, R.otros.n - R.otros.won]]);
    M.refSig = !!(M.refTest && M.refTest.p < 0.05 && R.ref.n && R.otros.n && R.ref.wr > R.otros.wr);
    M.segHolds = ['B2B', 'B2C'].every(s => { const r = C.referral(M.rows.filter(x => x.segmento === s)); return r.ref.n >= 10 && r.otros.n >= 10 && r.ref.wr > r.otros.wr; });
    M.loss = C.lossBy(M.rows, ST.dimLoss);
    ST.M = M; return M;
  }
  const months = (v, M) => M.trend.avgWon12 ? num(v / M.trend.avgWon12, 1) : '—';
  const isSig = t => !!(t && t.p < 0.05);

  /* ---------- pestañas ---------- */
  function rResumen(M) {
    const P = M.pipe, R = M.referral;
    let lede;
    if (!P.est.n) lede = T('rs.lede.noest', { pond: money(P.pond), wr: pct(M.closed.wr) });
    else if (M.refSig) lede = T('rs.lede', { pond: money(P.pond), pctEst: pct(P.est.pond / P.pond, 0), nEst: num(P.est.n), wrRef: pct(R.ref.wr), wrOtros: pct(R.otros.wr) });
    else lede = T('rs.lede.noref', { pond: money(P.pond), pctEst: pct(P.est.pond / P.pond, 0), nEst: num(P.est.n) });
    const k = (name, val, note) => `<div class="kpi"><div class="kpi-name">${name}</div><div class="kpi-val">${val}</div><div class="kpi-note">${note}</div></div>`;
    const kpis = `<div class="kpis c4">${k(T('k.wr'), pct(M.closed.wr), T('k.wr.n', { won: num(M.closed.won), n: num(M.closed.n), lo: pct(M.closed.ci[0]), hi: pct(M.closed.ci[1]) }))}
      ${k(T('k.avg'), money(M.trend.avgWon12), T('k.avg.n', { m: M.trend.n12 }))}
      ${k(T('k.pipe'), money(P.val), T('k.pipe.n', { n: num(P.n), pond: money(P.pond) }))}
      ${k(T('k.est'), num(P.est.n), T('k.est.n', { val: money(P.est.val), pond: money(P.est.pond) }))}</div>`;
    const f1 = `<div class="fact"><h3>${T('rs.f1.h')}</h3><p>${T('rs.f1', { prob: pct(P.probMedia, 0), wr: pct(M.closed.wr), hist: money(P.sana.hist), sana: money(P.sana.pond), mh: months(P.sana.hist, M), ms: months(P.sana.pond, M) })}</p></div>`;
    const f2 = M.refSig
      ? `<div class="fact"><h3>${T('rs.f2.h')}</h3><p>${T('rs.f2', { wrRef: pct(R.ref.wr), lo1: pct(R.ref.ci[0]), hi1: pct(R.ref.ci[1]), wrOtros: pct(R.otros.wr), lo2: pct(R.otros.ci[0]), hi2: pct(R.otros.ci[1]), share: pct(R.share, 0) })}</p></div>`
      : `<div class="fact"><h3>${T('rs.f2.ns.h')}</h3><p>${T('dn.ref.ns', { wrRef: pct(R.ref.wr), nRef: num(R.ref.n), wrOtros: pct(R.otros.wr), p: pNum(M.refTest && M.refTest.p) })}</p></div>`;
    const three = ['pais', 'vendedor', 'sector'].filter(d => !(ST.F[d]));
    const ns = three.filter(d => !isSig(M.win[d].test)), sg = three.filter(d => isSig(M.win[d].test));
    let f3 = '';
    if (three.length === 3 && ns.length === 3) f3 = `<div class="fact"><h3>${T('rs.f3.h')}</h3><p>${T('rs.f3', { pP: pNum(M.win.pais.test && M.win.pais.test.p), pV: pNum(M.win.vendedor.test && M.win.vendedor.test.p), pS: pNum(M.win.sector.test && M.win.sector.test.p) })}</p></div>`;
    else if (ns.length) f3 = `<div class="fact"><h3>${T('rs.f3.part.h')}</h3><p>${T('rs.f3.part', { dims: listJoin(ns.map(dimName)), ps: ns.map(d => dimName(d) + ' p = ' + pNum(M.win[d].test && M.win[d].test.p)).join('; ') })}${sg.length ? ' ' + T('rs.f3.alt', { dims: listJoin(sg.map(dimName)) }) : ''}</p></div>`;
    else if (sg.length) f3 = `<div class="fact"><h3>${T('rs.f3.part.h')}</h3><p>${T('rs.f3.alt', { dims: listJoin(sg.map(dimName)) })}</p></div>`;
    const nx = (txt, btn, tab) => `<div><button type="button" class="btn" data-go="${tab}">${btn}</button><p>${txt}</p></div>`;
    $('p-resumen').innerHTML = card(T('rs.lede.h'), `<p class="reading">${lede}</p>`, 'lede') + card('', kpis) +
      card(T('rs.f.h'), `<div class="facts">${f1}${f2}${f3}</div>`) +
      card(T('rs.next.h'), `<div class="nexts">${nx(T('rs.n1'), T('rs.b1'), 'pipeline')}${nx(T('rs.n2'), T('rs.b2'), 'decidir')}${nx(T('rs.n3'), T('rs.b3'), 'datos')}</div>`);
  }

  function rPipeline(M) {
    const P = M.pipe, avg = M.trend.avgWon12;
    const sc = [
      { label: T('pp.s1'), v: P.val, txt: money(P.val) + ' · ' + T('pp.meses', { m: months(P.val, M) }), muted: true },
      { label: T('pp.s2'), v: P.pond, txt: money(P.pond) + ' · ' + T('pp.meses', { m: months(P.pond, M) }) },
      { label: T('pp.s3'), v: P.sana.pond, txt: money(P.sana.pond) + ' · ' + T('pp.meses', { m: months(P.sana.pond, M) }), hit: true },
      { label: T('pp.s4'), v: P.sana.hist || 0, txt: money(P.sana.hist) + ' · ' + T('pp.meses', { m: months(P.sana.hist, M) }), hit: true },
    ];
    const scTbl = table([T('c.grupo'), T('c.val'), T('pp.meses', { m: '' }).trim()], sc.map(s => ({ c: [esc(s.label), usd(s.v), months(s.v, M)] })), T('pp.h'), [1, 2]);
    let h = card(T('pp.h'), `<p class="sub">${T('pp.sub', { n: num(P.n), avg: money(avg) })}</p>` + figure(T('pp.h'), hbars(sc, T('pp.h'), { lw: 270, rw: 170 }), scTbl, 'fg-sc') +
      `<p class="note">${T('pp.why', { prob: pct(P.probMedia, 0), wr: pct(M.closed.wr), hist: money(P.sana.hist), sana: money(P.sana.pond) })}</p>`);
    const stRows = P.byStage.map(s => ({ c: [esc(L(s.key)), num(s.n), usd(s.val), usd(s.pond), s.n ? pct(s.pond / s.val, 0) : '—', s.edadMed == null ? '—' : num(s.edadMed), num(s.est)] }));
    stRows.push({ cls: 'tot', c: [T('c.total'), num(P.n), usd(P.val), usd(P.pond), P.val ? pct(P.probMedia, 0) : '—', '', num(P.est.n)] });
    h += card(T('pp.st.h'), `<p class="sub">${T('pp.st.sub')}</p>` + table([T('c.etapa'), T('c.n'), T('c.val'), T('c.pond'), T('c.prob'), T('c.edad'), T('c.est')], stRows, T('pp.st.h'), [1, 2, 3, 4, 5, 6]));
    const refTxt = Object.keys(M.ref).sort((a, b) => M.ref[a].max - M.ref[b].max).map(t => T('pp.es.ref', { t: L(t).toLowerCase(), d: num(M.ref[t].max) }));
    const st = P.open.filter(r => r.estancada).sort((a, b) => b.edad - a.edad); ST.stalled = st;
    let es = `<p class="sub">${T('pp.es.sub', { ref: listJoin(refTxt) })}</p>`;
    if (!st.length) es += `<p class="count">${T('pp.es.none')}</p>`;
    else {
      es += `<p class="count">${T('pp.es.vend', { list: P.est.byVend.map(v => esc(v.key) + ' ' + num(v.n)).join(' · ') })}</p>`;
      es += table([T('c.id'), T('c.vendedor'), T('c.pais'), T('c.tipo'), T('c.etapa'), T('c.val'), T('c.dias'), T('c.max'), T('c.sinact')],
        st.map(r => ({ c: [esc(r.id), esc(r.vendedor), esc(L(r.pais)), esc(L(r.tipo_venta)), esc(L(r.etapa)), usd(r.valor), num(r.edad), num(M.ref[r.tipo_venta].max), num(r.sinAct)] })), T('pp.es.h'), [5, 6, 7, 8]);
      es += `<div class="dl"><button type="button" class="btn" id="dlStalled">⤓ ${T('pp.dl')}</button></div>`;
    }
    h += card(T('pp.es.h'), es);
    const rk = (name, val) => `<div class="kpi"><div class="kpi-name">${name}</div><div class="kpi-note">${val}</div></div>`;
    h += card(T('pp.rk.h'), `<p class="sub">${T('pp.rk.sub')}</p><div class="kpis c2">` +
      rk(T('pp.rk1'), T('pp.rk1.n', { n: num(P.vencidas.n), val: money(P.vencidas.val) })) +
      rk(T('pp.rk2', { d: C.DEFAULTS.sinActividad }), T('pp.rk1.n', { n: num(P.inactivas.n), val: money(P.inactivas.val) })) +
      rk(T('pp.rk4'), T('pp.rk4.n', { n: num(P.riesgo.n), val: money(P.riesgo.val) })) +
      (P.top1 ? rk(T('pp.rk3'), T('pp.rk3.n', { id: esc(P.top1.id), v: esc(P.top1.vendedor), pais: esc(L(P.top1.pais)), s: pct(P.top1Share, 0) })) : '') + '</div>');
    $('p-pipeline').innerHTML = h;
  }

  function dimSeg(id, cur, dims) {
    return `<div class="field"><span id="${id}-l">${T('dn.dim')}</span><div class="seg wrap-seg" role="group" aria-labelledby="${id}-l">` +
      dims.map(d => `<button type="button" data-${id}="${d}" aria-pressed="${d === cur}">${T('d.' + d)}</button>`).join('') + '</div></div>';
  }
  function rDonde(M) {
    const W = M.win[ST.dim], avg = M.closed.wr, MIN = C.DEFAULTS.minGrupo;
    let body = dimSeg('dim', ST.dim, C.DIMS);
    if (!W.groups.length) { $('p-donde').innerHTML = card(T('dn.h'), body + `<p class="count">${T('empty')}</p>`); return; }
    const sig = isSig(W.test);
    const rows = W.groups.map(g => ({ label: L(g.key) + (g.n < MIN ? ' *' : ''), v: g.wr, lo: g.ci[0], hi: g.ci[1], hit: sig && (g.ci[0] > avg || g.ci[1] < avg) }));
    const tbl = table([T('c.grupo'), T('c.cerr'), T('c.gan'), T('c.wr'), T('c.ci'), T('c.wrval'), T('c.valgan')],
      W.groups.map(g => ({ c: [esc(L(g.key)), num(g.n), num(g.won), pct(g.wr), pct(g.ci[0]) + ' – ' + pct(g.ci[1]), pct(g.wrVal), usd(g.valGan)] })), T('d.' + ST.dim), [1, 2, 3, 4, 5, 6]);
    body += `<p class="sub">${T('dn.sub')}</p>`;
    body += W.test ? verdict(sig, sig ? T('dn.yes', { x: num(W.test.x2, 1), df: W.test.df, p: pOp(W.test.p) }) : T('dn.no', { x: num(W.test.x2, 1), df: W.test.df, p: pNum(W.test.p), dim: dimName(ST.dim) })) : '';
    if (W.test && W.test.lowShare > 0.2) body += `<p class="note">${T('dn.low')}</p>`;
    body += figure(T('d.' + ST.dim) + ' · ' + T('c.wr'), dotCI(rows, avg, T('dn.h')), tbl, 'fg-dn');
    if (W.groups.some(g => g.n < MIN)) body += `<p class="note">* ${T('dn.small', { m: MIN })}</p>`;
    let h = card(T('dn.h'), body);
    const R = M.referral;
    if (R.ref.n && R.otros.n) h += card(T('dn.ref.h'), `<p class="prose">${M.refSig ? T('dn.ref', { wrRef: pct(R.ref.wr), wrOtros: pct(R.otros.wr), x: num(R.ref.wr / R.otros.wr, 1), seg: M.segHolds && !ST.F.segmento ? T('dn.ref.seg') : '' }) : T('dn.ref.ns', { wrRef: pct(R.ref.wr), nRef: num(R.ref.n), wrOtros: pct(R.otros.wr), p: pNum(M.refTest && M.refTest.p) })}</p>`);
    $('p-donde').innerHTML = h;
  }

  function rPerdidas(M) {
    const Lo = M.loss;
    if (!Lo.n) { $('p-perdidas').innerHTML = card(T('pd.h'), `<p class="count">${T('empty')}</p>`); return; }
    const top2 = Lo.motivos.filter(m => m.key === 'Precio' || m.key === 'Sin respuesta del cliente').reduce((a, m) => a + m.n, 0) / Lo.n;
    const bars = Lo.motivos.map((m, i) => ({ label: L(m.key), v: m.n, txt: num(m.n) + ' · ' + pct(m.n / Lo.n, 0) + ' · ' + money(m.val), hit: i < 2 }));
    const tbl = table([T('c.motivo'), T('c.perd'), T('c.pct'), T('c.valperd')], Lo.motivos.map(m => ({ c: [esc(L(m.key)), num(m.n), pct(m.n / Lo.n), usd(m.val)] })), T('pd.h'), [1, 2, 3]);
    let h = card(T('pd.h'), `<p class="sub">${T('pd.sub', { n: num(Lo.n), val: money(Lo.val) })}</p>` + figure(T('pd.h'), hbars(bars, T('pd.h'), { lw: 210, rw: 170 }), tbl, 'fg-pd') + `<p class="prose" style="margin-top:12px">${T('pd.read', { x: pct(top2, 0) })}</p>`);
    const sig = isSig(Lo.test);
    let cb = dimSeg('dimLoss', ST.dimLoss, C.DIMS) + `<p class="sub">${T('pd.cross.sub')}</p>`;
    if (Lo.test) cb += verdict(sig, sig ? T('pd.yes', { x: num(Lo.test.x2, 1), df: Lo.test.df, p: pOp(Lo.test.p) }) : T('pd.no', { p: pNum(Lo.test.p) }));
    const mx = Math.max.apply(null, Lo.cross.map(c => Math.max.apply(null, c.by.map(v => c.n ? v / c.n : 0))));
    const heat = v => `style="background:color-mix(in srgb,var(--primary) ${Math.round(6 + 34 * (mx ? v / mx : 0))}%,transparent)"`;
    const th = [T('c.grupo'), T('c.perd')].concat(Lo.motivos.map(m => esc(L(m.key))));
    const rows = Lo.cross.map(c => '<tr><th scope="row">' + esc(L(c.key)) + '</th><td class="num">' + num(c.n) + '</td>' + c.by.map(v => `<td class="num" ${heat(c.n ? v / c.n : 0)}>${c.n ? pct(v / c.n, 0) : '—'}</td>`).join('') + '</tr>').join('');
    cb += `<div class="tbl-wrap" tabindex="0" role="region" aria-label="${esc(T('pd.cross.h'))}"><table><caption>${esc(T('pd.cross.h'))}</caption><thead><tr>${th.map((x, i) => `<th scope="col"${i ? ' class="num"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
    h += card(T('pd.cross.h'), cb);
    $('p-perdidas').innerHTML = h;
  }

  function rTendencia(M) {
    const Tr = M.trend, S = Tr.series;
    const colRows = S.map(s => ({ label: fmonth(s.ym, true), v: s.valGan, muted: !s.complete }));
    const t1 = table([T('c.mes'), T('c.gan'), T('c.valgan'), T('c.cerr'), T('c.creadas')], S.map(s => ({ c: [esc(fmonth(s.ym)), num(s.ganadas), usd(s.valGan), num(s.cerradas), num(s.creadas)] })), T('tn.h'), [1, 2, 3, 4]);
    let h = card(T('tn.h'), `<p class="sub">${T('tn.sub', { m: Tr.n12, avg: money(Tr.avgWon12) })}</p>` + figure(T('tn.h'), cols(colRows, Tr.avgWon12, T('tn.h'), money), t1, 'fg-tn'));
    const qs = Tr.quarters.filter(q => q.n);
    if (qs.length) {
      const sig = isSig(Tr.test);
      const rows = qs.map(q => ({ label: fq(q.q) + ' (' + num(q.n) + ')', v: q.wr, lo: q.ci[0], hi: q.ci[1], hit: false }));
      const t2 = table([T('c.trim'), T('c.cerr'), T('c.gan'), T('c.wr'), T('c.ci')], qs.map(q => ({ c: [fq(q.q), num(q.n), num(q.won), pct(q.wr), pct(q.ci[0]) + ' – ' + pct(q.ci[1])] })), T('tn.q.h'), [1, 2, 3, 4]);
      h += card(T('tn.q.h'), (Tr.test ? verdict(sig, sig ? T('tn.yes', { p: pOp(Tr.test.p) }) : T('tn.no', { p: pNum(Tr.test.p) })) : '') + figure(T('tn.q.h'), dotCI(rows, M.closed.wr, T('tn.q.h')), t2, 'fg-tq') + `<p class="note">${T('tn.cens')}</p>`);
    }
    h += card(T('tn.c.h'), figure(T('tn.c.h'), cols(S.map(s => ({ label: fmonth(s.ym, true), v: s.creadas, muted: !s.complete })), null, T('tn.c.h'), v => num(v)), '', 'fg-tc'));
    $('p-tendencia').innerHTML = h;
  }

  function rDecidir(M) {
    const P = M.pipe, R = M.referral, Lo = C.lossBy(M.rows, 'pais');
    const top2 = Lo.n ? Lo.motivos.filter(m => m.key === 'Precio' || m.key === 'Sin respuesta del cliente').reduce((a, m) => a + m.n, 0) / Lo.n : null;
    const pP = M.win.pais.test, pV = M.win.vendedor.test;
    const dSig = [['pais', pP], ['vendedor', pV]].filter(x => isSig(x[1]) && !ST.F[x[0]]).map(x => dimName(x[0]));
    const opt = (cls, tag, h, txt) => `<article class="opt ${cls}"><span class="tag ${cls === 'go' ? 'on' : ''}">${tag}</span><h3>${h}</h3><p>${txt}</p></article>`;
    let o = '';
    o += P.est.n ? opt('go', T('dc.yes'), T('dc.a.h'), T('dc.a', { n: num(P.est.n), val: money(P.est.val), pond: money(P.est.pond) })) : opt('na', T('dc.na'), T('dc.a.h'), T('dc.a.none'));
    o += M.refSig ? opt('pilot', T('dc.pilot'), T('dc.b.h'), T('dc.b', { wrRef: pct(R.ref.wr), wrOtros: pct(R.otros.wr), share: pct(R.share, 0) })) : opt('na', T('dc.wait'), T('dc.b.h'), T('dc.b.none', { p: pNum(M.refTest && M.refTest.p) }));
    if (top2 != null) o += opt('next', T('dc.next'), T('dc.c.h'), T('dc.c', { x: pct(top2, 0) }));
    o += dSig.length ? opt('next', T('dc.review'), T('dc.d.h'), T('dc.d.yes', { dims: listJoin(dSig) })) : opt('no', T('dc.no'), T('dc.d.h'), T('dc.d', { pP: pNum(pP && pP.p), pV: pNum(pV && pV.p) }));
    let h = card(T('dc.h'), `<p class="sub">${T('dc.sub')}</p><div class="opts">${o}</div>`);
    h += card(T('dc.lim.h'), `<ul class="prose lim"><li>${T('dc.lim1')}</li><li>${T('dc.lim2')}</li><li>${T('dc.lim3')}</li><li>${T('dc.lim4')}</li></ul><p class="prose">${T('dc.lim.fix')}</p>`);
    h += card('', `<div class="prose close"><p>${T('dc.conf', { pRef: pOp(M.refTest && M.refTest.p) })}</p><p>${T('dc.change')}</p><p>${T('dc.step')}</p></div>`);
    $('p-decidir').innerHTML = h;
  }

  function rDatos(M) {
    const D = cur(), rep = D.rep;
    const probs = C.OPEN.map(s => { const r = D.rows.find(x => x.etapa === s); return r ? L(s) + ' ' + num(r.prob, 2) : null; }).filter(Boolean);
    const fixed = C.OPEN.every(s => new Set(D.rows.filter(x => x.etapa === s).map(x => x.prob)).size <= 1);
    let q = `<ul class="checks"><li class="ok">${T('dt.q.rows', { n: num(rep.total), ok: num(D.rows.length) })}</li>`;
    if (!rep.errors.length) q += `<li class="ok">${T('dt.q.ok')}</li>`; else rep.errors.forEach(e => q += `<li class="bad">${T('e.' + e.code, { n: num(e.n || 0), l: (e.lines || []).join(', '), c: (e.cols || []).join(', ') })}</li>`);
    if (rep.dropped) q += `<li class="bad">${T('e.dropped', { n: num(rep.dropped) })}</li>`;
    if (!rep.warnings.some(w => w.code === 'w_abierta_con_cierre')) q += `<li class="ok">${T('dt.q.close')}</li>`;
    if (!rep.warnings.some(w => w.code === 'w_sin_motivo')) q += `<li class="ok">${T('dt.q.mot')}</li>`;
    rep.warnings.forEach(w => q += `<li class="warn-i">${T('e.' + w.code, { n: num(w.n), l: w.lines.join(', ') })}</li>`);
    if (!rep.errors.some(e => e.code === 'orden')) q += `<li class="ok">${T('dt.q.ord')}</li>`;
    if (fixed) q += `<li class="info">${T('dt.q.prob', { list: probs.join(' · ') })}</li>`;
    q += '</ul>';
    let h = card(T('dt.q.h'), q);
    h += card(T('dt.m.h'), `<ul class="prose">${['dt.m1', 'dt.m2', 'dt.m3', 'dt.m4', 'dt.m5', 'dt.m6'].map(k => `<li>${T(k)}</li>`).join('')}</ul>`);
    let up = `<p class="sub">${T('dt.dl.sub', { n: C.COLS.length })}</p><div class="dl">
      <a class="btn" href="data/pipeline_comercial_demo.csv" download data-dl="csv">⤓ ${T('dt.dl1')}</a>
      <a class="btn" href="data/diccionario_pipeline_comercial.csv" download data-dl="dict">⤓ ${T('dt.dl2')}</a>
      <button type="button" class="btn solid" id="btnUp">⤒ ${T('dt.up')}</button></div>
      <div class="drop" id="drop"><p>${T('dt.drop')}</p></div>`;
    if (ST.misMsg) up += `<p class="msg ${ST.misMsg.ok ? '' : 'err'}" role="status">${ST.misMsg.ok ? T('dt.mis.ok', { f: esc(ST.misMsg.f) }) : T('dt.mis.bad', { f: esc(ST.misMsg.f) }) + ' ' + ST.misMsg.errs.map(e => T('e.' + e.code, { n: num(e.n || 0), l: (e.lines || []).join(', '), c: (e.cols || []).join(', ') })).join(' ')}</p>`;
    else if (ST.mode === 'mis' && !ST.mis) up += `<p class="msg">${T('dt.mis.none')}</p>`;
    h += card(T('dt.dl.h'), up);
    h += card(T('dt.dict.h'), table([T('c.col'), T('c.tipo2'), T('c.desc')], window.DICT.map(d => ({ c: [`<span class="mono">${d[0]}</span>`, esc(LANG === 'en' ? d[3] : d[1]), esc(LANG === 'en' ? d[4] : d[2])] })), T('dt.dict.h')));
    $('p-datos').innerHTML = h;
    bindDrop();
  }

  /* ---------- cabecera y filtros ---------- */
  function rHeader(M) {
    const D = cur(), all = D.rows, paises = C.uniques(all, 'pais');
    $('deck').innerHTML = T('hd.deck', { n: num(all.length), paises: num(paises.length), desde: fdate(M.firstDay), hasta: fdate(M.cut) });
    $('flag').innerHTML = '<span>' + T(ST.mode === 'mis' && ST.mis ? 'hd.flagMis' : 'hd.flag', { corte: fdate(M.cut) }) + '</span>';
    const opt = (k, vals) => { const s = $('f-' + k), v = ST.F[k]; s.innerHTML = `<option value="">${T('ct.todos')}</option>` + vals.map(x => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(L(x))}</option>`).join(''); };
    opt('pais', paises); opt('segmento', C.uniques(all, 'segmento')); opt('vendedor', C.uniques(all, 'vendedor'));
    const act = ['pais', 'segmento', 'vendedor'].filter(k => ST.F[k]).map(k => T('ct.' + k) + ': ' + L(ST.F[k]));
    $('fNote').textContent = act.length ? T('ct.filtro', { f: act.join(' · ') }) : '';
    $('fReset').hidden = !act.length;
    $('modeEj').setAttribute('aria-pressed', String(ST.mode === 'ej')); $('modeMis').setAttribute('aria-pressed', String(ST.mode === 'mis'));
  }
  function i18nStatic() {
    document.documentElement.lang = LANG;
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = T(el.dataset.i18n); });
    $('tabs').setAttribute('aria-label', T('tabs.aria'));
    $('footNote').textContent = T('foot.note');
    const fo = $('footOrig'); fo.textContent = T('foot.orig'); fo.href = ORIG + (LANG === 'en' ? '?lang=en' : '');
    document.querySelectorAll('.lang-opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === LANG)));
  }
  function renderAll() {
    if (!ST.ej) return;
    const M = derive(); rHeader(M);
    const empty = !M.rows.length || !M.closed.n;
    if (empty) { TABS.forEach(t => { if (t !== 'datos') $('p-' + t).innerHTML = card('', `<p class="count">${T('empty')}</p>`); }); rDatos(M); return; }
    rResumen(M); rPipeline(M); rDonde(M); rPerdidas(M); rTendencia(M); rDecidir(M); rDatos(M);
  }

  /* ---------- idioma, tema, pestañas ---------- */
  function applyTheme(t, silent) {
    document.documentElement.setAttribute('data-theme', t);
    const b = $('themeToggle'); b.textContent = t === 'dark' ? '☀️' : '🌙'; b.setAttribute('aria-pressed', String(t === 'dark')); b.setAttribute('aria-label', T(t === 'dark' ? 'theme.light' : 'theme.dark'));
    if (!silent) { store.set('jf-theme', t); track('theme_switch', { theme: t }); }
  }
  function applyLang(l, silent) {
    LANG = l === 'en' ? 'en' : 'es'; i18nStatic(); applyTheme(document.documentElement.getAttribute('data-theme') || 'light', true);
    if (!silent) {
      store.set('jf-lang', LANG); store.set('iac_lang', LANG);
      try { const u = new URL(location.href); if (LANG === 'en') u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { }
      track('lang_switch', { lang: LANG });
    }
    renderAll();
  }
  function setTab(id, o) {
    if (TABS.indexOf(id) < 0) id = 'resumen';
    ST.tab = id;
    TABS.forEach(t => { const on = t === id, b = $('t-' + t); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $('p-' + t).hidden = !on; });
    const bar = $('tabs'), b = $('t-' + id); bar.scrollLeft = Math.max(0, b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2);
    if (!o || !o.silent) { try { history.replaceState(null, '', location.pathname + location.search + (id === 'resumen' ? '' : '#' + id)); } catch (e) { } track('tab_view', { tab: id }); }
    if (o && o.focus) b.focus();
    if (o && o.scroll) { try { $('tabs').scrollIntoView({ block: 'start' }); } catch (e) { } }
  }

  /* ---------- datos ---------- */
  function load(text) { const rep = C.validate(C.parseCSV(text)); return { rows: rep.rows, rep }; }
  async function readFile(f) {
    window[GA_OFF] = true;
    let text = ''; try { text = await f.text(); } catch (e) { ST.misMsg = { ok: false, f: f.name, errs: [] }; renderAll(); return; }
    const D = load(text);
    if (!D.rep.ok || D.rep.errors.some(e => e.code === 'cols')) { ST.misMsg = { ok: false, f: f.name, errs: D.rep.errors }; renderAll(); return; }
    ST.mis = D; ST.mode = 'mis'; ST.misMsg = { ok: true, f: f.name }; ST.F = { pais: '', segmento: '', vendedor: '' };
    renderAll(); $('live').textContent = T('live.ok', { n: num(D.rows.length) });
  }
  function downloadStalled() {
    const M = ST.M; if (!M || !ST.stalled.length) return;
    const head = ['id_oportunidad', 'vendedor', 'pais', 'tipo_venta', 'etapa', 'valor_usd', 'probabilidad_crm', 'dias_abierta', 'ciclo_max_tipo', 'dias_sin_actividad', 'fecha_cierre_estimada'];
    const rows = ST.stalled.map(r => [r.id, r.vendedor, r.pais, r.tipo_venta, r.etapa, r.valor, r.prob, r.edad, M.ref[r.tipo_venta].max, r.sinAct, C.isoOf(r.estimada)]);
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob(['﻿' + C.toCSV(head, rows)], { type: 'text/csv;charset=utf-8' }));
    a.href = url; a.download = (LANG === 'en' ? 'stalled_opportunities_' : 'oportunidades_estancadas_') + C.isoOf(M.cut) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (ST.mode === 'ej') track('download', { file: 'estancadas' });
  }
  function bindDrop() {
    const d = $('drop'); if (!d) return;
    d.addEventListener('dragover', e => { e.preventDefault(); d.classList.add('over'); });
    d.addEventListener('dragleave', () => d.classList.remove('over'));
    d.addEventListener('drop', e => { e.preventDefault(); d.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) readFile(f); });
  }

  function bind() {
    $('langToggle').addEventListener('click', e => { const o = e.target.closest('.lang-opt'); if (o) applyLang(o.dataset.lang, false); });
    $('themeToggle').addEventListener('click', () => applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
    $('tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) setTab(b.dataset.tab); });
    $('tabs').addEventListener('keydown', e => {
      const i = TABS.indexOf(ST.tab); let j = null;
      if (e.key === 'ArrowRight') j = (i + 1) % TABS.length; else if (e.key === 'ArrowLeft') j = (i + TABS.length - 1) % TABS.length; else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = TABS.length - 1;
      if (j != null) { e.preventDefault(); setTab(TABS[j], { focus: true }); }
    });
    let lastW = chartW(), rt = null;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const w = chartW(); if (Math.abs(w - lastW) > 30) { lastW = w; renderAll(); } }, 150); });
    window.addEventListener('hashchange', () => setTab(location.hash.slice(1), { silent: true }));
    ['pais', 'segmento', 'vendedor'].forEach(k => $('f-' + k).addEventListener('change', e => { ST.F[k] = e.target.value; renderAll(); if (ST.mode === 'ej') track('filter', { dim: k }); }));
    $('fReset').addEventListener('click', () => { ST.F = { pais: '', segmento: '', vendedor: '' }; renderAll(); });
    $('modeEj').addEventListener('click', () => { ST.mode = 'ej'; ST.F = { pais: '', segmento: '', vendedor: '' }; renderAll(); });
    $('modeMis').addEventListener('click', () => { window[GA_OFF] = true; ST.mode = 'mis'; if (ST.mis) { ST.F = { pais: '', segmento: '', vendedor: '' }; } renderAll(); if (!ST.mis) setTab('datos'); });
    $('fileInput').addEventListener('change', e => { const f = e.target.files[0]; if (f) readFile(f); e.target.value = ''; });
    document.addEventListener('click', e => {
      const g = e.target.closest('[data-go]'); if (g) { setTab(g.dataset.go, { scroll: true }); return; }
      const d = e.target.closest('[data-dim]'); if (d) { ST.dim = d.dataset.dim; rDonde(ST.M); const b = document.querySelector(`[data-dim="${ST.dim}"]`); b && b.focus(); if (ST.mode === 'ej') track('dim_change', { dim: ST.dim }); return; }
      const dl = e.target.closest('[data-dimloss]'); if (dl) { ST.dimLoss = dl.dataset.dimloss; ST.M.loss = C.lossBy(ST.M.rows, ST.dimLoss); rPerdidas(ST.M); const b = document.querySelector(`[data-dimloss="${ST.dimLoss}"]`); b && b.focus(); return; }
      if (e.target.closest('#dlStalled')) { downloadStalled(); return; }
      if (e.target.closest('#btnUp')) { $('fileInput').click(); return; }
      const a = e.target.closest('[data-dl]'); if (a && ST.mode === 'ej') track('download', { file: a.dataset.dl });
    });
  }

  function init() {
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light', true);
    i18nStatic(); bind();
    ST.ej = load(window.PIPELINE_DEMO_CSV || '');
    renderAll();
    setTab(location.hash.slice(1) || 'resumen', { silent: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
