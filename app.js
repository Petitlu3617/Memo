(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const toDate=s=>{const[a,b,c]=String(s).split('-').map(Number);return new Date(a,(b||1)-1,c||1)};
const addDays=(d,n)=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()+n);return x};
const today=()=>iso(new Date());
const dLong=new Intl.DateTimeFormat('fr-FR',{weekday:'short',day:'numeric',month:'short'});
const dYear=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric'});
const dCourt=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'});
const pl=(n,s,p)=>n+' '+(n>1?(p||s+'s'):s);
const na=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};

/* Boîtes Leitner : intervalle (jours) avant la prochaine révision, selon la boîte où se trouve la carte. */
const INT=[1,2,4,7,30,90,180,365];
const FREQ=['Tous les jours','Tous les 2 jours','Tous les 4 jours','Chaque semaine','Chaque mois','Tous les 3 mois','Tous les 6 mois','Chaque année'];
const COLORS=['#8b7cff','#4fc3f7','#4dd0a8','#c4f25f','#ffd54f','#ffa25f','#ff7a7a','#f48fb1','#ce93d8','#90a4ae',
  '#5c9dff','#26c6da','#66bb6a','#a1887f','#ffcc80','#ff8a65','#f06292','#ba68c8','#7986cb','#e0e0e0'];
const KEY='memo-cartes', APPV='13';
const TITLES={accueil:"Aujourd'hui",paquets:'Paquets',reglages:'Réglages & données'};

/* ---------- Données ---------- */
const blank=()=>({decks:[],cards:[],reg:{echec:'descend'},log:{},hist:{}});
function norm(x){
  const b=blank();
  if(!x||!Array.isArray(x.cards)||!Array.isArray(x.decks))return null;
  return {decks:x.decks.filter(d=>d&&d.id),cards:x.cards.filter(c=>c&&c.id&&c.deck).map(c=>Object.assign({box:1,due:today(),side:0,ok:0,ko:0},c)),reg:Object.assign(b.reg,x.reg),log:x.log&&typeof x.log==='object'?x.log:{},hist:x.hist&&typeof x.hist==='object'?x.hist:{}};
}
function load(){try{return norm(JSON.parse(localStorage.getItem(KEY)||'null'))||blank()}catch(e){return blank()}}
let D=load();
/* Progression : une carte est « ancrée » à partir de la boîte 5 (revue au plus une fois par mois). Un relevé par jour, gardé avec les données. */
const ANCRE=5, ancrees=()=>D.cards.filter(c=>c.box>=ANCRE).length;
function snap(){if(D.cards.length)D.hist[today()]=ancrees()}
const releve=()=>{if(D.cards.length&&D.hist[today()]!==ancrees())save()};
function save(){snap();try{localStorage.setItem(KEY,JSON.stringify(D))}catch(e){toast('Enregistrement impossible : stockage plein ou bloqué')}}

/* Apparence : les 7 thèmes de Ferro, gardés sur l'appareil. */
const THEMES=[['foret','Forêt','#e6eee3','#2f704b'],['braise','Braise','#1d1a18','#ff7a1a'],['sable','Sable','#f3e6d0','#d9743a'],['ciel','Ciel','#d3e8fb','#1f66cf'],['bonbon','Bonbon','#ffd9e8','#d43a86'],['espace','Espace','#0f0d28','#8a4be0'],['amalfi','Amalfi','#0d6573','#ffd21f']], KT='memo-theme';
const theme=()=>{let t='';try{t=localStorage.getItem(KT)}catch(e){}return THEMES.some(x=>x[0]===t)?t:'foret'};
function applyTheme(){
  const t=theme(), h=document.documentElement; THEMES.forEach(x=>h.classList.toggle(x[0],x[0]===t));
  const m=$('meta[name="theme-color"]'); if(m)m.content=getComputedStyle(h).getPropertyValue('--b1').trim()||'#234835';
}
applyTheme();

const S={tab:'accueil',deck:null,q:null,filtre:'',bulk:false,armed:null,imp:null,sel:null,msel:null};
const deckOf=id=>D.decks.find(d=>d.id===id);
const cardOf=id=>D.cards.find(c=>c.id===id);
const cardsOf=id=>D.cards.filter(c=>c.deck===id);
const isDue=(c,t=today())=>c.due<=t;
const dueOf=id=>D.cards.filter(c=>(!id||c.deck===id)&&isDue(c));
const labs=d=>[d&&d.la||'Recto',d&&d.lb||'Verso'];
/* Lecture à voix haute (synthèse vocale du téléphone) : une langue par face du paquet. */
const LANGS=[['fr-FR','Français'],['en-GB','Anglais (UK)'],['en-US','Anglais (US)'],['es-ES','Espagnol'],['de-DE','Allemand'],['it-IT','Italien'],['pt-PT','Portugais'],['pt-BR','Portugais (Brésil)'],['nl-NL','Néerlandais'],['ru-RU','Russe'],['ar-SA','Arabe'],['zh-CN','Chinois'],['ja-JP','Japonais'],['ko-KR','Coréen']];
const TTS='speechSynthesis' in window&&'SpeechSynthesisUtterance' in window;
const voix=d=>[d&&d.va||'fr-FR',d&&d.vb||'fr-FR'];
function speak(text,lang){
  if(!TTS||!text)return;
  const ss=speechSynthesis; ss.cancel();
  const u=new SpeechSynthesisUtterance(text); u.lang=lang; u.rate=.9;
  const vs=ss.getVoices(), base=lang.split('-')[0];
  const v=vs.find(x=>x.lang.replace('_','-')===lang)||vs.find(x=>x.lang.toLowerCase().startsWith(base));
  if(v)u.voice=v;
  ss.speak(u);
}
const spk=(f,lang)=>TTS?`<button class="spk" type="button" data-act="speak" data-f="${f}" aria-label="Écouter" title="Écouter (${esc((LANGS.find(l=>l[0]===lang)||[,lang])[1])})"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg></button>`:'';
/* ---------- Carte de l'Europe (facultative) : une carte peut porter un lieu, geo = [latitude, longitude]. ---------- */
const MC=window.MEMO_CARTE||null;
function geoXY(g){
  const r=Math.PI/180, s0=Math.sin(MC.p0*r), c0=Math.cos(MC.p0*r), l=(g[1]-MC.l0)*r, p=g[0]*r, cl=Math.cos(l), sp=Math.sin(p), cp=Math.cos(p);
  const k=Math.sqrt(2/(1+s0*sp+c0*cp*cl));
  return [MC.tx+MC.k*k*cp*Math.sin(l), MC.ty-MC.k*k*(c0*sp-s0*cp*cl)];
}
const parseGeo=s=>{const m=String(s||'').trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);if(!m)return null;const a=+m[1],b=+m[2];return Math.abs(a)<=90&&Math.abs(b)<=180?[a,b]:null};
const hasGeo=c=>!!c&&Array.isArray(c.geo)&&c.geo.length===2&&isFinite(c.geo[0])&&isFinite(c.geo[1]);
const geoTxt=c=>hasGeo(c)?c.geo[0]+', '+c.geo[1]:'';
/* Le fond de carte est posé une seule fois dans la page, puis réutilisé (<use>) par chaque carte affichée. */
if(MC)document.body.insertAdjacentHTML('afterbegin',`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><path id="eu-land" d="${MC.land}"/><path id="eu-bord" d="${MC.borders}"/></defs></svg>`);
function vCarte(cs,o={}){
  if(!MC||!cs.length)return '';
  const one=cs.length===1, list=cs.slice().sort((a,b)=>(a.id===o.sel)-(b.id===o.sel));
  const mk=list.map(c=>{const[x,y]=geoXY(c.geo).map(Math.round), on=one||c.id===o.sel;
    return `<g class="mk${on?' on':''}"${o.act?` data-act="${o.act}" data-c="${c.id}"`:''} transform="translate(${x} ${y})">${on?'<circle class="ring" r="18"/>':''}${o.act?'<circle class="hit" r="34"/>':''}<circle class="pt" r="${on?14:10}"/></g>`}).join('');
  return `<svg class="carte${o.cls?' '+o.cls:''}" viewBox="0 0 ${MC.w} ${MC.h}" role="img" aria-label="Carte de l'Europe"><rect class="sea" width="${MC.w}" height="${MC.h}"/><use href="#eu-land" class="land"/><use href="#eu-bord" class="bord"/>${mk}</svg>`;
}
const newCard=(deck,a,b)=>({id:uid(),deck,a,b,box:1,due:today(),side:0,ok:0,ko:0,created:today(),last:null});
const dueTxt=c=>{const t=today();if(c.due<=t)return 'à réviser';const n=Math.round((toDate(c.due)-toDate(t))/864e5);return n===1?'demain':n<14?'dans '+n+' j':dYear.format(toDate(c.due))};

