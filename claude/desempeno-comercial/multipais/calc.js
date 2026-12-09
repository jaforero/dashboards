/* /claude/desempeno-comercial/multipais/ · cálculo puro (sin DOM).
   Todo lo que el tablero muestra sale de estas funciones; se prueban contra Python en tools/ del PR.
   Convenciones:
   - Fechas como número de día UTC (dayNum). La fecha de corte es la última fecha presente en los datos,
     nunca la fecha del navegador: el tablero describe el archivo, no "hoy".
   - Win rate = ganadas / cerradas (ganadas + perdidas). Las abiertas no cuentan.
   - "Estancada" = abierta con más días desde su creación que el ciclo más largo de cualquier oportunidad
     cerrada del mismo tipo de venta (referencia tomada de todo el archivo, no del filtro). */
(function (root) {
  'use strict';

  const COLS = ['id_oportunidad', 'cliente_id', 'fecha_creacion', 'vendedor', 'pais', 'sector', 'segmento', 'tipo_venta',
    'canal_origen', 'etapa', 'probabilidad_crm', 'valor_usd', 'fecha_cierre_estimada', 'fecha_ultima_actividad',
    'fecha_cierre_real', 'motivo_perdida'];
  const OPEN = ['Prospecto', 'Calificado', 'Propuesta', 'Negociación'];
  const STAGES = OPEN.concat(['Ganada', 'Perdida']);
  const MOTIVOS = ['Precio', 'Sin respuesta del cliente', 'Eligió competidor', 'Sin presupuesto', 'Timing / postergó'];
  const DIMS = ['canal_origen', 'pais', 'vendedor', 'sector', 'tipo_venta', 'segmento'];
  const DEFAULTS = { sinActividad: 30, minGrupo: 30 };

  /* ---------- lectura ---------- */
  function parseCSV(text) {
    text = String(text || '').replace(/^﻿/, '');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === ';') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
      else f += c;
    }
    row.push(f); if (row.some(x => x.trim() !== '')) rows.push(row);
    const header = (rows.shift() || []).map(h => h.trim().toLowerCase());
    return { header, rows };
  }
  function dayNum(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim()); if (!m) return null;
    const d = Date.UTC(+m[1], +m[2] - 1, +m[3]); const back = new Date(d);
    if (back.getUTCMonth() !== +m[2] - 1 || back.getUTCDate() !== +m[3]) return null;
    return Math.round(d / 864e5);
  }
  const isoOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const monthOf = n => isoOf(n).slice(0, 7);
  const quarterOf = n => { const s = isoOf(n); return s.slice(0, 4) + '-T' + (Math.floor((+s.slice(5, 7) - 1) / 3) + 1); };

  /* Valida y normaliza. Devuelve { ok, rows, errors[], warnings[] }. Una fila con error se descarta y se cuenta. */
  function validate(parsed) {
    const errors = [], warnings = [], idx = {};
    const missing = COLS.filter(c => parsed.header.indexOf(c) < 0);
    if (missing.length) return { ok: false, rows: [], errors: [{ code: 'cols', cols: missing }], warnings, dropped: 0, total: parsed.rows.length };
    COLS.forEach(c => idx[c] = parsed.header.indexOf(c));
    const rows = [], seen = new Set(); const bad = {};
    const flag = (code, i) => { (bad[code] = bad[code] || []).push(i + 2); };
    parsed.rows.forEach((r, i) => {
      const g = c => String(r[idx[c]] == null ? '' : r[idx[c]]).trim();
      const o = {
        id: g('id_oportunidad'), cliente: g('cliente_id'), vendedor: g('vendedor'), pais: g('pais'), sector: g('sector'),
        segmento: g('segmento'), tipo_venta: g('tipo_venta'), canal_origen: g('canal_origen'), etapa: g('etapa'),
        prob: Number(g('probabilidad_crm').replace(',', '.')), valor: Number(g('valor_usd').replace(',', '.')),
        creada: dayNum(g('fecha_creacion')), estimada: dayNum(g('fecha_cierre_estimada')),
        ultima: dayNum(g('fecha_ultima_actividad')), cerrada: g('fecha_cierre_real') ? dayNum(g('fecha_cierre_real')) : null,
        motivo: g('motivo_perdida') || null,
      };
      if (!o.id) return flag('id', i);
      if (seen.has(o.id)) return flag('dup', i);
      if (STAGES.indexOf(o.etapa) < 0) return flag('etapa', i);
      if (o.creada == null || o.ultima == null || o.estimada == null) return flag('fecha', i);
      if (!Number.isFinite(o.valor) || o.valor < 0) return flag('valor', i);
      if (!Number.isFinite(o.prob) || o.prob < 0 || o.prob > 1) return flag('prob', i);
      o.won = o.etapa === 'Ganada'; o.lost = o.etapa === 'Perdida'; o.closed = o.won || o.lost; o.open = !o.closed;
      if (o.closed && o.cerrada == null) return flag('cierre', i);
      if (o.open && o.cerrada != null) flag('w_abierta_con_cierre', i);
      if (o.lost && !o.motivo) flag('w_sin_motivo', i);
      if (o.closed && o.cerrada < o.creada) return flag('orden', i);
      seen.add(o.id); rows.push(o);
    });
    Object.keys(bad).forEach(k => (k.indexOf('w_') === 0 ? warnings : errors).push({ code: k, n: bad[k].length, lines: bad[k].slice(0, 8) }));
    return { ok: rows.length > 0, rows, errors, warnings, dropped: parsed.rows.length - rows.length, total: parsed.rows.length };
  }

  /* ---------- estadística ---------- */
  function wilson(k, n, z) {
    z = z || 1.959964; if (!n) return [0, 0];
    const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }
  function lgamma(x) {
    const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
    for (let j = 0; j < 6; j++) s += g[j] / ++y; return -t + Math.log(2.5066282746310005 * s / x);
  }
  /* Q(a,x) = 1 − P(a,x), función gamma incompleta regularizada superior (Numerical Recipes). */
  function gammaQ(a, x) {
    if (x <= 0) return 1;
    if (x < a + 1) { let ap = a, s = 1 / a, d = s; for (let n = 0; n < 500; n++) { ap++; d *= x / ap; s += d; if (Math.abs(d) < Math.abs(s) * 1e-14) break; } return 1 - s * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
    let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-14) break; }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  /* Prueba chi-cuadrado de independencia sobre una tabla (filas × columnas) de conteos. */
  function chi2(table) {
    const R = table.length, K = R ? table[0].length : 0; if (R < 2 || K < 2) return null;
    const rs = table.map(r => r.reduce((a, b) => a + b, 0)), cs = table[0].map((_, j) => table.reduce((a, r) => a + r[j], 0)), N = rs.reduce((a, b) => a + b, 0);
    if (!N) return null;
    const rows = table.filter((_, i) => rs[i] > 0), colsKeep = cs.map(v => v > 0);
    const r2 = rows.length, k2 = colsKeep.filter(Boolean).length; if (r2 < 2 || k2 < 2) return null;
    let x = 0, low = 0, cells = 0;
    table.forEach((r, i) => { if (!rs[i]) return; r.forEach((o, j) => { if (!cs[j]) return; const e = rs[i] * cs[j] / N; cells++; if (e < 5) low++; x += (o - e) * (o - e) / e; }); });
    const df = (r2 - 1) * (k2 - 1);
    return { x2: x, df, p: gammaQ(df / 2, x / 2), lowShare: cells ? low / cells : 0 };
  }

  /* ---------- modelo ---------- */
  function cutOf(rows) { let m = -Infinity; rows.forEach(r => { m = Math.max(m, r.creada, r.ultima, r.cerrada == null ? -Infinity : r.cerrada); }); return m; }
  /* Referencias de ciclo por tipo de venta (de todo el archivo): máximo y percentil 90 de días creación→cierre. */
  function cycleRef(rows) {
    const by = {};
    rows.filter(r => r.closed).forEach(r => { (by[r.tipo_venta] = by[r.tipo_venta] || []).push(r.cerrada - r.creada); });
    const out = {};
    Object.keys(by).forEach(t => { const v = by[t].slice().sort((a, b) => a - b); out[t] = { n: v.length, max: v[v.length - 1], p50: quant(v, 0.5), p90: quant(v, 0.9) }; });
    return out;
  }
  function quant(sorted, q) { if (!sorted.length) return null; const h = (sorted.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h); return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo); }
  const sum = (a, f) => a.reduce((s, r) => s + f(r), 0);

  function applyFilter(rows, F) { return rows.filter(r => (!F.pais || r.pais === F.pais) && (!F.segmento || r.segmento === F.segmento) && (!F.vendedor || r.vendedor === F.vendedor)); }

  function winBy(rows, dim) {
    const closed = rows.filter(r => r.closed), g = {};
    closed.forEach(r => { const k = r[dim]; const o = g[k] = g[k] || { key: k, n: 0, won: 0, valCerr: 0, valGan: 0 }; o.n++; o.valCerr += r.valor; if (r.won) { o.won++; o.valGan += r.valor; } });
    const groups = Object.keys(g).map(k => { const o = g[k]; o.wr = o.won / o.n; o.ci = wilson(o.won, o.n); o.wrVal = o.valCerr ? o.valGan / o.valCerr : 0; return o; }).sort((a, b) => b.wr - a.wr || b.n - a.n);
    const test = chi2(groups.map(o => [o.won, o.n - o.won]));
    return { dim, groups, test };
  }
  function lossBy(rows, dim) {
    const lost = rows.filter(r => r.lost && r.motivo);
    const mot = MOTIVOS.concat(Array.from(new Set(lost.map(r => r.motivo))).filter(m => MOTIVOS.indexOf(m) < 0));
    const tot = mot.map(m => { const s = lost.filter(r => r.motivo === m); return { key: m, n: s.length, val: sum(s, r => r.valor) }; }).filter(o => o.n).sort((a, b) => b.n - a.n);
    const keys = Array.from(new Set(lost.map(r => r[dim]))).sort();
    const cross = keys.map(k => { const s = lost.filter(r => r[dim] === k); return { key: k, n: s.length, by: tot.map(m => s.filter(r => r.motivo === m.key).length) }; });
    return { n: lost.length, val: sum(lost, r => r.valor), motivos: tot, cross, test: chi2(cross.map(c => c.by)) };
  }
  function pipeline(rows, ref, cut, P) {
    P = P || DEFAULTS;
    const open = rows.filter(r => r.open).map(r => {
      const rf = ref[r.tipo_venta] || null, edad = cut - r.creada;
      return Object.assign({}, r, {
        edad, sinAct: cut - r.ultima, pond: r.valor * r.prob,
        estancada: !!rf && edad > rf.max, riesgo: !!rf && edad > rf.p90 && edad <= rf.max,
        vencida: r.estimada < cut, inactiva: cut - r.ultima > P.sinActividad,
      });
    });
    const byStage = OPEN.map(s => { const x = open.filter(r => r.etapa === s); return { key: s, n: x.length, val: sum(x, r => r.valor), pond: sum(x, r => r.pond), edadMed: med(x.map(r => r.edad)), est: x.filter(r => r.estancada).length }; });
    const est = open.filter(r => r.estancada), sana = open.filter(r => !r.estancada);
    const closed = rows.filter(r => r.closed), won = closed.filter(r => r.won);
    const wr = closed.length ? won.length / closed.length : null;
    const top = sana.slice().sort((a, b) => b.valor - a.valor);
    const pondSana = sum(sana, r => r.pond);
    return {
      open, byStage, n: open.length, val: sum(open, r => r.valor), pond: sum(open, r => r.pond),
      est: { n: est.length, val: sum(est, r => r.valor), pond: sum(est, r => r.pond), byVend: countBy(est, 'vendedor'), byStage: countBy(est, 'etapa') },
      riesgo: { n: open.filter(r => r.riesgo).length, val: sum(open.filter(r => r.riesgo), r => r.valor) },
      vencidas: { n: open.filter(r => r.vencida).length, val: sum(open.filter(r => r.vencida), r => r.valor) },
      inactivas: { n: open.filter(r => r.inactiva).length, val: sum(open.filter(r => r.inactiva), r => r.valor) },
      sana: { n: sana.length, val: sum(sana, r => r.valor), pond: pondSana, hist: wr == null ? null : sum(sana, r => r.valor) * wr },
      probMedia: sum(open, r => r.valor) ? sum(open, r => r.pond) / sum(open, r => r.valor) : null,
      wr, top1: top[0] || null, top1Share: top[0] && pondSana ? top[0].pond / pondSana : null,
    };
  }
  function med(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return quant(s, 0.5); }
  function countBy(a, k) { const o = {}; a.forEach(r => o[r[k]] = (o[r[k]] || 0) + 1); return Object.keys(o).map(x => ({ key: x, n: o[x] })).sort((p, q) => q.n - p.n || (p.key < q.key ? -1 : 1)); }

  function trend(rows, cut) {
    const closed = rows.filter(r => r.closed);
    const months = []; const first = Math.min.apply(null, rows.map(r => r.creada));
    let m = monthOf(first); const last = monthOf(cut);
    while (m <= last) { months.push(m); const y = +m.slice(0, 4), mo = +m.slice(5, 7); m = mo === 12 ? (y + 1) + '-01' : y + '-' + String(mo + 1).padStart(2, '0'); }
    const lastDay = ym => { const y = +ym.slice(0, 4), mo = +ym.slice(5, 7); return Math.round(Date.UTC(y, mo, 0) / 864e5); };
    const series = months.map(ym => {
      const c = closed.filter(r => monthOf(r.cerrada) === ym);
      return { ym, complete: lastDay(ym) <= cut, creadas: rows.filter(r => monthOf(r.creada) === ym).length, ganadas: c.filter(r => r.won).length, cerradas: c.length, valGan: sum(c.filter(r => r.won), r => r.valor) };
    });
    const qs = Array.from(new Set(closed.map(r => quarterOf(r.cerrada)))).sort();
    const quarters = qs.map(q => { const c = closed.filter(r => quarterOf(r.cerrada) === q), k = c.filter(r => r.won).length; return { q, n: c.length, won: k, wr: c.length ? k / c.length : null, ci: wilson(k, c.length) }; });
    const comp = series.filter(s => s.complete), last12 = comp.slice(-12);
    return { series, quarters, test: chi2(quarters.map(q => [q.won, q.n - q.won])), avgWon12: last12.length ? sum(last12, s => s.valGan) / last12.length : null, n12: last12.length };
  }

  /* Contrafactual simple del canal: diferencia de win rate entre Referido y el resto, con IC por Wilson para cada lado. */
  function referral(rows) {
    const c = rows.filter(r => r.closed), a = c.filter(r => r.canal_origen === 'Referido'), b = c.filter(r => r.canal_origen !== 'Referido');
    const ka = a.filter(r => r.won).length, kb = b.filter(r => r.won).length;
    return { ref: { n: a.length, won: ka, wr: a.length ? ka / a.length : null, ci: wilson(ka, a.length) }, otros: { n: b.length, won: kb, wr: b.length ? kb / b.length : null, ci: wilson(kb, b.length) },
      share: rows.length ? rows.filter(r => r.canal_origen === 'Referido').length / rows.length : null };
  }

  function build(all, F, P) {
    const cut = cutOf(all), ref = cycleRef(all), rows = applyFilter(all, F || {});
    const closed = rows.filter(r => r.closed), won = closed.filter(r => r.won);
    const k = won.length, n = closed.length;
    return {
      cut, ref, rows, nAll: all.length, n: rows.length,
      closed: { n, won: k, lost: n - k, wr: n ? k / n : null, ci: wilson(k, n), valGan: sum(won, r => r.valor), valCerr: sum(closed, r => r.valor) },
      pipe: pipeline(rows, ref, cut, P), trend: trend(rows, cut), referral: referral(rows),
      firstDay: Math.min.apply(null, all.map(r => r.creada)),
    };
  }
  function uniques(rows, k) { return Array.from(new Set(rows.map(r => r[k]))).sort((a, b) => a.localeCompare(b, 'es')); }
  function toCSV(header, rows) { const e = v => { const s = v == null ? '' : String(v); return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; return [header].concat(rows).map(r => r.map(e).join(',')).join('\r\n'); }

  root.PipeCalc = { COLS, OPEN, STAGES, MOTIVOS, DIMS, DEFAULTS, parseCSV, validate, dayNum, isoOf, monthOf, quarterOf, wilson, chi2, gammaQ, cutOf, cycleRef, applyFilter, winBy, lossBy, pipeline, trend, referral, build, uniques, toCSV };
})(typeof window !== 'undefined' ? window : globalThis);
