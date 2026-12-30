/* /inflacion-latam/ · Lógica de la página. Sin dependencias: los gráficos son SVG y tablas propias.
   Regla de la pieza: ninguna cifra está escrita aquí; todo sale de inflation-data.js, que genera tools/build_data.py. */
"use strict";
const $=id=>document.getElementById(id);
const TR=window.TR_EN||{};
let LANG='es';
const T=s=>{if(LANG!=='en'||s==null)return s;const v=TR[s];return v!==undefined?v:s;};
const F=(s,o)=>T(s).replace(/\{(\w+)\}/g,(m,k)=>(o&&o[k]!==undefined)?o[k]:m);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LOC=()=>LANG==='en'?'en-US':'es-CO';
const safeStore={get(k){try{return localStorage.getItem(k);}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
const track_=(n,p)=>{if(typeof track==='function')track(n,p);};

const D=window.INFL,Y=D.years,Y0=Y[0],Y1=Y[Y.length-1],BY={};
D.countries.forEach(c=>{BY[c.iso]=c;});
const FIX={};D.fixes.forEach(f=>{FIX[f.iso+f.y]=f;});
const val=(i,y)=>{const v=BY[i].v[y-Y0];return v===undefined?null:v;};
const flag=(i,y)=>BY[i].f[y-Y0];
const nm=i=>LANG==='en'?BY[i].en:BY[i].es;
const LIMIT=5;   // umbral de lectura de toda la pieza: 5 % anual

/* ---------- Formato ---------- */
const num=(v,a,b)=>Math.abs(v)<1e-9?(0).toLocaleString(LOC(),{minimumFractionDigits:a,maximumFractionDigits:b}):v.toLocaleString(LOC(),{minimumFractionDigits:a,maximumFractionDigits:b,useGrouping:'always'}).replace('-','−');
const pctS=()=>LANG==='en'?'%':'\u00a0%';
const p1=v=>v==null?'—':num(v,1,1)+pctS();
const p2=v=>v==null?'—':num(v,1,2)+pctS();
const lim=()=>LIMIT+pctS();
const pp=(d,sign)=>(sign===false?num(Math.abs(d),1,1):(d>0?'+':'')+num(d,1,1))+'\u00a0pp';
const list=a=>{if(a.length<2)return a.join('');const last=a[a.length-1],c=T('y'),e=(LANG==='es'&&/^(i|hi)/i.test(last))?'e':c;return a.slice(0,-1).join(', ')+' '+e+' '+last;};

/* ---------- Estadística ---------- */
const sorted=a=>a.slice().sort((x,y)=>x-y);
const quant=(a,q)=>{const s=sorted(a);if(!s.length)return null;const p=(s.length-1)*q,i=Math.floor(p);return s[i]+(p-i)*((s[i+1]===undefined?s[i]:s[i+1])-s[i]);};
const yearVals=y=>D.countries.map(c=>val(c.iso,y)).filter(v=>v!=null);
const REG=Y.map(y=>{const a=yearVals(y);return {y,n:a.length,q1:quant(a,.25),med:quant(a,.5),q3:quant(a,.75),low:a.filter(v=>v<LIMIT).length};});
const reg=y=>REG[y-Y0];
const ownMed=i=>quant(BY[i].v.filter(v=>v!=null),.5);
const cum=(i,a,b)=>{let x=1;for(let y=a+1;y<=b;y++){const v=val(i,y);if(v==null)return null;x*=1+v/100;}return x;};
const delta=(i,y)=>{if(y<=Y0)return null;const a=val(i,y-1),b=val(i,y);return a==null||b==null?null:b-a;};

/* ---------- Tramos y color ---------- */
const BANDS=[['Menos de 0 %, deflación',0],['0 a 3 %',3],['3 a 5 %',5],['5 a 10 %',10],['10 a 50 %',50],['50 % o más',Infinity]];
const band=v=>v<0?0:v<3?1:v<5?2:v<10?3:v<50?4:5;
const bandLegend=()=>BANDS.map((b,k)=>`<span class="lg"><span class="sw" style="background:var(--b${k})"></span>${esc(T(b[0]))}</span>`).join('')+`<span class="lg"><svg width="18" height="12" aria-hidden="true"><rect width="18" height="12" rx="3" fill="url(#hatch)"></rect></svg>${esc(T('Sin dato'))}</span>`;

const S={tab:'panorama',year:Y1,country:'COL',compare:'',sort:'level',tol:5,c:{amt:100,iso:'COL',from:2019,to:Y1},play:null};

/* ---------- Idioma y tema ---------- */
function i18nStatic(){
  document.documentElement.lang=LANG;
  document.querySelectorAll('[data-i18n]').forEach(n=>{if(n.dataset.es==null)n.dataset.es=n.textContent.trim();n.textContent=T(n.dataset.es);});
  document.querySelectorAll('.lang-opt').forEach(o=>o.setAttribute('aria-pressed',String(o.dataset.lang===LANG)));
  document.title=LANG==='en'?(TR.__title||window.__titleEs):window.__titleEs;
  $('map').setAttribute('aria-label',T('Mapa de inflación de América Latina'));
  $('langToggle').setAttribute('aria-label',T('Idioma'));
  $('tabs').setAttribute('aria-label',T('Análisis disponibles'));
}
function applyTheme(t,silent){
  document.documentElement.setAttribute('data-theme',t);
  const b=$('themeToggle');b.textContent=t==='dark'?'☀️':'🌙';b.setAttribute('aria-pressed',String(t==='dark'));
  b.setAttribute('aria-label',T(t==='dark'?'Cambiar a tema claro':'Cambiar a tema oscuro'));
  if(!silent)safeStore.set('jf-theme',t);
}
function applyLang(l){
  LANG=l==='en'?'en':'es';i18nStatic();applyTheme(document.documentElement.getAttribute('data-theme')||'light',true);
  safeStore.set('jf-lang',LANG);safeStore.set('iac_lang',LANG);
  setQuery('lang',LANG==='en'?'en':null);track_('lang_switch',{lang:LANG});renderAll();
}
function setQuery(k,v){try{const u=new URL(location.href);if(v)u.searchParams.set(k,v);else u.searchParams.delete(k);history.replaceState(null,'',u.pathname+u.search+u.hash);}catch(e){}}

/* ---------- Pestañas: cada una se dibuja al abrirse, porque un gráfico oculto no conoce su ancho ---------- */
const TABS=['panorama','historia','pais','decidir','fuentes'];
const dirty=new Set(TABS);
const RENDER={panorama(){renderPanorama();renderRegion();},historia(){renderHeat();renderFinds();},pais:()=>renderCountry(),decidir(){renderQuad();renderReview();renderCalc();},fuentes:()=>renderSources()};
const flush=()=>{if(dirty.delete(S.tab))RENDER[S.tab]();};
const touch=(...t)=>{(t.length?t:TABS).forEach(x=>dirty.add(x));flush();};
const renderAll=()=>{fillSelects();touch();};
const hashTab=()=>{const h=location.hash.slice(1);return TABS.includes(h)?h:'panorama';};
function tabDom(id){
  TABS.forEach(t=>{const on=t===id,b=$('t-'+t);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;$('p-'+t).hidden=!on;});
  const bar=$('tabs'),b=$('t-'+id);bar.scrollTo({left:Math.max(0,b.offsetLeft-(bar.clientWidth-b.offsetWidth)/2)});
}
function setTab(id,push){
  if(!TABS.includes(id)||id===S.tab)return;
  stopPlay();hideTip();S.tab=id;tabDom(id);flush();
  const top=$('tabs').offsetTop;if(scrollY>top)scrollTo(0,top);
  if(push!==false)try{history.pushState(null,'',location.pathname+location.search+'#'+id);}catch(e){}
  track_('tab_view',{tab:id});
}
function pickCountry(i,go){S.country=i;if(S.compare===i)S.compare='';setQuery('pais',i);touch('pais','panorama','historia');fillSelects();if(go)setTab('pais');track_('country_select',{country:i});}

/* ---------- Globo de detalle ---------- */
function showTip(html,x,y){const t=$('tip');t.innerHTML=html;t.style.display='block';const r=t.getBoundingClientRect();
  t.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x+14))+'px';t.style.top=(y-r.height-12<8?y+16:y-r.height-12)+'px';}