function streak(){
  let d=new Date(), n=0;
  if(!D.log[iso(d)])d=addDays(d,-1);
  while(D.log[iso(d)]){n++;d=addDays(d,-1)}
  return n;
}

/* Rappel de sauvegarde : date du dernier export et report éventuel, gardés sur l'appareil (hors sauvegarde). */
const KS='memo-sauvegarde', SAUV_J=30, SAUV_REPORT=7, SAUV_MIN=10;
function sauv(){try{return JSON.parse(localStorage.getItem(KS)||'null')||{}}catch(e){return {}}}
function setSauv(o){try{o?localStorage.setItem(KS,JSON.stringify(Object.assign(sauv(),o))):localStorage.removeItem(KS)}catch(e){}}
const joursSauv=()=>{const l=sauv().last;return l?Math.max(0,Math.round((toDate(today())-toDate(l))/864e5)):null};
const sauvTxt=()=>{const j=joursSauv();return j===null?'Aucune sauvegarde faite sur cet appareil':j===0?"Dernière sauvegarde aujourd'hui":j===1?'Dernière sauvegarde hier':`Dernière sauvegarde il y a ${j} jours`};
function vSauv(){
  const j=joursSauv(), plus=sauv().plus;
  if(D.cards.length<SAUV_MIN||(j!==null&&j<SAUV_J)||(plus&&today()<plus))return '';
  return `<div class="card sauv"><div class="sauvt"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></svg><div><b>${sauvTxt()}</b><span>Tes cartes ne sont que sur cet appareil. Exporte-les, puis garde le fichier ailleurs (Drive, mail…).</span></div></div>
    <div class="row"><button class="btn acc" type="button" data-act="export">Sauvegarder</button><button class="btn" type="button" data-act="sauvplus">Plus tard</button></div></div>`;
}

/* ---------- Vues ---------- */
const dot=c=>`<i class="dot" style="--c:${esc(c)}"></i>`;

function vHome(){
  if(!D.decks.length)return `<div class="card hero">
    <div class="eyebrow">Bienvenue</div>
    <h2>Crée ton premier paquet</h2>
    <p class="sub">Un paquet par thème (anglais, histoire, vocabulaire…), chacun avec sa couleur. Ajoute ensuite des cartes : une face, et ce qu'il faut retrouver derrière.</p>
    <div class="row"><button class="btn acc" type="button" data-act="newdeck">+ Nouveau paquet</button></div>
  </div>${vBoxesHelp()}`;
  const t=today(), due=dueOf(null), nb=D.cards.length, lt=D.log[t]||{ok:0,ko:0}, st=streak();
  let next='';
  if(!due.length&&nb){const m=D.cards.reduce((a,c)=>c.due<a?c.due:a,'9999');next=`<p class="sub">Prochaine révision : <b>${esc(dLong.format(toDate(m)))}</b></p>`}
  const decks=D.decks.map(d=>{
    const all=cardsOf(d.id).length, n=dueOf(d.id).length;
    return `<div class="item deck" style="--c:${esc(d.color)}">
      ${dot(d.color)}
      <button class="tx plain" type="button" data-act="opendeck" data-d="${d.id}"><b>${esc(d.name)}</b><span>${n?`<em>${pl(n,'carte')} à réviser</em> · `:''}${pl(all,'carte')}</span></button>
      ${n?`<button class="btn sm colored" type="button" data-act="start" data-d="${d.id}">Réviser</button>`:'<span class="pill grey">À jour</span>'}
    </div>`}).join('');
  return `<div class="card hero">
    <div class="eyebrow">${esc(dLong.format(new Date()))}</div>
    <div class="big num">${due.length}</div>
    <div class="sub">${due.length>1?'cartes à réviser':'carte à réviser'}${nb?` sur ${nb}`:''}</div>
    ${due.length?`<div class="row"><button class="btn acc" type="button" data-act="start" data-d="">Réviser tout</button></div>`:nb?next:`<p class="sub">Ajoute des cartes dans un paquet pour commencer.</p>`}
    <div class="stats">
      <div><b class="num">${lt.ok+lt.ko}</b><span>revues aujourd'hui</span></div>
      <div><b class="num">${lt.ok+lt.ko?Math.round(lt.ok*100/(lt.ok+lt.ko))+' %':'–'}</b><span>réussite du jour</span></div>
      <div><b class="num">${st}</b><span>${st>1?'jours de suite':'jour de suite'}</span></div>
    </div>
  </div>
  ${vSauv()}
  <div class="card"><div class="head"><h2>Paquets</h2><button class="btn sm" type="button" data-act="newdeck">+ Paquet</button></div><div class="list">${decks}</div></div>
  ${nb?vBoxes(null):''}
  ${nb?vProg(st):''}`;
}

