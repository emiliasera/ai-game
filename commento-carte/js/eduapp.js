/* EduApp — motore comune della serie (Emilia Sera · www.edugem.it) · licenza CC BY-NC-SA 4.0
   Contiene: memoria del browser (localStorage e IndexedDB), impostazioni di lettura e accessibilità,
   voce con pause alla punteggiatura (dal lettore di EduStory), pannelli Impostazioni e Per il docente,
   conferme dentro la pagina, annunci per i lettori di schermo, progressi, aggancio per il collaudo.
   Nessuna richiesta di rete, nessun dato inviato: tutto resta nel browser del dispositivo.

   Uso: prima di questo file, nella pagina:
     <script>window.EDUAPP = { chiave:"nome-app", nome:"Nome App", lingua:"it-IT" };</script>
   poi i pulsanti con data-azione="impostazioni" | "docente" | "ascolta" (con data-leggi="#id") funzionano da soli. */
(function(){
"use strict";
const CFG = Object.assign({ chiave:"eduapp", nome:"EduApp", lingua:"it-IT" }, window.EDUAPP || {});
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

/* ---------------- memoria del browser ---------------- */
const store = {
  k(n){ return CFG.chiave + ":" + n; },
  get(n, def){ try { const v = localStorage.getItem(this.k(n)); return v == null ? def : JSON.parse(v); } catch(e){ return def; } },
  set(n, v){ try { localStorage.setItem(this.k(n), JSON.stringify(v)); return true; } catch(e){ return false; } },
  del(n){ try { localStorage.removeItem(this.k(n)); } catch(e){} }
};
/* IndexedDB per immagini, audio e lavori grandi: localStorage si riempie a circa 5 MB */
const db = (() => {
  let p = null;
  function open(){
    if (p) return p;
    p = new Promise((res, rej) => {
      if (!("indexedDB" in window)) { rej(new Error("IndexedDB non disponibile")); return; }
      const r = indexedDB.open(CFG.chiave, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("dati");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return p;
  }
  function tx(mode, fn){ return open().then(d => new Promise((res, rej) => { const t = d.transaction("dati", mode); const os = t.objectStore("dati"); const q = fn(os); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); })); }
  return {
    get: k => tx("readonly", os => os.get(k)).catch(() => undefined),
    set: (k, v) => tx("readwrite", os => os.put(v, k)).then(() => { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch(e){} return true; }).catch(() => false),
    del: k => tx("readwrite", os => os.delete(k)).catch(() => false)
  };
})();

/* ---------------- impostazioni ---------------- */
const DEF = { dim:0, carattere:"standard", maiuscolo:"no", tema:"auto", movimento:"auto", voce:"", genere:"auto", velocita:0.9, pause:"normali" };
const imp = Object.assign({}, DEF, store.get("impostazioni", {}));
function applica(){
  const h = document.documentElement;
  h.dataset.carattere = imp.carattere; h.dataset.maiuscolo = imp.maiuscolo;
  if (imp.tema === "auto") delete h.dataset.tema; else h.dataset.tema = imp.tema;
  if (imp.movimento === "ridotto") h.dataset.movimento = "ridotto"; else delete h.dataset.movimento;
  h.style.fontSize = (100 + imp.dim * 10) + "%";
}
function salvaImp(){ store.set("impostazioni", imp); applica(); sincronizza(); }
applica();
const movimentoRidotto = () => imp.movimento === "ridotto" || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

/* ---------------- voce ---------------- */
const haVoce = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
const VOCI_M = /\b(diego|giuseppe|benigno|calimero|cataldo|gianni|lisandro|rinaldo|cosimo|luca|marco|roberto|paolo|matteo|male|maschil|uomo)\b|it-it-x-it[cd]/i;
const VOCI_F = /\b(isabella|elsa|fabiola|fiamma|imelda|irma|palmira|pierina|alice|federica|paola|emma|bianca|carla|silvia|google italiano|female|femminil|donna)\b|it-it-x-it[ab]/i;
let voci = [];
function caricaVoci(){ if (!haVoce) return; voci = speechSynthesis.getVoices() || []; riempiVoci(); }
if (haVoce) { caricaVoci(); if (speechSynthesis.addEventListener) speechSynthesis.addEventListener("voiceschanged", caricaVoci); else speechSynthesis.onvoiceschanged = caricaVoci; }
function vociLingua(){
  const lang = CFG.lingua.toLowerCase(), base = lang.slice(0, 2), norm = v => (v.lang || "").replace("_", "-").toLowerCase();
  return voci.filter(v => norm(v) === lang).concat(voci.filter(v => norm(v).startsWith(base) && norm(v) !== lang));
}
function punteggio(v){
  const n = v.name || ""; let s = 0;
  if (/natural|neural/i.test(n)) s += 60;
  if (/premium|enhanced|avanzat|siri/i.test(n)) s += 50;
  if (/google/i.test(n)) s += 30;
  if (/^(alice|federica|paola|luca|emma|isabella|diego|giuseppe|elsa)\b/i.test(n.replace(/^Microsoft\s+/i, ""))) s += 10;
  if (/espeak|compact|cosimo|desktop/i.test(n)) s -= 40;
  return s;
}
const genere = v => VOCI_M.test(v.name || "") ? "m" : VOCI_F.test(v.name || "") ? "f" : "";
function scegliVoce(){
  const l = vociLingua(), scelta = l.find(v => v.name === imp.voce);
  if (scelta) return scelta;
  const g = imp.genere, bonus = v => g === "auto" ? 0 : genere(v) === g ? 200 : genere(v) ? -200 : -50;
  return l.slice().sort((a, b) => (punteggio(b) + bonus(b)) - (punteggio(a) + bonus(a)))[0] || null;
}
const PAUSA = { virgola:220, punto_e_virgola:380, punto:600, domanda:700, puntini:850, riga:450, paragrafo:900, fine:0 };
function pezzi(t){
  const out = []; let start = 0; const n = t.length, cifra = c => /\d/.test(c || "");
  for (let i = 0; i < n; i++) {
    const c = t[i]; let k = null;
    if (".!?…".includes(c)) {
      if (c === "." && cifra(t[i-1]) && cifra(t[i+1])) continue;
      let j = i; while (j + 1 < n && ".!?…".includes(t[j+1])) j++;
      while (j + 1 < n && "\"»”’)]".includes(t[j+1])) j++;
      const m = t.slice(i, j + 1); k = /[?!]/.test(m) ? "domanda" : /…|\.\.\./.test(m) ? "puntini" : "punto"; i = j;
    } else if (c === ",") { if (cifra(t[i-1]) && cifra(t[i+1])) continue; k = "virgola"; }
    else if (c === ";" || c === ":") k = "punto_e_virgola";
    else if (c === "\n") { let j = i; while (j + 1 < n && /\s/.test(t[j+1])) j++; k = /\n[^\S\n]*\n/.test(t.slice(i, j + 1)) ? "paragrafo" : "riga"; i = j; }
    if (!k) continue;
    const seg = t.slice(start, i + 1);
    if (/[\p{L}\p{N}]/u.test(seg)) out.push({ t:seg.replace(/\s+/g, " "), k });
    else if (out.length && PAUSA[k] > PAUSA[out[out.length - 1].k]) out[out.length - 1].k = k;
    start = i + 1;
  }
  const resto = t.slice(start);
  if (/[\p{L}\p{N}]/u.test(resto)) out.push({ t:resto.replace(/\s+/g, " "), k:"fine" });
  return out;
}
let gettone = null;
function ferma(){ gettone = null; if (haVoce) { try { speechSynthesis.cancel(); } catch(e){} } $$("[data-azione='ascolta'][aria-pressed='true']").forEach(b => b.setAttribute("aria-pressed", "false")); }
/* parla(testo) restituisce una Promise che si risolve a fine lettura (o subito se la voce non c'è) */
function parla(testo){
  return new Promise(fine => {
    testo = String(testo || "").trim();
    if (!haVoce || !testo) { fine(); return; }
    ferma();
    const ps = imp.pause === "dispositivo" ? [{ t:testo.replace(/\s+/g, " "), k:"fine" }] : pezzi(testo);
    const mult = (imp.pause === "lunghe" ? 1.6 : 1) / Math.max(imp.velocita, 0.5) * 0.9;
    const tok = {}; gettone = tok; const v = scegliVoce(); let i = 0;
    const avanti = () => {
      if (gettone !== tok) { fine(); return; }
      if (i >= ps.length) { gettone = null; fine(); return; }
      const p = ps[i++], u = new SpeechSynthesisUtterance(p.t); let fatto = false;
      u.lang = CFG.lingua; if (v) u.voice = v; u.rate = imp.velocita; u.pitch = 1;
      const dopo = () => { if (fatto) return; fatto = true; setTimeout(avanti, i < ps.length ? Math.round(PAUSA[p.k] * mult) : 0); };
      u.onend = dopo; u.onerror = e => { if (e.error === "interrupted" || e.error === "canceled") { fatto = true; fine(); return; } dopo(); };
      speechSynthesis.speak(u);
    };
    setTimeout(avanti, 60);
  });
}

/* ---------------- annunci e conferme ---------------- */
let vivo = null;
function annuncia(msg){
  if (!vivo) { vivo = document.createElement("div"); vivo.className = "sr-only"; vivo.setAttribute("aria-live", "polite"); document.body.appendChild(vivo); }
  vivo.textContent = ""; setTimeout(() => { vivo.textContent = msg; }, 30);
}
/* conferma dentro la pagina: alert e confirm sono bloccati nelle cornici del blog */
function chiedi(msg, si, no){
  return new Promise(res => {
    const prima = document.activeElement, w = document.createElement("div");
    w.className = "pannello"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true");
    w.innerHTML = `<div class="box chiedi-box" style="max-width:460px"><p></p><div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-r="0"></button><button type="button" class="btn primary" data-r="1"></button></div></div>`;
    w.querySelector("p").textContent = msg;
    w.querySelector("[data-r='1']").textContent = si || "Sì";
    const bNo = w.querySelector("[data-r='0']"); if (no === null) bNo.remove(); else bNo.textContent = no || "No";
    const chiudi = r => { w.remove(); document.removeEventListener("keydown", esc); if (prima && prima.focus) prima.focus(); res(r); };
    const esc = e => { if (e.key === "Escape") chiudi(false); };
    w.addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (b) chiudi(b.dataset.r === "1"); });
    document.addEventListener("keydown", esc); document.body.appendChild(w);
    w.querySelector("[data-r='1']").focus();
  });
}

/* ---------------- pannelli ---------------- */
function apriPannello(id){
  const p = document.getElementById(id); if (!p) return;
  p.hidden = false; p._prima = document.activeElement;
  const f = p.querySelector("h2,[autofocus],button"); if (f) { if (!f.hasAttribute("tabindex") && f.tagName === "H2") f.setAttribute("tabindex", "-1"); f.focus(); }
}
function chiudiPannello(p){ p.hidden = true; ferma(); if (p._prima && p._prima.focus) p._prima.focus(); }
document.addEventListener("keydown", e => { if (e.key === "Escape") $$(".pannello:not([hidden])").forEach(chiudiPannello); });

function costruisciImpostazioni(){
  if ($("#pannello-impostazioni")) return;
  const w = document.createElement("div");
  w.className = "pannello"; w.id = "pannello-impostazioni"; w.hidden = true; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-labelledby", "imp-titolo");
  w.innerHTML = `<div class="box">
    <button type="button" class="btn ghost chiudi" data-chiudi aria-label="Chiudi le impostazioni">✕</button>
    <h2 id="imp-titolo">Impostazioni</h2>
    <p class="nota">Le scelte restano su questo dispositivo.</p>
    <label class="f">Grandezza del testo</label>
    <div class="row" style="margin:4px 0 12px"><button type="button" class="btn" data-dim="-1" aria-label="Testo più piccolo">A−</button><span id="imp-dim" aria-live="polite"></span><button type="button" class="btn" data-dim="1" aria-label="Testo più grande">A+</button></div>
    <label class="f">Carattere</label>
    <div class="seg" data-imp="carattere"><button type="button" data-v="standard">Standard</button><button type="button" data-v="leggibile">Alta leggibilità</button></div>
    <label class="f">Tutto maiuscolo (stampato)</label>
    <div class="seg" data-imp="maiuscolo"><button type="button" data-v="no">No</button><button type="button" data-v="si">Sì</button></div>
    <label class="f">Colori</label>
    <div class="seg" data-imp="tema"><button type="button" data-v="auto">Come il dispositivo</button><button type="button" data-v="chiaro">Chiari</button><button type="button" data-v="scuro">Scuri</button></div>
    <label class="f">Movimento</label>
    <div class="seg" data-imp="movimento"><button type="button" data-v="auto">Normale</button><button type="button" data-v="ridotto">Ridotto</button></div>
    <label class="f" for="imp-voce">Voce</label>
    <select id="imp-voce"></select>
    <div class="seg" data-imp="genere" style="margin-top:8px"><button type="button" data-v="auto">La più naturale</button><button type="button" data-v="f">Femminile</button><button type="button" data-v="m">Maschile</button></div>
    <label class="f">Velocità della voce</label>
    <div class="seg" data-imp="velocita"><button type="button" data-v="0.75">Lenta</button><button type="button" data-v="0.9">Normale</button><button type="button" data-v="1.05">Veloce</button></div>
    <label class="f">Pause alla punteggiatura</label>
    <div class="seg" data-imp="pause"><button type="button" data-v="normali">Normali</button><button type="button" data-v="lunghe">Lunghe</button><button type="button" data-v="dispositivo">Del dispositivo</button></div>
    <div class="row"><button type="button" class="btn teal" id="imp-prova"><span class="ico" aria-hidden="true">🔊</span> Prova la voce</button></div>
    <p class="nota" id="imp-nota-voce"></p>
    <hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
    <div class="row"><button type="button" class="btn" id="imp-azzera">Ricomincia da capo</button><span class="nota">Cancella stelle e progressi su questo dispositivo.</span></div>
  </div>`;
  document.body.appendChild(w);
  w.addEventListener("click", async e => {
    if (e.target === w || e.target.closest("[data-chiudi]")) { chiudiPannello(w); return; }
    const d = e.target.closest("[data-dim]"); if (d) { imp.dim = Math.max(-1, Math.min(4, imp.dim + Number(d.dataset.dim))); salvaImp(); return; }
    const b = e.target.closest("[data-imp] button");
    if (b) { const k = b.parentElement.dataset.imp; imp[k] = k === "velocita" ? Number(b.dataset.v) : b.dataset.v; if (k === "genere") imp.voce = ""; salvaImp(); riempiVoci(); return; }
    if (e.target.closest("#imp-prova")) { parla("Ciao! Questa è la voce dell'app. Ti piace, così? Se vuoi, scegline un'altra: la trovi qui sopra."); return; }
    if (e.target.closest("#imp-azzera")) { if (await chiedi("Vuoi cancellare stelle e progressi su questo dispositivo?", "Sì, ricomincia", "No")) { progressi.azzera(); annuncia("Progressi cancellati"); document.dispatchEvent(new CustomEvent("eduapp:azzerato")); } }
  });
  $("#imp-voce", w).addEventListener("change", e => { imp.voce = e.target.value; salvaImp(); });
  sincronizza(); riempiVoci();
}
function sincronizza(){
  const w = $("#pannello-impostazioni"); if (!w) return;
  $$("[data-imp]", w).forEach(s => $$("button", s).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v) === String(imp[s.dataset.imp]) ? "true" : "false")));
  const d = $("#imp-dim", w); if (d) d.textContent = ["Piccolo", "Normale", "Grande", "Più grande", "Molto grande", "Enorme"][imp.dim + 1];
}
function riempiVoci(){
  const sel = $("#imp-voce"), nota = $("#imp-nota-voce"); if (!sel) return;
  sel.innerHTML = "";
  if (!haVoce) { sel.innerHTML = "<option>Lettura ad alta voce non disponibile</option>"; sel.disabled = true; nota.textContent = "Questo browser non legge ad alta voce: prova con Chrome, Edge o Safari aggiornati."; return; }
  const l = vociLingua().sort((a, b) => punteggio(b) - punteggio(a)), cur = scegliVoce();
  if (!l.length) { sel.innerHTML = `<option value="">Voce del dispositivo</option>`; nota.textContent = "Non trovo voci italiane: puoi installarne una nelle impostazioni di sintesi vocale del sistema."; return; }
  l.forEach(v => { const o = document.createElement("option"); o.value = v.name; o.textContent = v.name.replace(/^Microsoft\s+/, "") + ({ m:" · maschile", f:" · femminile" }[genere(v)] || "") + (v.localService ? "" : " · online"); if (cur && v.name === cur.name) o.selected = true; sel.appendChild(o); });
  nota.textContent = "Le voci in cima sono le più naturali. Su PC usa Edge (voci «Natural»); su iPad scarica una voce italiana «avanzata» in Impostazioni › Accessibilità › Contenuto letto › Voci; su Android scegli la voce italiana di Google in alta qualità.";
}
function costruisciDocente(){
  const t = document.getElementById("per-il-docente"); if (!t || $("#pannello-docente")) return;
  const w = document.createElement("div");
  w.className = "pannello"; w.id = "pannello-docente"; w.hidden = true; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-labelledby", "doc-titolo");
  w.innerHTML = `<div class="box docente"><button type="button" class="btn ghost chiudi" data-chiudi aria-label="Chiudi">✕</button><h2 id="doc-titolo">Per il docente</h2><div class="trattini" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div>`;
  w.querySelector(".box").appendChild(t.content.cloneNode(true));
  w.addEventListener("click", e => { if (e.target === w || e.target.closest("[data-chiudi]")) chiudiPannello(w); });
  document.body.appendChild(w);
}