const hideTip=()=>{$('tip').style.display='none';};
function cellTip(i,y){
  const v=val(i,y),f=FIX[i+y],d=delta(i,y);
  let h=`<b>${esc(nm(i))}, ${y}</b><br>${v==null?esc(T('Sin dato')):p2(v)}`;
  if(d!=null)h+=`<br>${esc(F('{d} frente a {y}',{d:pp(d),y:y-1}))}`;
  if(f&&f.t!=='promedio')h+=`<br>${esc(F('El dataset decía {a}.',{a:p2(f.a)}))} ${esc(f[LANG])}.`;
  else if(f)h+=`<br>${esc(f[LANG])}.`;
  else if(v==null)h+=`<br>${esc(T('El dataset empieza en 2009.'))}`;
  return h;
}

/* ---------- Panorama ---------- */
function buildMap(){
  const M=window.LATAM_MAP,svg=$('map');svg.setAttribute('viewBox',M.viewBox);
  $('ctxLayer').innerHTML=(M.context||[]).map(d=>`<path class="ctx" d="${d}"></path>`).join('');
  $('countryLayer').innerHTML=Object.keys(M.paths).map(i=>BY[i]?`<path class="c" data-i="${i}" tabindex="0" role="button" d="${M.paths[i]}"></path>`:`<path class="nd" d="${M.paths[i]}"></path>`).join('');
}
/* el rótulo de Perú se corre hacia la costa para no pisar la frontera con Brasil */
const LABEL_AT={PER:[320,312],PRY:[455,447]};
const MAP_LABELS=['MEX','COL','VEN','PER','BRA','BOL','ARG','PRY'];
function renderPanorama(){
  const y=S.year,r=reg(y),iso=D.countries.map(c=>c.iso).filter(i=>val(i,y)!=null).sort((a,b)=>val(b,y)-val(a,y));
  $('yearOut').textContent=y;$('yearRange').value=y;
  $('playBtn').textContent=S.play?T('Pausar'):T('▶ Recorrer');
  $('h-pan').textContent=F(r.low?(r.low===1?'En {y}, solo un país de {m} cerró por debajo de {l}':'En {y}, {n} de {m} países cerraron por debajo de {l}'):'En {y}, ninguno de los {m} países cerró por debajo de {l}',{y,n:r.low,m:r.n,l:lim()});
  const hi=iso.filter(i=>val(i,y)>=10),neg=iso.filter(i=>val(i,y)<0);
  const say=a=>list(a.map(i=>`<b>${esc(nm(i))}</b> (${p1(val(i,y))})`));
  $('panLead').innerHTML=[hi.length?(hi.length>6?F('{n} superaron 10 %, con {l} al frente.',{n:hi.length,l:say(hi.slice(0,3))}):F('Por encima de 10 %: {l}.',{l:say(hi)})):T('Ninguno superó 10 %.'),
    neg.length?F('Con precios a la baja: {l}.',{l:say(neg)}):''].filter(Boolean).join(' ');
  const comp=iso.filter(i=>delta(i,y)!=null),up=comp.filter(i=>delta(i,y)>0).length;
  const prev=y>Y0?reg(y-1):null,top=iso[0],bot=iso[iso.length-1];
  const kp=[[T('Mediana regional'),p1(r.med),prev?F('{d} frente a {y}',{d:pp(r.med-prev.med),y:y-1}):F('{n} países con dato',{n:r.n})],
    [T('Mitad central de la región'),F('{a} a {b}',{a:p1(r.q1),b:p1(r.q3)}),T('Ahí está la mitad de los países')],
    [T('Países que aceleraron'),comp.length?F('{a} de {b}',{a:up,b:comp.length}):'—',comp.length?F('frente a {y}',{y:y-1}):T('No hay año anterior')],
    [T('De la más baja a la más alta'),F('{a} a {b}',{a:p1(val(bot,y)),b:p1(val(top,y))}),nm(bot)+' · '+nm(top)]];
  $('panKpis').innerHTML=kp.map(k=>`<div class="kpi"><span class="k">${esc(k[0])}</span><b>${esc(k[1])}</b><span class="s">${esc(k[2])}</span></div>`).join('');
  // mapa
  document.querySelectorAll('#countryLayer path.c').forEach(p=>{const i=p.dataset.i,v=val(i,y);
    p.style.fill=v==null?'url(#hatch)':`var(--b${band(v)})`;p.classList.toggle('sel',i===S.country);
    p.setAttribute('aria-label',nm(i)+': '+(v==null?T('Sin dato'):p1(v)));});
  $('labelLayer').innerHTML=MAP_LABELS.filter(i=>val(i,y)!=null).map(i=>{const l=LABEL_AT[i]||window.LATAM_MAP.labels[i],v=val(i,y);return `<text x="${l[0]}" y="${l[1]+6}" fill="var(--i${band(v)})">${Math.abs(v)>=1000?num(v,0,0):num(v,1,1)}</text>`;}).join('');
  $('mapLegend').innerHTML=bandLegend();
  // ranking
  const caps=[10,15,20,30,50,100],cap=caps.find(c=>c>=1.15*r.q3)||100,lo=Math.min(0,Math.floor(val(bot,y))),W=cap-lo,X=v=>(v-lo)/W*100;
  let cut=0;
  $('rank').innerHTML=iso.map(i=>{const v=val(i,y),d=delta(i,y),over=v>cap;if(over)cut++;
    const L=X(Math.min(0,v)),R=X(Math.min(cap,Math.max(0,v)));
    return `<li><button type="button" class="rrow${i===S.country?' sel':''}" data-i="${i}"><span class="n">${esc(nm(i))}</span><span class="track" aria-hidden="true"><span class="five" style="left:${X(LIMIT)}%"></span><span class="bar${v<0?' neg':''}${over?' cut':''}" style="left:${L}%;width:${R-L}%;background:var(--b${band(v)});${band(v)===1?'box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--text) 22%,transparent)':''}"></span><span class="zero" style="left:${X(0)}%"></span></span><span class="v">${p2(v)}</span><span class="d">${d==null?'—':(Math.abs(d)<.05?'= ':d>0?'▲ ':'▼ ')+pp(d,false)}</span></button></li>`;}).join('');
  $('rankRef').innerHTML=`<i style="left:${X(LIMIT)}%">${lim()}</i>`;
  $('rankPrev').textContent=y>Y0?F('vs. {y}',{y:y-1}):'';
  const miss=D.countries.filter(c=>val(c.iso,y)==null).map(c=>nm(c.iso));
  $('rankNote').textContent=[cut?F('Las barras con corte pasan de {c} y no están a escala; su cifra es exacta.',{c:cap+pctS()}):'',miss.length?F('Sin dato en {y}: {l}.',{y,l:list(miss)}):'',T('Toca un país para ver su historia.')].filter(Boolean).join(' ');
}
function stopPlay(){if(S.play){clearInterval(S.play);S.play=null;$('playBtn').textContent=T('▶ Recorrer');}}
function setYear(y){S.year=y;touch('panorama');}