/* Points de la courbe (8 semaines au plus) : le dernier relevé connu vaut jusqu'au suivant. */
function courbe(){
  const t=today(), deb=iso(addDays(new Date(),-56)), ks=Object.keys(D.hist).filter(k=>k<t).sort(), av=ks.filter(k=>k<=deb).pop();
  const p=ks.filter(k=>k>deb).map(k=>[k,D.hist[k]]); if(av)p.unshift([deb,D.hist[av]]);
  p.push([t,ancrees()]); return p;
}
/* Cartes ancrées gagnées en 7 jours (ou depuis le premier relevé s'il est plus récent) ; null le premier jour. */
function gain(){
  const t=today(), l=iso(addDays(new Date(),-7)), ks=Object.keys(D.hist).filter(k=>k<t).sort(), k=ks.filter(x=>x<=l).pop()||ks[0];
  return k?ancrees()-D.hist[k]:null;
}
/* Réussite des 30 derniers jours, en % ; null sans révision. */
function reussite(){
  const l=iso(addDays(new Date(),-30)); let ok=0, n=0;
  for(const k in D.log)if(k>l){ok+=D.log[k].ok;n+=D.log[k].ok+D.log[k].ko}
  return n?Math.round(ok*100/n):null;
}
/* Conseils tirés des vrais résultats ; s'il y en a plusieurs, on alterne d'un jour à l'autre. */
function conseil(){
  const out=[], court=s=>s.length>40?s.slice(0,38).trim()+'…':s;
  const c=D.cards.reduce((m,x)=>x.box<ANCRE&&x.ko>=4&&(!m||x.ko>m.ko)?x:m,null);
  if(c)out.push(`« ${court(c.a)} » t'a échappé ${c.ko} fois : invente une image ou une petite histoire pour l'accrocher.`);
  let pire=null;
  for(const d of D.decks){const cs=cardsOf(d.id), ok=cs.reduce((a,x)=>a+x.ok,0), n=ok+cs.reduce((a,x)=>a+x.ko,0), p=n?ok/n:1;if(n>=20&&p<.7&&(!pire||p<pire.p))pire={d,p}}
  if(pire)out.push(`« ${court(pire.d.name)} » te résiste (${Math.round(pire.p*100)} % de réussite) : essaie 10 cartes par jour plutôt que tout le paquet.`);
  const due=dueOf(null).length;
  if(due>60)out.push(`${due} cartes t'attendent : fais-les en plusieurs petites séances, tu retiendras mieux qu'en une seule longue.`);
  return out.length?out[Math.floor(toDate(today())/864e5)%out.length]:'';
}
function vProg(st){
  const n=ancrees(), nb=D.cards.length, pc=!n?0:n===nb?100:Math.min(99,Math.max(1,Math.round(n*100/nb))), g=gain(), re=reussite(), tip=conseil();
  const dem=iso(addDays(new Date(),1)), nd=D.cards.filter(c=>c.due===dem).length, p=courbe();
  let graph=`<p class="small muted">Ta courbe démarre aujourd'hui : elle se dessinera au fil des jours.</p>`;
  if(p.length>1){
    const t0=+toDate(p[0][0]), dt=toDate(p[p.length-1][0])-t0, vs=p.map(x=>x[1]), lo=Math.min(...vs), hi=Math.max(...vs);
    const xy=p.map(([k,v])=>[(toDate(k)-t0)/dt*100, hi>lo?88-(v-lo)/(hi-lo)*80:48].map(v=>+v.toFixed(2))), l='M'+xy.map(a=>a.join(' ')).join('L'), y=xy[xy.length-1][1];
    graph=`<div class="pgraph" role="img" aria-label="Cartes ancrées : de ${vs[0]} à ${n}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="aire" d="${l}L100 100L0 100Z"/><path class="trait" d="${l}"/></svg><i style="top:${y}%"></i></div>
    <div class="paxe"><span>${esc(dCourt.format(toDate(p[0][0])))} · <b class="num">${vs[0]}</b></span><span>aujourd'hui · <b class="num">${n}</b></span></div>`;
  }
  return `<div class="card prog8"><h2>Ta progression</h2>
    <div class="ptop"><div class="anneau"><svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="37"/>${n?`<circle class="on" cx="44" cy="44" r="37" pathLength="100" stroke-dasharray="${pc} 100"/>`:''}</svg><b class="num">${pc} %</b></div>
      <div><b class="pbig num">${n}</b><b>${n>1?'infos bien ancrées':'info bien ancrée'}</b><span>sur ${nb}. ${n?'Beau travail !':'Les premières arrivent bientôt !'}</span></div></div>
    <div class="ptrio"><div><b class="num">${g===null?'–':(g>0?'+':g<0?'−':'')+Math.abs(g)}</b><span>cette semaine</span></div><div><b class="num">${re===null?'–':re+' %'}</b><span>réussite 30 j</span></div><div><b class="num">${st} j</b><span>d'affilée</span></div></div>
    <div><b class="small">Cartes ancrées</b>${graph}</div>
    ${tip?`<div class="ptip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21.500h4M8 14a6 6 0 1 1 8 0c-.7.7-1 1.300-1 2H9c0-.7-.3-1.300-1-2z"/></svg><span>${esc(tip)}</span></div>`:''}
    <div class="pdem"><span>Arrivent demain</span><b class="num">${pl(nd,'carte')}</b></div></div>`;
}

function vBoxes(deckId){
  const cs=deckId?cardsOf(deckId):D.cards, n=INT.map((_,i)=>cs.filter(c=>c.box===i+1).length), mx=Math.max(1,...n);
  return `<div class="card"${deckId?` style="--c:${esc(deckOf(deckId).color)}"`:''}><div class="head"><h2>Boîtes</h2><span class="small muted">${pl(cs.length,'carte')}</span></div>
  <div class="boxes">${n.map((v,i)=>`<div class="box"><div class="bar"><i style="height:${v?Math.max(8,v/mx*100):0}%"></i></div><b class="num">${v}</b><small>Boîte ${i+1}</small><small class="muted">${FREQ[i]}</small></div>`).join('')}</div></div>`;
}

function vBoxesHelp(){
  return `<div class="card"><h2>Comment ça marche</h2>
  <p class="sub">Tu lis une face et tu cherches ce qu'il y a derrière. <b>Je savais</b> : la carte monte d'une boîte et revient plus tard. <b>Je ne savais pas</b> : elle descend d'une boîte pour revenir plus vite. Après chaque révision la carte change de côté, pour apprendre dans les deux sens.</p>
  <div class="steps">${FREQ.map((f,i)=>`<div><b>${i+1}</b><span>${f}</span></div>`).join('')}</div></div>`;
}

function vDecks(){
  if(!D.decks.length)return vHome();
  return `<div class="card"><div class="head"><h2>Tes paquets</h2><button class="btn sm acc" type="button" data-act="newdeck">+ Nouveau paquet</button></div>
  <div class="list">${D.decks.map(d=>{const cs=cardsOf(d.id),n=dueOf(d.id).length,m=cs.filter(c=>c.box===8).length;
    return `<button class="item deck plain" type="button" data-act="opendeck" data-d="${d.id}" style="--c:${esc(d.color)}">${dot(d.color)}<span class="tx"><b>${esc(d.name)}</b><span>${pl(cs.length,'carte')}${n?` · <em>${n} à réviser</em>`:''}${m?` · ${m} en boîte 8`:''}</span></span><span class="chev">›</span></button>`}).join('')}</div></div>`;
}