/* ---------------- progressi ---------------- */
const progressi = {
  tutti(){ return store.get("progressi", {}); },
  stelle(id){ return (this.tutti()[id] || 0); },
  salva(id, stelle){ const p = this.tutti(); if ((p[id] || 0) < stelle) { p[id] = stelle; store.set("progressi", p); } return p[id]; },
  azzera(){ store.del("progressi"); store.del("badge"); },
  badge(){ return store.get("badge", []); },
  daiBadge(nome){ const b = this.badge(); if (b.includes(nome)) return false; b.push(nome); store.set("badge", b); return true; }
};
function disegnaStelle(n, max){ max = max || 3; let h = `<span class="stelle" role="img" aria-label="${n} stelle su ${max}">`; for (let i = 1; i <= max; i++) h += `<span class="s${i <= n ? " on" : ""}" aria-hidden="true">★</span>`; return h + "</span>"; }

/* ---------------- collaudo ---------------- */
let fnCollaudo = null;
function registraCollaudo(fn){ fnCollaudo = fn; }
async function collaudo(){ return fnCollaudo ? await fnCollaudo() : []; }

/* ---------------- avvio ---------------- */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-azione]"); if (!b) return;
  const a = b.dataset.azione;
  if (a === "impostazioni") { costruisciImpostazioni(); apriPannello("pannello-impostazioni"); }
  else if (a === "docente") { costruisciDocente(); apriPannello("pannello-docente"); }
  else if (a === "ascolta") {
    if (b.getAttribute("aria-pressed") === "true") { ferma(); return; }
    const src = b.dataset.leggi ? $(b.dataset.leggi) : null, testo = b.dataset.testo || (src ? (src.innerText || src.textContent) : "");
    b.setAttribute("aria-pressed", "true");
    parla(testo).then(() => b.setAttribute("aria-pressed", "false"));
  }
});
if (!haVoce) document.addEventListener("DOMContentLoaded", () => $$("[data-azione='ascolta']").forEach(b => { b.hidden = true; }));
window.addEventListener("pagehide", ferma);

window.EduApp = { config:CFG, $, $$, store, db, impostazioni:imp, salvaImpostazioni:salvaImp, movimentoRidotto, haVoce, parla, ferma, annuncia, chiedi, apriPannello, progressi, disegnaStelle, registraCollaudo, collaudo, versione:"1.0" };
})();