/* ---------- SVG: utilidades ---------- */
const CV=document.createElement('canvas').getContext('2d');
const textW=(s,fs)=>{CV.font=`700 ${fs}px 'Igra Sans',Arial,sans-serif`;return CV.measureText(s).width;};
const boxW=el=>Math.max(280,Math.floor(el.clientWidth));
const path=pts=>{let d='',pen=false;pts.forEach(p=>{if(!p){pen=false;return;}d+=(pen?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1);pen=true;});return d;};
const TICKS=[-5,-2,0,2,5,10,25,50,100,250,500,1000,5000,10000,50000,100000];
function scaleY(lo,hi,log,h,m){
  const f=log?v=>Math.sign(v)*Math.log10(1+Math.abs(v)/2):v=>v;
  const a=f(lo),b=f(hi),at=v=>m.t+(b-f(v))/(b-a)*(h-m.t-m.b);
  let t;
  if(log){t=TICKS.filter(v=>v>=lo&&v<=hi);const out=[];t.forEach(v=>{if(!out.length||Math.abs(at(v)-at(out[out.length-1]))>=20||v===0){if(v===0&&out.length&&Math.abs(at(v)-at(out[out.length-1]))<20)out.pop();out.push(v);}});t=out;}
  else{const st=[1,2,5,10,20].find(s=>(hi-lo)/s<=7)||20;t=[];for(let v=Math.ceil(lo/st)*st;v<=hi+1e-9;v+=st)t.push(v);}
  return {at,t};
}
function xTicks(w,m){const n=Math.max(3,Math.floor((w-m.l-m.r)/58)),st=Math.max(1,Math.ceil(18/n));const o=[];for(let y=Y1;y>=Y0;y-=st)o.unshift(y);return o;}
function frame(w,h,m,sc,X){
  return sc.t.map(v=>`<line class="${v===0?'ax':'gl'}" x1="${m.l}" x2="${w-m.r}" y1="${sc.at(v)}" y2="${sc.at(v)}"></line><text x="${m.l-8}" y="${sc.at(v)+4}" text-anchor="end">${num(v,0,0)}${pctS()}</text>`).join('')+
    xTicks(w,m).map(y=>`<text x="${X(y)}" y="${h-6}" text-anchor="middle">${y}</text>`).join('');
}
function hoverYears(el,w,h,m,X,html){
  const svg=el.querySelector('svg'),ln=svg.querySelector('.cross');
  const mv=e=>{const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)*w/r.width,y=Math.max(Y0,Math.min(Y1,Math.round(Y0+(x-m.l)/(w-m.l-m.r)*(Y1-Y0))));
    ln.setAttribute('x1',X(y));ln.setAttribute('x2',X(y));ln.style.display='';showTip(html(y),e.clientX,e.clientY);};
  svg.addEventListener('pointermove',mv);svg.addEventListener('pointerdown',mv);
  svg.addEventListener('pointerleave',()=>{ln.style.display='none';hideTip();});
}
/* Separa las etiquetas del final de las líneas si quedan encima unas de otras */
function spread(a,min){a.sort((p,q)=>p.y-q.y);for(let k=1;k<a.length;k++)if(a[k].y-a[k-1].y<min)a[k].y=a[k-1].y+min;return a;}