function vDeck(){
  const d=deckOf(S.deck), [la,lb]=labs(d), cs=cardsOf(d.id), n=dueOf(d.id).length;
  return `<div class="deckhead" style="--c:${esc(d.color)}">
    <button class="link" type="button" data-act="tab" data-t="paquets">‹ Paquets</button>
    <div class="head"><div><h2>${dot(d.color)} ${esc(d.name)}</h2><p class="sub">${pl(cs.length,'carte')} · ${esc(la)} ⇄ ${esc(lb)}</p></div>
    <div class="row">${n?`<button class="btn colored" type="button" data-act="start" data-d="${d.id}">Réviser (${n})</button>`:''}<button class="btn" type="button" data-act="editdeck" data-d="${d.id}">Modifier</button></div></div>
  </div>
  <div class="card" style="--c:${esc(d.color)}">
    <div class="head"><h2>Ajouter ${S.bulk?'plusieurs cartes':'une carte'}</h2><button class="link" type="button" data-act="bulk">${S.bulk?'Une seule carte':'Import en lot'}</button></div>
    ${S.bulk?`<label class="fld"><span>Une carte par ligne : ${esc(la)} ; ${esc(lb)}</span><textarea id="bulk" rows="7" placeholder="${esc('apple ; pomme\nto run ; courir')}"></textarea></label>
      <div class="row"><button class="btn colored" type="button" data-act="addbulk">Importer</button><button class="btn" type="button" data-act="bulkfile">Depuis un fichier…</button></div>
      <span class="small muted">Séparateur : point-virgule ou tabulation (copier-coller depuis un tableur). Un fichier .txt ou .csv au même format s'ajoute directement à ce paquet.</span>`
    :`<div class="two"><label class="fld"><span>${esc(la)}</span><textarea id="na" rows="2"></textarea></label><label class="fld"><span>${esc(lb)}</span><textarea id="nb" rows="2"></textarea></label></div>
      ${MC&&cs.some(hasGeo)?`<label class="fld"><span>Lieu sur la carte (facultatif) : latitude, longitude</span><input id="ngeo" placeholder="ex. 63, 20.5" inputmode="decimal" autocomplete="off"></label>`:''}
      <div class="row"><button class="btn colored" type="button" data-act="addcard">Ajouter</button><span class="small muted">Elle part en boîte 1, à réviser dès aujourd'hui.</span></div>`}
  </div>
  ${MC&&cs.some(hasGeo)?`<div class="card" style="--c:${esc(d.color)}"><div class="head"><h2>Carte</h2><span class="small muted">${pl(cs.filter(hasGeo).length,'lieu','lieux')}</span></div><div id="dmap">${vDeckMap()}</div></div>`:''}
  ${cs.length?vBoxes(d.id):''}
  ${cs.length?`<div class="card"><div class="head"><h2>Cartes</h2><input id="filtre" type="search" placeholder="Rechercher…" value="${esc(S.filtre)}" autocomplete="off"></div><p class="small muted">Appui long sur une carte pour en sélectionner plusieurs.</p><div class="list" id="cardlist">${vCardList()}</div></div><div id="selbar">${vSelBar()}</div>`:''}`;
}

/* Vue d'ensemble : tous les lieux du paquet ; toucher un point affiche son nom. */
function vDeckMap(){
  const gs=cardsOf(S.deck).filter(hasGeo), c=gs.find(x=>x.id===S.msel);
  return vCarte(gs,{sel:c&&c.id,act:'mapsel'})+(c?`<button class="mcap plain" type="button" data-act="editcard" data-c="${c.id}"><b>${esc(c.a)}</b><span>${esc(c.b)}</span></button>`:`<p class="small muted">Touche un point pour voir de quel lieu il s'agit.</p>`);
}
function visibleCards(){
  const f=na(S.filtre).trim();
  return cardsOf(S.deck).filter(c=>!f||na(c.a+' '+c.b).includes(f)).sort((x,y)=>x.box-y.box||na(x.a).localeCompare(na(y.a)));
}
/* Sélection multiple (appui long sur une carte) : barre d'actions en bas de l'écran. */
function vSelBar(){
  const sel=S.sel; if(!sel)return '';
  const others=D.decks.filter(d=>d.id!==S.deck), n=sel.size;
  return `<div class="selbar"><div class="row"><b>${n} sélectionnée${n>1?'s':''}</b><span class="grow"></span><button class="btn sm" type="button" data-act="selall">Tout</button><button class="btn sm" type="button" data-act="selnone">Annuler</button></div>
    <div class="row">${others.length?`<select id="selto" aria-label="Paquet de destination">${others.map(d=>`<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select><button class="btn sm acc" type="button" data-act="selmove"${n?'':' disabled'}>Déplacer</button>`:'<span class="small muted grow">Crée un autre paquet pour pouvoir y déplacer des cartes.</span>'}<button class="btn sm red" type="button" data-act="seldel" data-lab="Supprimer"${n?'':' disabled'}>Supprimer</button></div></div>`;
}
function updSel(){if(S.sel&&!S.sel.size)S.sel=null;const l=$('#cardlist'),b=$('#selbar');if(l)l.innerHTML=vCardList();if(b)b.innerHTML=vSelBar()}
function vCardList(){
  const cs=visibleCards();
  if(!cs.length)return '<p class="sub">Aucune carte trouvée.</p>';
  const sel=S.sel;
  return cs.map(c=>`<button class="item plain${sel?' selmode':''}${sel&&sel.has(c.id)?' on':''}" type="button" data-act="editcard" data-c="${c.id}">${sel?`<span class="chk" aria-hidden="true">${sel.has(c.id)?'✓':''}</span>`:''}<span class="badge num">${c.box}</span><span class="tx"><b>${esc(c.a)}</b><span>${esc(c.b)}</span></span><span class="due${isDue(c)?' on':''}">${esc(dueTxt(c))}</span></button>`).join('');
}

function vReview(){
  const q=S.q, total=q.ids.length;
  const top=`<div class="rhead"><button class="btn sm" type="button" data-act="quit">✕ Quitter</button><span class="num muted">${Math.min(q.i+1,total)} / ${total}</span><button class="btn sm" type="button" data-act="undo"${q.undo?'':' disabled'}>↶ Annuler</button></div>
  <div class="prog"><i style="width:${total?q.i/total*100:100}%"></i></div>`;
  if(q.i>=total){
    const f=q.failed.length;
    return top+`<div class="card hero center">
      <div class="eyebrow">${q.practice?'Entraînement terminé':'Session terminée'}</div>
      <div class="score"><div class="okc"><b class="num">${q.ok}</b><span>je savais</span></div><div class="koc"><b class="num">${q.ko}</b><span>je ne savais pas</span></div></div>
      ${f?`<p class="sub">${q.practice?'Encore quelques cartes à fixer.':(D.reg.echec==='reset'?'Les cartes ratées sont reparties en boîte 1.':'Les cartes ratées ont été redescendues d\'une boîte.')} Tu peux les revoir tout de suite, sans changer leurs boîtes.</p>`:q.practice?'<p class="sub">Tout est su !</p>':''}
      <div class="row center">${f?`<button class="btn acc" type="button" data-act="practice">Revoir les ratées (${f})</button>`:''}<button class="btn" type="button" data-act="quit">Terminer</button></div>
    </div>`;
  }
  const c=cardOf(q.ids[q.i]), d=deckOf(c.deck), [la,lb]=labs(d);
  const Q=c.side?c.b:c.a, A=c.side?c.a:c.b, lq=c.side?lb:la, lr=c.side?la:lb, [va,vb]=voix(d), vq=c.side?vb:va, vr=c.side?va:vb;
  /* Corbeille dans le coin de la carte : un premier appui arme, le second (dans les 3 s) supprime la carte. */
  const del=`<button class="spk del" type="button" data-act="delrev" aria-label="Supprimer cette carte" title="Supprimer cette carte"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5"/></svg></button>`;
  return top+`${q.practice?'<p class="small muted center">Entraînement : les boîtes ne changent pas.</p>':''}
  <div class="flash${q.shown?' flipped':''}" style="--c:${esc(d.color)}" data-act="flip" role="button" tabindex="0" aria-label="Retourner la carte">
    <div class="inner">
      <div class="face front"><div class="ftop"><span class="lab">${dot(d.color)} ${esc(d.name)} · ${esc(lq)}</span><span class="tools">${del}${spk('q',vq)}</span></div><div class="txt">${esc(Q)}</div><span class="hint">Touche pour retourner</span></div>
      <div class="face back"><div class="ftop"><span class="lab">${dot(d.color)} ${esc(lr)}</span><span class="tools">${del}${spk('a',vr)}</span></div><div class="txt">${esc(A)}</div>${hasGeo(c)?vCarte([c],{cls:'mini'}):''}<div class="qsmall">${esc(Q)}</div></div>
    </div>
  </div>
  <p class="small muted center">Boîte ${c.box} · ${FREQ[c.box-1]}</p>
  <div class="answer">${vAnswer()}</div>`;
}
const vAnswer=()=>S.q.shown
  ?`<button class="btn ko" type="button" data-act="answer" data-ok="0">Je ne savais pas</button><button class="btn ok" type="button" data-act="answer" data-ok="1">Je savais</button>`
  :`<button class="btn acc wide" type="button" data-act="flip">Retourner</button>`;

function vReglages(){
  const e=D.reg.echec;
  return `<div class="card"><h2>En cas d'erreur</h2>
    <label class="opt"><input type="radio" name="echec" value="descend"${e!=='reset'?' checked':''}><span><b>Descendre d'une boîte</b><small>La carte revient un peu plus vite (méthode douce).</small></span></label>
    <label class="opt"><input type="radio" name="echec" value="reset"${e==='reset'?' checked':''}><span><b>Retour en boîte 1</b><small>Leitner classique : la carte repart tous les jours.</small></span></label>
  </div>
  <div class="card"><h2>Apparence</h2>
    <div class="row">${THEMES.map(([k,n,a,b])=>`<button class="btn sm sw" type="button" data-act="theme" data-t="${k}" aria-pressed="${k===theme()}"><i style="background:linear-gradient(135deg,${a} 50%,${b} 50%)"></i>${n}</button>`).join('')}</div>
  </div>
  ${vBoxesHelp()}
  <div class="card"><h2>Données</h2>
    <p class="sub">${pl(D.decks.length,'paquet')}, ${pl(D.cards.length,'carte')}. Tout reste sur cet appareil : exporte une sauvegarde pour la garder ou passer sur un autre appareil.</p>
    ${D.cards.length?`<p class="small"><b>${sauvTxt()}</b></p>`:''}
    <div class="row"><button class="btn" type="button" data-act="export">Exporter (JSON)</button><button class="btn" type="button" data-act="import">Importer…</button></div>
    <div class="row"><button class="btn red${S.armed==='wipe'?' armed':''}" type="button" data-act="wipe">${S.armed==='wipe'?'Confirmer : tout effacer':'Tout effacer'}</button></div>
  </div>
  <p class="small muted center">Mémo · version ${APPV}</p>`;
}

if(TTS)speechSynthesis.getVoices(); // déclenche le chargement des voix
function render(){
  if(S.tab==='paquets'&&S.deck&&!deckOf(S.deck))S.deck=null;
  const rev=!!S.q;
  $('#nav').hidden=rev;
  $$('#nav [data-t]').forEach(b=>b.dataset.t===S.tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  const title=rev?(S.q.practice?'Entraînement':'Révision'):TITLES[S.tab];
  const body=rev?vReview():S.tab==='accueil'?vHome():S.tab==='paquets'?(S.deck?vDeck():vDecks()):vReglages();
  $('#main').innerHTML=(rev?'':`<header class="pagehead"><div class="eyebrow">Mémo</div><h1>${esc(title)}</h1></header>`)+body;
  document.title=rev?'Mémo · '+title:'Mémo';
}

/* ---------- Révision ---------- */
function start(deckId,ids,practice){
  /* Les cartes les plus avancées d'abord (boîte la plus haute : 1 mois avant 1 semaine, avant 4 jours…), puis dans l'ordre du paquet. */
  ids=ids||dueOf(deckId||null).map((c,i)=>[c,i]).sort((x,y)=>y[0].box-x[0].box||x[1]-y[1]).map(x=>x[0].id);
  if(!ids.length)return toast('Rien à réviser');
  S.q={deck:deckId||null,ids,i:0,shown:false,ok:0,ko:0,failed:[],undo:null,practice:!!practice};
  render(); scrollTo(0,0);
}
function answer(ok){
  const q=S.q, c=cardOf(q.ids[q.i]); if(!c)return;
  const prev=Object.assign({},c), t=today();
  if(!q.practice){
    c.box=ok?Math.min(8,c.box+1):(D.reg.echec==='reset'?1:Math.max(1,c.box-1));
    c.due=iso(addDays(new Date(),INT[c.box-1]));
    c.side=c.side?0:1; // la prochaine fois, l'autre face
    c[ok?'ok':'ko']++; c.last=t;
    const l=D.log[t]||(D.log[t]={ok:0,ko:0}); l[ok?'ok':'ko']++;
    save();
  }
  q[ok?'ok':'ko']++; if(!ok)q.failed.push(c.id);
  q.undo={prev,ok,day:t}; q.i++; q.shown=false;
  render();
}
function undo(){
  const q=S.q, u=q&&q.undo; if(!u)return;
  if(u.del){
    /* Annule une suppression faite pendant la révision : la carte revient avec sa progression. */
    D.cards.splice(Math.min(u.at,D.cards.length),0,u.del); q.ids.splice(u.qi,0,u.del.id); q.failed=u.failed;
    q.i=u.qi; q.shown=false; q.undo=null; save(); render(); toast('Carte restaurée'); return;
  }
  const c=cardOf(u.prev.id);
  if(c&&!q.practice){Object.assign(c,u.prev);const l=D.log[u.day];if(l){l[u.ok?'ok':'ko']--;if(!l.ok&&!l.ko)delete D.log[u.day]}save()}
  q[u.ok?'ok':'ko']--; if(!u.ok)q.failed.pop();
  q.i--; q.shown=true; q.undo=null;
  render();
}
/* Retourner sans tout redessiner, pour garder l'animation de la carte. */
function flip(){
  const q=S.q; if(!q||q.i>=q.ids.length)return;
  q.shown=!q.shown;
  const f=$('.flash'), a=$('.answer'); if(!f||!a)return render();
  f.classList.toggle('flipped',q.shown); a.innerHTML=vAnswer();
}

/* ---------- Dialogues ---------- */
const dlg=$('#dlg'), dlgf=$('#dlgf');
function openDlg(html){dlgf.innerHTML=html;S.armed=null;dlg.showModal();const f=dlgf.querySelector('input:not([type=radio]),textarea');if(f)f.focus()}
function closeDlg(){if(dlg.open)dlg.close()}

function dlgDeck(id){
  const d=deckOf(id)||{name:'',color:COLORS[D.decks.length%COLORS.length],la:'',lb:''}, n=id?cardsOf(id).length:0, [va,vb]=voix(d);
  const sel=(i,v)=>`<select id="${i}">${LANGS.map(([k,t])=>`<option value="${k}"${k===v?' selected':''}>${t}</option>`).join('')}</select>`;
  openDlg(`<h2>${id?'Modifier le paquet':'Nouveau paquet'}</h2>
    <label class="fld"><span>Nom du thème</span><input id="dn" value="${esc(d.name)}" placeholder="Anglais, Histoire, Capitales…" maxlength="60"></label>
    <div class="fld"><span>Couleur</span><div class="swatches">${COLORS.map(c=>`<label style="--c:${c}"><input type="radio" name="col" value="${c}"${c===d.color?' checked':''}><i></i></label>`).join('')}</div></div>
    <div class="two"><label class="fld"><span>Nom de la face 1</span><input id="dla" value="${esc(d.la)}" placeholder="Recto (ex. Anglais)" maxlength="30"></label><label class="fld"><span>Nom de la face 2</span><input id="dlb" value="${esc(d.lb)}" placeholder="Verso (ex. Français)" maxlength="30"></label></div>
    ${TTS?`<div class="two"><label class="fld"><span>Langue de lecture, face 1</span>${sel('dva',va)}</label><label class="fld"><span>Langue de lecture, face 2</span>${sel('dvb',vb)}</label></div>`:''}
    ${id&&D.decks.length>1?`<div class="fld merge"><span>Fusionner dans un autre paquet</span>
      <div class="row"><select id="dmerge">${D.decks.filter(x=>x.id!==id).map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><button class="btn" type="button" data-act="mergedeck" data-d="${id}" data-lab="Fusionner">Fusionner</button></div>
      <small class="muted">Les ${pl(n,'carte')} de ce paquet y passent avec leur progression, puis ce paquet est supprimé.</small></div>`:''}
    <div class="row end">${id?`<button class="btn red" type="button" data-act="deldeck" data-d="${id}" data-n="${n}">Supprimer</button><span class="grow"></span>`:''}<button class="btn" type="button" data-act="close">Annuler</button><button class="btn acc" type="button" data-act="savedeck" data-d="${id||''}">Enregistrer</button></div>`);
}
function saveDeck(id){
  const name=$('#dn').value.trim(); if(!name)return $('#dn').focus();
  const color=(dlgf.querySelector('[name=col]:checked')||{}).value||COLORS[0], la=$('#dla').value.trim(), lb=$('#dlb').value.trim();
  const [va,vb]=TTS?[$('#dva').value,$('#dvb').value]:voix(deckOf(id));
  let d=deckOf(id);
  if(d)Object.assign(d,{name,color,la,lb,va,vb});
  else{d={id:uid(),name,color,la,lb,va,vb};D.decks.push(d);S.tab='paquets';S.deck=d.id;S.filtre='';S.bulk=false}
  save(); closeDlg(); render();
}

function dlgCard(id){
  const c=cardOf(id), d=deckOf(c.deck), [la,lb]=labs(d);
  openDlg(`<h2>Modifier la carte</h2>
    <label class="fld"><span>${esc(la)}</span><textarea id="ca" rows="2">${esc(c.a)}</textarea></label>
    <label class="fld"><span>${esc(lb)}</span><textarea id="cb" rows="2">${esc(c.b)}</textarea></label>
    <div class="two"><label class="fld"><span>Paquet</span><select id="cdeck">${D.decks.map(x=>`<option value="${x.id}"${x.id===c.deck?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label class="fld"><span>Boîte</span><select id="cbox">${INT.map((_,i)=>`<option value="${i+1}"${i+1===c.box?' selected':''}>${i+1} · ${FREQ[i]}</option>`).join('')}</select></label></div>
    ${MC?`<label class="fld"><span>Lieu sur la carte (facultatif) : latitude, longitude</span><input id="cgeo" value="${esc(geoTxt(c))}" placeholder="ex. 63, 20.5" inputmode="decimal" autocomplete="off"></label>${hasGeo(c)?vCarte([c],{cls:'mini'}):''}`:''}
    <p class="small muted">Prochaine révision : ${esc(dueTxt(c))}, côté « ${esc(c.side?lb:la)} » d'abord. ${c.ok+c.ko?`Révisée ${pl(c.ok+c.ko,'fois','fois')}, ${c.ok} réussie${c.ok>1?'s':''}.`:'Jamais révisée.'}</p>
    <div class="row end"><button class="btn red" type="button" data-act="delcard" data-c="${id}">Supprimer</button><span class="grow"></span><button class="btn" type="button" data-act="close">Annuler</button><button class="btn acc" type="button" data-act="savecard" data-c="${id}">Enregistrer</button></div>`);
}
function saveCard(id){
  const c=cardOf(id), a=$('#ca').value.trim(), b=$('#cb').value.trim(); if(!a||!b)return toast('Les deux faces sont nécessaires');
  const gi=$('#cgeo'), gs=gi?gi.value.trim():'', g=gs?parseGeo(gs):null;
  if(gs&&!g)return toast('Lieu : écris « latitude, longitude », par ex. 63, 20.5');
  const box=+$('#cbox').value;
  if(gi){if(g)c.geo=g;else delete c.geo}
  if(box!==c.box){c.box=box;c.due=box===1?today():iso(addDays(new Date(),INT[box-1]))}
  Object.assign(c,{a,b,deck:$('#cdeck').value});
  save(); closeDlg(); render();
}

/* ---------- Actions ---------- */
function arm(k){if(S.armed===k){S.armed=null;return true}S.armed=k;setTimeout(()=>{if(S.armed===k){S.armed=null;dlg.open?resetArmed():render()}},3000);return false}
function resetArmed(){$$('#dlgf .armed').forEach(b=>{b.classList.remove('armed');b.textContent=b.dataset.lab||'Supprimer'})}

function addCard(){
  const a=$('#na').value.trim(), b=$('#nb').value.trim();
  if(!a||!b)return toast('Remplis les deux faces');
  const gi=$('#ngeo'), gs=gi?gi.value.trim():'', g=gs?parseGeo(gs):null;
  if(gs&&!g)return toast('Lieu : écris « latitude, longitude », par ex. 63, 20.5');
  const c=newCard(S.deck,a,b); if(g)c.geo=g;
  D.cards.push(c); save(); render(); $('#na').focus(); toast('Carte ajoutée');
}
function addLines(text){
  let n=0, up=0, bad=0;
  const cs=cardsOf(S.deck);
  for(const l of String(text).replace(/^\uFEFF/,'').split(/\r?\n/)){
    if(!l.trim())continue;
    const m=l.match(/^(.*?)\s*[;\t]\s*(.*)$/);
    if(!m||!m[1].trim()||!m[2].trim()){bad++;continue}
    let a=m[1].trim(), b=m[2].trim(), g=null;
    /* 3e colonne facultative : le lieu (latitude, longitude). */
    const k=b.match(/^(.*?)\s*[;\t]\s*([^;\t]+)$/);
    if(k&&k[1].trim()&&(g=parseGeo(k[2])))b=k[1].trim();
    if(g){
      /* Carte déjà dans le paquet (même texte sur une face) : on lui ajoute le lieu sans toucher à sa progression. */
      const ka=na(a).trim(), kb=na(b).trim();
      const e=cs.find(c=>{const x=na(c.a).trim(), y=na(c.b).trim();return x===ka||y===kb||x===kb||y===ka});
      if(e){e.geo=g;up++;continue}
    }
    const c=newCard(S.deck,a,b); if(g)c.geo=g;
    D.cards.push(c); cs.push(c); n++;
  }
  if(!n&&!up)return toast('Aucune ligne reconnue (format : face 1 ; face 2)');
  save(); S.bulk=false; render();
  toast([n&&pl(n,'carte ajoutée','cartes ajoutées'),up&&pl(up,'carte placée sur la carte','cartes placées sur la carte'),bad&&pl(bad,'ligne ignorée','lignes ignorées')].filter(Boolean).join(' · '));
}
const addBulk=()=>addLines($('#bulk').value);
/* Fichier texte (.txt, .csv…) : une carte par ligne, ajoutée au paquet ouvert. */
$('#cardsf').addEventListener('change',e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f||!S.deck)return;
  f.text().then(addLines).catch(()=>toast('Fichier illisible'));
});

function exportData(){
  const b=new Blob([JSON.stringify(Object.assign({app:'memo',version:1,exported:new Date().toISOString()},D),null,1)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='memo-'+today()+'.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  setSauv({last:today(),plus:null}); render(); toast('Sauvegarde exportée');
}
$('#importf').addEventListener('change',e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f)return;
  f.text().then(t=>{
    const x=norm(JSON.parse(t.replace(/^\uFEFF/,''))); if(!x)throw 0;
    if(!D.cards.length&&!D.decks.length)return importData(x,false);
    S.imp=x;
    openDlg(`<h2>Importer une sauvegarde</h2>
      <p class="sub">Ce fichier contient ${pl(x.decks.length,'paquet')} et ${pl(x.cards.length,'carte')}.</p>
      <p class="sub"><b>Ajouter</b> garde tes cartes actuelles et leur progression. <b>Tout remplacer</b> efface ce qu'il y a dans l'appli.</p>
      <div class="row end"><button class="btn red" type="button" data-act="imprep" data-lab="Tout remplacer">Tout remplacer</button><span class="grow"></span><button class="btn" type="button" data-act="close">Annuler</button><button class="btn acc" type="button" data-act="impadd">Ajouter</button></div>`);
  }).catch(()=>toast('Fichier invalide : choisis une sauvegarde Mémo (.json)'));
});
function importData(x,merge){
  if(merge){
    /* Un paquet du même nom est fusionné ; une carte déjà présente (mêmes faces) est ignorée. */
    const map={}, nd=[], nc=[], has=new Set(D.cards.map(c=>c.deck+'\n'+na(c.a)+'\n'+na(c.b))), ids=new Set(D.cards.map(c=>c.id));
    for(const d of x.decks){const e=D.decks.find(y=>y.id===d.id||na(y.name).trim()===na(d.name).trim());if(e)map[d.id]=e.id;else{nd.push(d);map[d.id]=d.id}}
    for(const c of x.cards){const deck=map[c.deck];if(!deck)continue;const k=deck+'\n'+na(c.a)+'\n'+na(c.b);if(has.has(k)){if(hasGeo(c)){const e=D.cards.find(y=>y.deck===deck&&na(y.a)===na(c.a)&&na(y.b)===na(c.b));if(e&&!hasGeo(e))e.geo=c.geo}continue}has.add(k);nc.push(Object.assign({},c,{deck,id:ids.has(c.id)?uid():c.id}))}
    D.decks.push(...nd); D.cards.push(...nc);
    toast(`${pl(nd.length,'paquet ajouté','paquets ajoutés')}, ${pl(nc.length,'carte ajoutée','cartes ajoutées')}`);
  }else{D=x;toast('Sauvegarde importée')}
  S.imp=null; S.deck=null; save(); closeDlg(); render();
}

const ACT={
  tab:b=>{S.tab=b.dataset.t;S.deck=null;S.armed=null;S.sel=null;render();scrollTo(0,0)},
  opendeck:b=>{S.tab='paquets';S.deck=b.dataset.d;S.filtre='';S.bulk=false;S.sel=null;S.msel=null;render();scrollTo(0,0)},
  theme:b=>{try{localStorage.setItem(KT,b.dataset.t)}catch(e){}applyTheme();render()},
  newdeck:()=>dlgDeck(null),
  editdeck:b=>dlgDeck(b.dataset.d),
  savedeck:b=>saveDeck(b.dataset.d),
  deldeck:b=>{
    if(!arm('deldeck')){b.classList.add('armed');b.textContent=+b.dataset.n?`Confirmer (${pl(+b.dataset.n,'carte')} supprimée${+b.dataset.n>1?'s':''})`:'Confirmer';return}
    const id=b.dataset.d; D.decks=D.decks.filter(d=>d.id!==id); D.cards=D.cards.filter(c=>c.deck!==id); S.deck=null; save(); closeDlg(); render();
  },
  mergedeck:b=>{
    if(!arm('mergedeck')){b.classList.add('armed');b.textContent='Confirmer la fusion';return}
    const from=b.dataset.d, to=$('#dmerge').value, dt=deckOf(to); if(!dt||from===to)return;
    const has=new Set(cardsOf(to).map(c=>na(c.a)+'\n'+na(c.b))); let n=0, dup=0;
    D.cards=D.cards.filter(c=>{if(c.deck!==from)return true;if(has.has(na(c.a)+'\n'+na(c.b))){dup++;return false}c.deck=to;n++;return true});
    D.decks=D.decks.filter(d=>d.id!==from); S.tab='paquets'; S.deck=to; S.filtre='';
    save(); closeDlg(); render(); toast(`${pl(n,'carte déplacée','cartes déplacées')} dans « ${dt.name} »`+(dup?` · ${dup} doublon${dup>1?'s':''} retiré${dup>1?'s':''}`:''));
  },
  editcard:b=>{
    if(lp){lp=false;return}
    if(S.sel){const id=b.dataset.c;S.sel.has(id)?S.sel.delete(id):S.sel.add(id);return updSel()}
    dlgCard(b.dataset.c);
  },
  selall:()=>{S.sel=new Set(visibleCards().map(c=>c.id));updSel()},
  selnone:()=>{S.sel=null;updSel()},
  selmove:()=>{
    const to=$('#selto').value, dt=deckOf(to); if(!dt||!S.sel)return;
    const has=new Set(cardsOf(to).map(c=>na(c.a)+'\n'+na(c.b))); let n=0, dup=0;
    D.cards=D.cards.filter(c=>{if(!S.sel.has(c.id))return true;if(has.has(na(c.a)+'\n'+na(c.b))){dup++;return false}c.deck=to;n++;return true});
    S.sel=null; save(); render();
    toast(`${pl(n,'carte déplacée','cartes déplacées')} vers « ${dt.name} »`+(dup?` · ${dup} doublon${dup>1?'s':''} retiré${dup>1?'s':''}`:''));
  },
  seldel:b=>{
    if(!arm('seldel')){b.classList.add('armed');b.textContent=`Confirmer (${S.sel.size})`;return}
    const n=S.sel.size; D.cards=D.cards.filter(c=>!S.sel.has(c.id)); S.sel=null; save(); render(); toast(pl(n,'carte supprimée','cartes supprimées'));
  },
  savecard:b=>saveCard(b.dataset.c),
  delcard:b=>{if(!arm('delcard')){b.classList.add('armed');b.textContent='Confirmer';return}D.cards=D.cards.filter(c=>c.id!==b.dataset.c);save();closeDlg();render()},
  mapsel:b=>{S.msel=S.msel===b.dataset.c?null:b.dataset.c;const m=$('#dmap');if(m)m.innerHTML=vDeckMap()},
  close:closeDlg,
  addcard:addCard, addbulk:addBulk,
  bulk:()=>{S.bulk=!S.bulk;render();const f=$(S.bulk?'#bulk':'#na');if(f)f.focus()},
  start:b=>start(b.dataset.d),
  flip:flip,
  speak:b=>{const q=S.q,c=q&&cardOf(q.ids[q.i]);if(!c)return;const d=deckOf(c.deck),[va,vb]=voix(d),q1=b.dataset.f==='q';speak(q1===!c.side?c.a:c.b,q1===!c.side?va:vb)},
  answer:b=>answer(b.dataset.ok==='1'),
  undo:undo,
  delrev:b=>{
    const q=S.q, c=q&&cardOf(q.ids[q.i]); if(!c)return;
    if(!arm('delrev')){$$('.flash .del').forEach(x=>x.classList.add('armed'));toast('Touche encore la corbeille pour supprimer cette carte');return}
    const at=D.cards.indexOf(c), failed=q.failed.slice();
    D.cards.splice(at,1); q.ids.splice(q.i,1); q.failed=q.failed.filter(x=>x!==c.id);
    q.undo={del:c,at,qi:q.i,failed}; q.shown=false; save(); render(); toast('Carte supprimée');
  },
  practice:()=>{const ids=shuffle([...new Set(S.q.failed)]);start(S.q.deck,ids,true)},
  quit:()=>{S.q=null;render();scrollTo(0,0)},
  export:exportData,
  sauvplus:()=>{setSauv({plus:iso(addDays(new Date(),SAUV_REPORT))});render();toast('Rappel dans '+SAUV_REPORT+' jours')},
  import:()=>$('#importf').click(),
  impadd:()=>S.imp&&importData(S.imp,true),
  imprep:b=>{if(!S.imp)return;if(!arm('imprep')){b.classList.add('armed');b.textContent='Confirmer : tout remplacer';return}importData(S.imp,false)},
  bulkfile:()=>$('#cardsf').click(),
  wipe:()=>{if(!arm('wipe'))return render();D=blank();save();setSauv(null);S.deck=null;render();toast('Données effacées')},
};
/* Appui long (0,5 s) sur une carte de la liste : démarre la sélection multiple. */
let lp=false, lpT=null, lpX=0, lpY=0;
const lpStop=()=>{clearTimeout(lpT);lpT=null};
document.addEventListener('pointerdown',e=>{
  lp=false; lpStop();
  const b=e.target.closest('#cardlist [data-c]'); if(!b)return;
  lpX=e.clientX; lpY=e.clientY;
  lpT=setTimeout(()=>{lpT=null;lp=true;S.sel=S.sel||new Set();S.sel.add(b.dataset.c);if(navigator.vibrate)try{navigator.vibrate(25)}catch(_){}updSel()},500);
});
document.addEventListener('pointermove',e=>{if(lpT&&Math.hypot(e.clientX-lpX,e.clientY-lpY)>10)lpStop()});
['pointerup','pointercancel','scroll'].forEach(t=>document.addEventListener(t,lpStop,true));
document.addEventListener('contextmenu',e=>{if(e.target.closest('#cardlist [data-c]'))e.preventDefault()});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b||b.disabled)return;
  const f=ACT[b.dataset.act]; if(f){e.preventDefault();f(b)}
});
document.addEventListener('change',e=>{if(e.target.name==='echec'){D.reg.echec=e.target.value;save();toast('Réglage enregistré')}});
document.addEventListener('input',e=>{if(e.target.id==='filtre'){S.filtre=e.target.value;$('#cardlist').innerHTML=vCardList()}});
document.addEventListener('keydown',e=>{
  if(e.target.closest('input,textarea,select'))return e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&e.target.closest('#na,#nb')?addCard():undefined;
  if(!S.q||dlg.open)return;
  const done=S.q.i>=S.q.ids.length;
  if(!done&&(e.key===' '||e.key==='Enter')){e.preventDefault();flip()}
  else if(!done&&S.q.shown&&(e.key==='ArrowRight'||e.key==='1')){e.preventDefault();answer(true)}
  else if(!done&&S.q.shown&&(e.key==='ArrowLeft'||e.key==='2')){e.preventDefault();answer(false)}
  else if(!done&&(e.key==='l'||e.key==='L')){const b=$(S.q.shown?'.back .spk':'.front .spk');if(b)ACT.speak(b)}
  else if(e.key==='Escape'){S.q=null;render()}
});
dlg.addEventListener('click',e=>{if(e.target===dlg)closeDlg()});

let tt; function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2200)}

/* Au retour sur l'appli un autre jour, recalculer les cartes dues. */
let day=today();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&today()!==day){day=today();releve();if(!S.q)render()}});

releve();
render();
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
if('serviceWorker' in navigator&&location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
})();