/* ---------- Región ---------- */
function renderRegion(){
  const el=$('regChart'),w=boxW(el),h=w<560?270:320,m={t:22,r:w<560?14:96,b:28,l:46};
  const X=y=>m.l+(y-Y0)/(Y1-Y0)*(w-m.l-m.r),sc=scaleY(0,Math.ceil(Math.max(...REG.map(r=>r.q3))/2)*2,false,h,m);
  const up=REG.map(r=>[X(r.y),sc.at(r.q3)]),dn=REG.slice().reverse().map(r=>[X(r.y),sc.at(r.q1)]),R=reg(S.year),last=REG[REG.length-1];
  const mark=y=>{const r=reg(y);return `<circle cx="${X(y)}" cy="${sc.at(r.med)}" r="4.5" fill="var(--s1)" stroke="var(--surface)" stroke-width="2"></circle><text class="lab" x="${X(y)+(y===Y1?5:0)}" y="${sc.at(r.med)-10}" text-anchor="${y===Y1?'end':y===Y0?'start':'middle'}">${p1(r.med)}</text>`;};
  const ys=[2008,2022,S.year].filter((v,k,a)=>a.indexOf(v)===k&&!(k===2&&(Math.abs(v-2008)===1||Math.abs(v-2022)===1)&&w<700));
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" height="${h}" role="img" aria-label="${esc(F('Mediana regional de {a} a {b}: picos de {p} en 2008 y {q} en 2022; {r} en {b}.',{a:Y0,b:Y1,p:p1(reg(2008).med),q:p1(reg(2022).med),r:p1(last.med)}))}">
    ${frame(w,h,m,sc,X)}<path d="${path(up.concat(dn))}Z" fill="var(--iqr)"></path>
    <path d="${path(REG.map(r=>[X(r.y),sc.at(r.med)]))}" fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round"></path>${ys.map(mark).join('')}
    ${w<560?'':`<text class="lab" x="${w-m.r+10}" y="${sc.at(last.med)+4}">${esc(T('Mediana'))}</text><text x="${w-m.r+10}" y="${sc.at(last.q3)-4}">${esc(T('Mitad central'))}</text>`}
    <line class="cross" y1="${m.t}" y2="${h-m.b}" stroke="var(--text-muted)" style="display:none"></line></svg>`+
    (w<560?`<div class="legend"><span class="lg"><span class="sw line" style="border-color:var(--s1)"></span>${esc(T('Mediana'))}</span><span class="lg"><span class="sw" style="background:var(--iqr)"></span>${esc(T('Mitad central'))}</span></div>`:'');
  hoverYears(el,w,h,m,X,y=>{const r=reg(y);return `<b>${y}</b><br>${esc(T('Mediana'))}: ${p1(r.med)}<br>${esc(T('Mitad central'))}: ${esc(F('{a} a {b}',{a:p1(r.q1),b:p1(r.q3)}))}<br>${esc(F('Por debajo de {l}: {a} de {b}',{l:lim(),a:r.low,b:r.n}))}`;});
  $('regTable').innerHTML=`<thead><tr><th>${esc(T('Año'))}</th><th class="n">${esc(T('Mediana'))}</th><th class="n">${esc(T('Cuartil 1'))}</th><th class="n">${esc(T('Cuartil 3'))}</th><th class="n">${esc(F('Por debajo de {l}',{l:lim()}))}</th></tr></thead><tbody>`+REG.slice().reverse().map(r=>`<tr><td>${r.y}</td><td class="n">${p1(r.med)}</td><td class="n">${p1(r.q1)}</td><td class="n">${p1(r.q3)}</td><td class="n">${esc(F('{a} de {b}',{a:r.low,b:r.n}))}</td></tr>`).join('')+'</tbody>';
}

/* ---------- 19 años ---------- */
function renderHeat(){
  const by={level:(a,b)=>val(b,Y1)-val(a,Y1),median:(a,b)=>ownMed(b)-ownMed(a),name:(a,b)=>nm(a).localeCompare(nm(b),LOC())}[S.sort];
  const iso=D.countries.map(c=>c.iso).sort(by);
  const cell=(i,y)=>{const v=val(i,y),f=flag(i,y);if(v==null)return `<td class="h nd" data-i="${i}" data-y="${y}">—</td>`;
    const k=band(v),big=Math.abs(v)>=1000;return `<td class="h${big?' big':''}${f===1||f===2?' fx':f===3?' av':''}" data-i="${i}" data-y="${y}" style="background:var(--b${k});color:var(--i${k})">${big?num(v,0,0):num(v,1,1)}</td>`;};
  $('heat').innerHTML=`<thead><tr><th scope="col"><span class="sr-only">${esc(T('País'))}</span></th>${Y.map(y=>`<th scope="col">${y}</th>`).join('')}<th scope="col" class="n">${esc(T('Mediana'))}</th></tr></thead><tbody>`+
    iso.map(i=>`<tr><th scope="row"><button type="button" data-i="${i}">${esc(nm(i))}</button></th>${Y.map(y=>cell(i,y)).join('')}<td class="m">${p1(ownMed(i))}</td></tr>`).join('')+'</tbody>';
  const hw=$('heat').parentElement;hw.scrollLeft=hw.scrollWidth;   // en móvil se abre en los años recientes; el nombre del país queda fijo
  $('heatLegend').innerHTML=bandLegend()+`<span class="lg"><svg width="8" height="8" aria-hidden="true"><circle cx="4" cy="4" r="3" fill="var(--text)"></circle></svg>${esc(T('Valor corregido frente al dataset'))}</span><span class="lg"><svg width="8" height="8" aria-hidden="true"><circle cx="4" cy="4" r="3" fill="none" stroke="var(--text)"></circle></svg>${esc(T('Promedio anual'))}</span>`;
}
function renderFinds(){
  const upN=y=>D.countries.filter(c=>delta(c.iso,y)>0),n23=upN(2023).map(c=>nm(c.iso));
  let run=0;for(let y=2023;y>=Y0&&val('BOL',y)!=null&&val('BOL',y)<LIMIT;y--)run++;
  const cs=D.countries.map(c=>[c.iso,cum(c.iso,2019,Y1)]).filter(x=>x[1]!=null),med=quant(cs.map(x=>x[1]),.5),mn=cs.slice().sort((a,b)=>a[1]-b[1])[0];
  const items=[[F('La ola de 2021 y 2022 subió y bajó casi al mismo tiempo',{}),F('En 2021 aceleraron {a} de {n} países y en 2022, {b}. En 2023 el giro fue casi unánime: solo {c} siguió acelerando.',{a:upN(2021).length,b:upN(2022).length,n:reg(2021).n,c:list(n23)}),null],
    [T('Años de calma no protegen: Bolivia'),F('Cerró {r} años seguidos por debajo de {l}. Pasó de {a} en 2023 a {b} en 2024 y {c} en 2025, su máximo de la serie.',{r:run,l:lim(),a:p1(val('BOL',2023)),b:p1(val('BOL',2024)),c:p1(val('BOL',2025))}),'BOL'],
    [T('Que baje la inflación no baja los precios'),F('Entre diciembre de 2019 y diciembre de 2025, lo que costaba 100 pasó a costar {m} en el país mediano. En {p}, el que menos subió, {q}; en Colombia, {c}.',{m:num(med*100,0,0),p:nm(mn[0]),q:num(mn[1]*100,0,0),c:num(cum('COL',2019,Y1)*100,0,0)}),'COL']];
  $('finds').innerHTML=items.map(x=>`<div class="find"><h3>${esc(x[0])}</h3><p>${esc(x[1])}</p>${x[2]?`<button type="button" class="btn" data-go="${x[2]}">${esc(F('Ver {c}',{c:nm(x[2])}))}</button>`:''}</div>`).join('');
}

/* ---------- País ---------- */
function renderCountry(){
  const i=S.country,j=S.compare,v=val(i,Y1),d=delta(i,Y1),r=reg(Y1);
  const ser=BY[i].v.map((x,k)=>({y:Y[k],v:x})).filter(p=>p.v!=null),mx=ser.reduce((a,b)=>b.v>a.v?b:a),over=ser.filter(p=>p.v>reg(p.y).med).length,ten=ser.filter(p=>p.v>=10).length;
  $('h-pais').textContent=F(Math.abs(d)<.05?'{c} cerró 2025 en {v}, igual que en 2024':d>0?'{c} cerró 2025 en {v}, más que en 2024':'{c} cerró 2025 en {v}, menos que en 2024',{c:nm(i),v:p1(v)});
  $('paisLead').textContent=F('Estuvo por encima de la mediana regional en {a} de {n} años. Su máximo fue {m} en {y}.',{a:over,n:ser.length,m:p1(mx.v),y:mx.y});
  const c=cum(i,2019,Y1),rk=D.countries.map(x=>x.iso).sort((a,b)=>ownMed(b)-ownMed(a)).indexOf(i)+1;
  $('paisKpis').innerHTML=[[T('Inflación 2025'),p2(v),F('{d} frente a {y}',{d:pp(d),y:Y1-1})],
    [T('Frente a la mediana regional'),pp(v-r.med),F('Mediana de 2025: {m}',{m:p1(r.med)})],
    [T('Su mediana en la serie'),p1(ownMed(i)),F('Puesto {a} de {b}, de mayor a menor',{a:rk,b:D.countries.length})],
    [T('Lo que costaba 100 en dic. de 2019'),num(c*100,c<100?1:0,c<100?1:0),T('en diciembre de 2025')]]
    .map(k=>`<div class="kpi"><span class="k">${esc(k[0])}</span><b>${esc(k[1])}</b><span class="s">${esc(k[2])}</span></div>`).join('');
  const el=$('paisChart'),w=boxW(el),small=w<560,h=small?300:380,m={t:16,r:small?14:118,b:28,l:small?58:70};
  const all=[i,j].filter(Boolean).flatMap(k=>BY[k].v).filter(x=>x!=null).concat(REG.map(q=>q.q3)),hi0=Math.max(...all),lo0=Math.min(...all),log=hi0>60;
  const hi=log?hi0*1.25:Math.ceil(hi0/2+.2)*2,lo=lo0<0?(log?-2:Math.floor(lo0/2)*2):0,sc=scaleY(lo,hi,log,h,m),X=y=>m.l+(y-Y0)/(Y1-Y0)*(w-m.l-m.r);
  const line=(k,col,dash)=>`<path d="${path(Y.map(y=>val(k,y)==null?null:[X(y),sc.at(val(k,y))]))}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"${dash?' stroke-dasharray="7 5"':''}></path>`+
    Y.map(y=>{const q=val(k,y);if(q==null)return '';const f=flag(k,y);return `<circle cx="${X(y)}" cy="${sc.at(q)}" r="${small?3:4}" fill="${f===3?'var(--surface)':col}" stroke="${f===3?col:'var(--surface)'}" stroke-width="${f===3?2:1.5}"></circle>`;}).join('');
  const ends=spread([{t:nm(i),y:sc.at(val(i,Y1)),b:1}].concat(j?[{t:nm(j),y:sc.at(val(j,Y1)),b:1}]:[],[{t:T('Mediana regional'),y:sc.at(r.med)}]),15);
  $('paisLegend').innerHTML=`<span class="lg"><span class="sw line" style="border-color:var(--s1)"></span>${esc(nm(i))}</span>`+(j?`<span class="lg"><span class="sw line" style="border-top-style:dashed;border-color:var(--s2)"></span>${esc(nm(j))}</span>`:'')+`<span class="lg"><span class="sw line" style="border-color:var(--reg)"></span>${esc(T('Mediana regional'))}</span><span class="lg"><span class="sw" style="background:var(--iqr)"></span>${esc(T('Mitad central'))}</span>`;
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" height="${h}" role="img" aria-label="${esc(F('Inflación anual de {c} de {a} a {b} frente a la mediana regional. Los valores están en la tabla de abajo.',{c:nm(i)+(j?' / '+nm(j):''),a:Y0,b:Y1}))}">${frame(w,h,m,sc,X)}
    <path d="${path(REG.map(q=>[X(q.y),sc.at(q.q3)]).concat(REG.slice().reverse().map(q=>[X(q.y),sc.at(q.q1)])))}Z" fill="var(--iqr)"></path>
    <path d="${path(REG.map(q=>[X(q.y),sc.at(q.med)]))}" fill="none" stroke="var(--reg)" stroke-width="2"></path>${j?line(j,'var(--s2)',true):''}${line(i,'var(--s1)')}
    ${small?'':ends.map(e=>`<text class="${e.b?'lab':''}" x="${w-m.r+12}" y="${e.y+4}">${esc(e.t)}</text>`).join('')}
    <line class="cross" y1="${m.t}" y2="${h-m.b}" stroke="var(--text-muted)" style="display:none"></line></svg>`;
  hoverYears(el,w,h,m,X,y=>cellTip(i,y)+(j?`<br><b>${esc(nm(j))}</b>: ${p2(val(j,y))}`:'')+`<br>${esc(T('Mediana regional'))}: ${p1(reg(y).med)}`);
  const no=[i,j].filter(Boolean),notes=[];
  if(log)notes.push(T('Escala logarítmica: comprime los valores muy altos para que el resto se pueda leer.'));
  if(no.includes('ARG'))notes.push(T('Argentina no tiene dato oficial a diciembre de 2015 ni de 2016.'));
  if(no.includes('PAN'))notes.push(T('Los puntos huecos de Panamá (2014, 2017 y 2019) son promedios anuales.'));
  if(no.includes('NIC')||no.includes('DOM'))notes.push(T('El dataset de este país empieza en 2009.'));
  $('paisNote').textContent=notes.join(' ');
  $('paisTable').innerHTML=`<thead><tr><th>${esc(T('Año'))}</th><th class="n">${esc(nm(i))}</th>${j?`<th class="n">${esc(nm(j))}</th>`:''}<th class="n">${esc(T('Mediana regional'))}</th></tr></thead><tbody>`+Y.slice().reverse().map(y=>`<tr><td>${y}</td><td class="n">${p2(val(i,y))}</td>${j?`<td class="n">${p2(val(j,y))}</td>`:''}<td class="n">${p1(reg(y).med)}</td></tr>`).join('')+'</tbody>';
}

/* ---------- Decidir: nivel y dirección ---------- */
const QUADS=[{hi:1,up:1,t:'5 % o más y subiendo',a:'Evita el precio fijo.',b:'Ata el ajuste al índice oficial y revísalo cada mes o cada trimestre.'},
  {hi:1,up:0,t:'5 % o más y bajando',a:'Firma corto.',b:'Un plazo largo a la tasa de hoy te deja pagando una inflación que ya pasó.'},
  {hi:0,up:1,t:'Menos de 5 % y subiendo',a:'Precio fijo con salida.',b:'Escribe desde ahora qué inflación dispara la revisión.'},
  {hi:0,up:0,t:'Menos de 5 % y bajando',a:'El precio fijo anual es viable.',b:'Revisa una vez al año y confirma que la tendencia sigue.'}];
function renderQuad(){
  const el=$('quadChart'),w=boxW(el),small=w<620,h=small?430:440,m={t:26,r:14,b:42,l:small?34:46},x0=small?-1.5:-2,x1=small?6:8,y0=-3,y1=3;
  const X=v=>m.l+(v-x0)/(x1-x0)*(w-m.l-m.r),Yy=v=>m.t+(y1-v)/(y1-y0)*(h-m.t-m.b);
  const pts=D.countries.map(c=>({i:c.iso,v:val(c.iso,Y1),d:delta(c.iso,Y1)}));
  const inn=pts.filter(p=>p.v<=x1&&Math.abs(p.d)<=y1),out=pts.filter(p=>!inn.includes(p)).sort((a,b)=>b.v-a.v);
  const boxes=[],fs=small?11:12.5,tw=s=>textW(s,fs)+2,hit=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
  const dots=inn.map(p=>({...p,x:X(p.v),y:Yy(p.d)}));dots.forEach(p=>boxes.push([p.x-7,p.y-7,p.x+7,p.y+7]));
  // fuera de escala: en pantalla ancha van pegados al borde derecho; en móvil, en una frase bajo el gráfico
  let uT=0,uB=0;const pins=(small?[]:out).map(p=>{const up=p.d>0,y=up?Yy(y1)+26+38*uT++:Yy(y0)-22-38*uB++,x=w-m.r-10,l=`${nm(p.i)} ${p1(p.v)}`,s=pp(p.d);boxes.push([x-tw(l)-22,y-14,x+8,y+20]);return {p,x,y,l,s,up};});
  // rótulos de cuadrante
  const qx=[[m.l+8,Yy(y1)+16,'start','Menos de 5 % y subiendo'],[m.l+8,Yy(y0)-8,'start','Menos de 5 % y bajando']];
  if(w>=900)qx.push([X(LIMIT)+8,Yy(y1)+16,'start','5 % o más y subiendo'],[X(LIMIT)+8,Yy(y0)-8,'start','5 % o más y bajando']);
  qx.forEach(q=>boxes.push([q[0],q[1]-12,q[0]+tw(T(q[3])),q[1]+4]));
  // Rótulos: se prueban varios órdenes de colocación y queda el que deja cada nombre más cerca de su punto sin pisar nada
  const CAND=[[10,4,'start'],[-10,4,'end'],[0,-11,'middle'],[0,19,'middle'],[9,-8,'start'],[9,16,'start'],[-9,-8,'end'],[-9,16,'end'],[14,-20,'start'],[14,28,'start'],[-14,-20,'end'],[-14,28,'end']],COST=[0,1,1,1,2,2,2,2,14,14,14,14];
  dots.forEach(p=>{p.W=tw(nm(p.i));});
  const bx=(p,o)=>{const a=o[2]==='start'?p.x+o[0]:o[2]==='end'?p.x+o[0]-p.W:p.x-p.W/2;return [a,p.y+o[1]-fs+1,a+p.W,p.y+o[1]+3];};
  let best=null,seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let k=0;k<160&&!(best&&best.c<=2);k++){
    const ord=dots.slice().sort((a,b)=>b.d-a.d);if(k)for(let q=ord.length-1;q>0;q--){const z=Math.floor(rnd()*(q+1));[ord[q],ord[z]]=[ord[z],ord[q]];}
    const used=boxes.slice(),pick={};let c=0;
    ord.forEach(p=>{let o=CAND.findIndex(q=>{const b=bx(p,q);return b[0]>m.l&&b[2]<w-2&&b[1]>m.t&&b[3]<h-m.b&&!used.some(z=>hit(b,z));});if(o<0){o=0;c+=60;}c+=COST[o];pick[p.i]=CAND[o];used.push(bx(p,CAND[o]));});
    if(!best||c<best.c)best={c,pick};
  }
  dots.forEach(p=>{p.o=best.pick[p.i];});
  const gx=[-2,0,2,4,6,8].filter(v=>v>=x0&&v<=x1),gy=[-3,-2,-1,0,1,2,3];
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" height="${h}" role="img" aria-label="${esc(T('Inflación de 2025 contra su cambio frente a 2024, por país. La lista de países por situación está debajo.'))}">
    ${gx.map(v=>`<line class="gl" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${h-m.b}"></line><text x="${X(v)}" y="${h-m.b+16}" text-anchor="middle">${num(v,0,0)}${pctS()}</text>`).join('')}
    ${gy.map(v=>`<line class="gl" x1="${m.l}" x2="${w-m.r}" y1="${Yy(v)}" y2="${Yy(v)}"></line><text x="${m.l-8}" y="${Yy(v)+4}" text-anchor="end">${v>0?'+':''}${num(v,0,0)}</text>`).join('')}
    <line class="ax" x1="${m.l}" x2="${w-m.r}" y1="${Yy(0)}" y2="${Yy(0)}"></line><line class="ax" x1="${X(LIMIT)}" x2="${X(LIMIT)}" y1="${m.t}" y2="${h-m.b}" stroke-dasharray="4 4"></line>
    <text x="${w-m.r}" y="${h-4}" text-anchor="end">${esc(T('Inflación de 2025'))} →</text><text x="${small?0:m.l}" y="12">↑ ${esc(T('Cambio frente a 2024, en pp'))}</text>
    ${qx.map(q=>`<text x="${q[0]}" y="${q[1]}" text-anchor="${q[2]}">${esc(T(q[3]))}</text>`).join('')}
    ${dots.map(p=>`<text class="lab" style="font-size:${fs}px" x="${p.x+p.o[0]}" y="${p.y+p.o[1]}" text-anchor="${p.o[2]}">${esc(nm(p.i))}</text>`).join('')}
    ${dots.map(p=>`<circle data-i="${p.i}" cx="${p.x}" cy="${p.y}" r="6" fill="var(--s1)" stroke="var(--surface)" stroke-width="2"></circle>`).join('')}
    ${pins.map(q=>`<path data-i="${q.p.i}" d="${q.up?`M${q.x-6},${q.y+5}L${q.x+5},${q.y-6}M${q.x-3},${q.y-6}H${q.x+5}V${q.y+2}`:`M${q.x-6},${q.y-6}L${q.x+5},${q.y+5}M${q.x-3},${q.y+5}H${q.x+5}V${q.y-3}`}" fill="none" stroke="var(--s1)" stroke-width="2.5"></path><text class="lab" style="font-size:${fs}px" x="${q.x-13}" y="${q.y+3}" text-anchor="end">${esc(q.l)}</text><text x="${q.x-13}" y="${q.y+17}" text-anchor="end">${esc(q.s)}</text>`).join('')}</svg>`;
  $('quadOut').hidden=!small;$('quadOut').textContent=F('Fuera de la escala: {l}.',{l:list(out.map(p=>`${p.d>0?'↗':'↘'} ${nm(p.i)}, ${p1(p.v)} (${pp(p.d)})`))});
  el.querySelectorAll('[data-i]').forEach(c=>{c.addEventListener('pointermove',e=>showTip(cellTip(c.dataset.i,Y1),e.clientX,e.clientY));c.addEventListener('pointerleave',hideTip);});
  $('quads').innerHTML=QUADS.map(q=>{const a=pts.filter(p=>(p.v>=LIMIT)===!!q.hi&&(p.d>0)===!!q.up).sort((x,y)=>y.v-x.v);
    return `<div class="quad"><h3>${esc(T(q.t))}</h3><p class="who">${esc(a.length?list(a.map(p=>nm(p.i))):T('Ningún país'))}</p><p class="do"><b>${esc(T(q.a))}</b> ${esc(T(q.b))}</p></div>`;}).join('');
}

/* ---------- Decidir: cada cuánto revisar ---------- */
const months=(v,tol)=>v<=0?Infinity:12*Math.log(1/(1-tol/100))/Math.log(1+v/100);
function dur(m){
  if(m===Infinity)return T('No pierde valor');
  if(m<1){const d=Math.max(1,Math.round(m*365/12));return F(d===1?'{n} día':'{n} días',{n:d});}
  if(m<24)return F('{n} meses',{n:num(m,0,m<10?1:0)});
  return F('{n} años',{n:num(m/12,0,m<120?1:0)});
}
const option=m=>T(m<3?'Ajuste mensual atado al índice':m<9?'Ajuste trimestral o semestral':m<18?'Revisión anual':m===Infinity?'Precio fijo, con acuerdo por si vuelve a subir':'Precio fijo de un año o más, con cláusula de revisión');
function renderReview(){
  $('tolSeg').innerHTML=[3,5,10].map(t=>`<button type="button" data-t="${t}" aria-pressed="${t===S.tol}">${t}${pctS()}</button>`).join('');
  const cap={3:24,5:36,10:72}[S.tol],rows=D.countries.map(c=>{const l3=[Y1-2,Y1-1,Y1].map(y=>val(c.iso,y));return {i:c.iso,v:val(c.iso,Y1),m:months(val(c.iso,Y1),S.tol),a:months(Math.max(...l3),S.tol),b:months(Math.min(...l3),S.tol)};}).sort((x,y)=>x.m-y.m||y.v-x.v);
  const under=rows.filter(r=>r.m<12),X=m=>Math.min(100,m/cap*100);
  $('revLead').innerHTML=F('Con {t} de tolerancia, un precio fijo no llega a los 12 meses en {l}.',{t:S.tol+pctS(),l:list(under.map(r=>`<b>${esc(nm(r.i))}</b> (${esc(dur(r.m))})`))});
  $('revTable').innerHTML=`<thead><tr><th>${esc(T('País'))}</th><th class="n inf">${esc(T('Inflación 2025'))}</th><th class="n">${esc(F('Pierde {t} en',{t:S.tol+pctS()}))}</th><th>${esc(F('De 0 a {n} meses',{n:cap}))}</th><th class="opt">${esc(T('Opción para empezar'))}</th></tr></thead><tbody>`+
    rows.map(r=>`<tr><td>${esc(nm(r.i))}</td><td class="n inf">${p2(r.v)}</td><td class="n"><b>${esc(dur(r.m))}</b></td><td><span class="mt" role="img" aria-label="${esc(F('Entre {a} y {b} según el ritmo de los últimos tres años',{a:dur(r.a),b:dur(r.b)}))}"><span class="base"></span><span class="rg" style="left:${X(r.a)}%;width:${Math.max(0,X(r.b)-X(r.a))}%"></span>${r.m<=cap?`<span class="pt" style="left:${X(r.m)}%"></span>`:'<span class="off">▸</span>'}</span></td><td class="opt">${esc(option(r.m))}</td></tr>`).join('')+'</tbody>';
}

/* ---------- Decidir: actualizar un valor ---------- */
function renderCalc(){
  const c=S.c,out=$('cOut'),nt=$('cNote'),n=[];
  if(c.to<=c.from){out.textContent=T('El año final debe ser posterior al inicial.');nt.textContent='';return;}
  if(!(c.amt>0)){out.textContent=T('Escribe un valor mayor que cero.');nt.textContent='';return;}
  const x=cum(c.iso,c.from,c.to);
  if(x==null){out.textContent=F('No se puede calcular: {c} tiene años sin dato oficial en ese período.',{c:nm(c.iso)});nt.textContent=c.iso==='ARG'?T('Argentina no tiene dato oficial a diciembre de 2015 ni de 2016.'):T('El dataset de este país empieza en 2009.');return;}
  const r=c.amt*x,loss=1-1/x,dg=r<1000?2:0;
  out.innerHTML=F(x>=1?'Para comprar en diciembre de {b} lo que compraban {m} en diciembre de {a} hacen falta {r}. Un precio que no se movió perdió {l} de su valor.':'Para comprar en diciembre de {b} lo que compraban {m} en diciembre de {a} bastan {r}. Un precio que no se movió ganó {l} de valor.',
    {a:c.from,b:c.to,m:num(c.amt,0,2),r:`<b>${num(r,dg,dg)}</b>`,l:`<b>${loss>.9995?esc(F('más de {p}',{p:p1(99.9)})):p1(Math.abs(loss)*100)}</b>`});
  n.push(F('Inflación acumulada: {p}. En moneda local.',{p:p1((x-1)*100)}));
  if(c.iso==='VEN'){const q=[2008,2018,2021].filter(y=>y>c.from&&y<=c.to);if(q.length)n.push(F('No descuenta los ceros que se le quitaron al bolívar en {l}.',{l:list(q.map(String))}));}
  if(c.iso==='PAN'&&[2014,2017,2019].some(y=>y>c.from&&y<=c.to))n.push(T('Incluye años de Panamá con promedio anual, así que es una aproximación.'));
  nt.textContent=n.join(' ');
}

/* ---------- Fuentes ---------- */
function renderSources(){
  const ch=D.fixes.filter(f=>f.t==='corregido'||f.t==='unificado'),rt=D.fixes.filter(f=>f.t==='retirado'),av=D.fixes.filter(f=>f.t==='promedio');
  $('h-fix').textContent=F('Qué cambia frente al dataset: {n} valores corregidos y {r} retirados, de 338',{n:ch.length,r:rt.length});
  $('fixLead').textContent=F('Todo lo demás es el dataset tal como está en Kaggle. El error más grande: México repetía los valores de Panamá de 2007 a 2010. Otros {a} valores se conservan, pero son promedios anuales.',{a:av.length});
  const lab={corregido:'Corregido',unificado:'Misma medida para toda la serie',promedio:'Se conserva',retirado:'Retirado'};
  $('fixTable').innerHTML=`<thead><tr><th>${esc(T('País'))}</th><th>${esc(T('Año'))}</th><th class="n">${esc(T('Dataset'))}</th><th class="n">${esc(T('Aquí'))}</th><th>${esc(T('Qué pasó'))}</th><th>${esc(T('Fuente'))}</th></tr></thead><tbody>`+
    D.fixes.slice().sort((a,b)=>nm(a.iso).localeCompare(nm(b.iso),LOC())||a.y-b.y).map(f=>`<tr><td>${esc(nm(f.iso))}</td><td>${f.y}</td><td class="n">${p2(f.a)}</td><td class="n"><b>${f.b==null?esc(T('Sin dato')):p2(f.b)}</b></td><td><span class="tag">${esc(T(lab[f.t]))}.</span> ${esc(f[LANG])}.</td><td><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(LANG==='en'?f.inst.replace('(vía ','(via ').replace(' del IBGE',' by IBGE').replace('IPC del','CPI by'):f.inst)}</a></td></tr>`).join('')+'</tbody>';
  $('srcTable').innerHTML=`<thead><tr><th>${esc(T('País'))}</th><th>${esc(T('Institución'))}</th><th class="n">${esc(T('Años con dato'))}</th><th class="n">${esc(T('Corregidos'))}</th></tr></thead><tbody>`+
    D.countries.map(c=>c.iso).sort((a,b)=>nm(a).localeCompare(nm(b),LOC())).map(i=>`<tr><td>${esc(nm(i))}</td><td><a href="${esc(BY[i].url)}" target="_blank" rel="noopener">${esc(BY[i].inst)}</a></td><td class="n">${BY[i].v.filter(v=>v!=null).length}</td><td class="n">${BY[i].f.filter(f=>f===1||f===2).length}</td></tr>`).join('')+'</tbody>';
}

/* ---------- Selectores y eventos ---------- */
function fillSelects(){
  const iso=D.countries.map(c=>c.iso).sort((a,b)=>nm(a).localeCompare(nm(b),LOC())),op=(v,t,s)=>`<option value="${v}"${String(v)===String(s)?' selected':''}>${esc(t)}</option>`;
  $('selCountry').innerHTML=iso.map(i=>op(i,nm(i),S.country)).join('');
  $('selCompare').innerHTML=op('',T('Solo la región'),S.compare)+iso.filter(i=>i!==S.country).map(i=>op(i,nm(i),S.compare)).join('');
  $('cIso').innerHTML=iso.map(i=>op(i,nm(i),S.c.iso)).join('');
  $('cFrom').innerHTML=Y.slice(0,-1).map(y=>op(y,y,S.c.from)).join('');
  $('cTo').innerHTML=Y.slice(1).map(y=>op(y,y,S.c.to)).join('');
  $('heatSort').innerHTML=[['level','Inflación de 2025'],['median','Mediana de los 19 años'],['name','Nombre']].map(o=>op(o[0],T(o[1]),S.sort)).join('');
}
function wire(){
  const bar=$('tabs');
  bar.addEventListener('click',e=>{const b=e.target.closest('.tab');if(b)setTab(b.dataset.tab);});
  bar.addEventListener('keydown',e=>{const i=TABS.indexOf(S.tab),n=TABS.length,k={ArrowRight:(i+1)%n,ArrowLeft:(i-1+n)%n,Home:0,End:n-1}[e.key];if(k==null)return;e.preventDefault();setTab(TABS[k]);$('t-'+TABS[k]).focus();});
  addEventListener('popstate',()=>setTab(hashTab(),false));
  document.querySelectorAll('.lang-opt').forEach(b=>b.addEventListener('click',()=>applyLang(b.dataset.lang)));
  $('themeToggle').addEventListener('click',()=>{applyTheme(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark');track_('toggle_theme');});
  $('yearRange').addEventListener('input',e=>{stopPlay();setYear(+e.target.value);});
  $('yearRange').addEventListener('change',e=>track_('year_select',{year:+e.target.value}));
  $('playBtn').addEventListener('click',()=>{if(S.play){stopPlay();return;}
    let y=S.year>=Y1?Y0:S.year+1;S.play=setInterval(()=>{if(y>=Y1){stopPlay();return;}setYear(++y);},1100);setYear(y);track_('year_play');});
  $('rank').addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(b)pickCountry(b.dataset.i,true);});
  const mp=$('countryLayer');
  mp.addEventListener('click',e=>{const p=e.target.closest('[data-i]');if(p)pickCountry(p.dataset.i,true);});
  mp.addEventListener('keydown',e=>{const p=e.target.closest('[data-i]');if(p&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pickCountry(p.dataset.i,true);}});
  mp.addEventListener('pointermove',e=>{const p=e.target.closest('[data-i]');if(p)showTip(cellTip(p.dataset.i,S.year),e.clientX,e.clientY);else hideTip();});
  mp.addEventListener('pointerleave',hideTip);
  const ht=$('heat');
  ht.addEventListener('click',e=>{const b=e.target.closest('button[data-i]');if(b)pickCountry(b.dataset.i,true);});
  ht.addEventListener('pointermove',e=>{const c=e.target.closest('td.h');if(c)showTip(cellTip(c.dataset.i,+c.dataset.y),e.clientX,e.clientY);else hideTip();});
  ht.addEventListener('pointerleave',hideTip);
  $('heatSort').addEventListener('change',e=>{S.sort=e.target.value;touch('historia');});
  $('finds').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)pickCountry(b.dataset.go,true);});
  $('selCountry').addEventListener('change',e=>pickCountry(e.target.value));
  $('selCompare').addEventListener('change',e=>{S.compare=e.target.value;touch('pais');track_('country_compare',{country:S.compare||'region'});});
  $('tolSeg').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;S.tol=+b.dataset.t;renderReview();$('tolSeg').querySelector(`[data-t="${S.tol}"]`).focus();track_('tolerance_select',{tolerance:S.tol});});
  $('cAmt').addEventListener('input',e=>{S.c.amt=parseFloat(e.target.value);renderCalc();});
  [['cIso','iso'],['cFrom','from'],['cTo','to']].forEach(([id,k])=>$(id).addEventListener('change',e=>{S.c[k]=k==='iso'?e.target.value:+e.target.value;renderCalc();track_('calculator_use',{country:S.c.iso});}));
  document.querySelectorAll('[data-dl]').forEach(a=>a.addEventListener('click',()=>track_('csv_download',{file:a.dataset.dl})));
  document.querySelectorAll('[data-res]').forEach(a=>a.addEventListener('click',()=>track_('resource_click',{resource:a.dataset.res})));
  addEventListener('scroll',hideTip,{passive:true});
  let W=innerWidth,tm;addEventListener('resize',()=>{if(innerWidth===W)return;W=innerWidth;clearTimeout(tm);tm=setTimeout(()=>touch(),120);});
}
(function init(){
  LANG=window.__lang0==='en'?'en':'es';
  try{const p=(new URLSearchParams(location.search).get('pais')||'').toUpperCase();if(BY[p])S.country=p;}catch(e){}
  S.tab=hashTab();i18nStatic();applyTheme(document.documentElement.getAttribute('data-theme')||'light',true);
  buildMap();wire();tabDom(S.tab);renderAll();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>touch('decidir'));   // los rótulos se colocan midiendo la tipografía real
})();
