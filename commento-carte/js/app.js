/* Commento alle carte · ricerca, filtri, scheda della carta e pagina dell'argomento */
{
const { $, $$, store, annuncia } = EduApp;
const MAZZI = { Kids:"AI Game Circle · Kids", Junior:"AI Game Circle · Junior", Teens:"AI Game Debate · Teens", Docenti:"AI Game Debate · Docenti" };
const ORDINE = Object.keys(MAZZI);
const piano = s => s.replace(/<[^>]+>/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase();
const carte = CARTE.slice().sort((a, b) => ORDINE.indexOf(a.m) - ORDINE.indexOf(b.m) || a.id.localeCompare(b.id));
const indice = new Map(carte.map(c => [c.id, piano([c.id, c.t, c.s.join(" "), c.dom, c.d, c.p, c.c, c.g, c.q, ARGOMENTI[c.a - 1].t, c.ca ? "con cautela" : ""].join(" "))]));
let mazzo = "", arg = 0, trovate = carte, torna = null;
const cautela = c => c.ca ? '<span class="caut">CON CAUTELA</span>' : "";
const voce = (c, tema) => `<li><button type="button" class="voce ${c.m.toLowerCase()}" data-carta="${c.id}"><span class="cod">${c.id}</span><span><span class="tt">${c.t}</span><small>${tema ? MAZZI[c.m] : ARGOMENTI[c.a - 1].t}</small>${cautela(c)}</span></button></li>`;
/* solo #nome semplici: funzionano anche nell'anteprima */
const vai = h => { if (location.hash === "#" + h) mostra(); else location.hash = h; };

function disegnaFiltri(){
  const b = (v, t, on) => `<button type="button" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  $("#f-mazzo").innerHTML = b("", "Tutti", !mazzo) + ORDINE.map(m => b(m, m, mazzo === m)).join("");
  $("#f-arg").innerHTML = b(0, "Tutti", !arg) + ARGOMENTI.map(a => b(a.n, a.t, arg === a.n)).join("");
  $("#riga-tema").hidden = !arg;
  if (arg) $("#b-tema").textContent = "Leggi le norme di «" + ARGOMENTI[arg - 1].t + "»";
}
function disegnaLista(){
  const testo = piano($("#cerca").value).trim(), parole = testo.split(/\s+/).filter(Boolean);
  const cod = testo.match(/^([kjtd])\s*0?(\d{1,2})$/), id = cod && cod[1].toUpperCase() + cod[2].padStart(2, "0");
  trovate = carte.filter(c => (!mazzo || c.m === mazzo) && (!arg || c.a === arg) && (id ? c.id === id : parole.every(p => indice.get(c.id).includes(p))));
  $("#conta").textContent = trovate.length === 1 ? "1 carta" : trovate.length + " carte";
  $("#lista").innerHTML = trovate.length ? trovate.map(c => voce(c)).join("") : '<li class="vuoto">Nessuna carta con questa ricerca. Prova una parola più breve oppure premi «Mostra tutte».</li>';
}
const ascolta = (id, t) => `<button type="button" class="btn teal niente-stampa" data-azione="ascolta" data-leggi="${id}" aria-pressed="false"${EduApp.haVoce ? "" : " hidden"}><span class="ico" aria-hidden="true">🔊</span> ${t}</button>`;
function disegnaCarta(c){
  const a = ARGOMENTI[c.a - 1], prep = store.get("preparo", false), v = $("#vista-carta");
  const fila = trovate.includes(c) ? trovate : carte, i = fila.indexOf(c), prima = fila[i - 1], dopo = fila[i + 1];
  v.className = "card " + c.m.toLowerCase();
  v.innerHTML = `<button type="button" class="btn ghost niente-stampa" data-torna>← Torna all’elenco</button>
  <div class="testa"><span class="cod">${c.id}</span><h2 tabindex="-1">${c.t}</h2>${cautela(c)}</div>
  <p class="sotto">${MAZZI[c.m]} · ${a.t}</p>
  <div class="storia" id="storia">${c.s.map(p => `<p>${p}</p>`).join("")}<p class="dom">${c.dom}</p></div>
  <div class="row niente-stampa">${ascolta("#storia", "Ascolta la storia")}<button type="button" class="btn primary" id="b-apri" aria-expanded="false" aria-controls="commento"></button></div>
  <label class="prep niente-stampa"><input type="checkbox" id="preparo"${prep ? " checked" : ""}> Sto preparando la partita: apri subito il commento</label>
  <div id="commento" hidden>
    <div class="commento" id="testo-commento">
      <section><h3>Il dettaglio da guardare</h3><p>${c.d}</p></section>
      <div class="ragioni"><section><h3>Una ragione a favore</h3><p>${c.p}</p></section><section><h3>Una ragione contro</h3><p>${c.c}</p></section></div>
      <section><h3>Per chi conduce</h3><p>${c.g}</p></section>
      <section class="fin"><h3>Una domanda per continuare</h3><p>${c.q}</p></section>
    </div>
    <div class="row niente-stampa">${ascolta("#testo-commento", "Ascolta il commento")}</div>
    <details class="norme niente-stampa"><summary>Le norme di «${a.t}», in breve</summary><div>${a.norme}<p><strong>${a.statoTit}</strong></p>${a.stato}</div></details>
  </div>
  <div class="row niente-stampa"><button type="button" class="btn" data-tema="${a.n}">Vai all’argomento</button><button type="button" class="btn" id="b-stampa" data-collaudo="salta">🖨️ Stampa</button></div>
  <p class="solo-stampa">Commento non ufficiale, scritto con l’AI, a scopo didattico: non sostituisce i testi di legge né un parere legale. Giochi e progetto di Emilia Sera · EduGem · CC BY-NC-SA 4.0 · Testi delle carte aggiornati al 26 dicembre 2026.</p>
  <nav class="passi niente-stampa" aria-label="Altre carte">${prima ? `<button type="button" class="btn ghost" data-carta="${prima.id}">← ${prima.id} ${prima.t}</button>` : "<span></span>"}${dopo ? `<button type="button" class="btn ghost" data-carta="${dopo.id}">${dopo.id} ${dopo.t} →</button>` : ""}</nav>`;
  apri(prep);
}
function apri(si){
  $("#commento").hidden = !si;
  const b = $("#b-apri"); b.setAttribute("aria-expanded", si); b.textContent = si ? "Nascondi il commento" : "Abbiamo giocato, apri il commento";
}
function disegnaTema(a){
  $("#vista-tema").innerHTML = `<button type="button" class="btn ghost" data-torna>← Torna all’elenco</button>
  <h2 tabindex="-1">${a.t}</h2><h3>Il nodo comune</h3>${a.nodo}<h3>Le norme, in breve</h3>${a.norme}
  ${a.gruppi.map((g, i) => `<h3>${g}</h3><ul class="lista">${CARTE.filter(c => c.a === a.n && c.gr === i).map(c => voce(c, true)).join("")}</ul>`).join("")}
  <h3>${a.statoTit}</h3>${a.stato}`;
}
function mostra(){
  const h = decodeURIComponent(location.hash.slice(1)), c = carte.find(x => x.id.toLowerCase() === h.toLowerCase()), m = h.match(/^argomento-([1-8])$/), a = m && ARGOMENTI[m[1] - 1];
  EduApp.ferma();
  if ((c || a) && !$("#vista-elenco").hidden) torna = scrollY;
  $("#vista-elenco").hidden = !!(c || a); $("#vista-carta").hidden = !c; $("#vista-tema").hidden = !a;
  $(".app-head").hidden = !!(c || a);
  document.title = (c ? c.id + " " + c.t + " · " : a ? a.t + " · " : "") + "Commento alle carte";
  if (c) disegnaCarta(c); else if (a) disegnaTema(a);
  if (c || a) { scrollTo(0, 0); $((c ? "#vista-carta" : "#vista-tema") + " h2").focus({ preventScroll:true }); }
  else if (torna != null) { scrollTo(0, torna); torna = null; }
}
$("#cerca").addEventListener("input", disegnaLista);
$("#cerca").addEventListener("keydown", e => { if (e.key === "Enter" && trovate.length === 1) vai(trovate[0].id.toLowerCase()); });
$("#b-pulisci").addEventListener("click", () => { $("#cerca").value = ""; mazzo = ""; arg = 0; disegnaFiltri(); disegnaLista(); annuncia("Tutte le carte"); });
$("#f-mazzo").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mazzo = b.dataset.v; disegnaFiltri(); disegnaLista(); $(`#f-mazzo [data-v="${mazzo}"]`).focus(); });
$("#f-arg").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; arg = Number(b.dataset.v); disegnaFiltri(); disegnaLista(); $(`#f-arg [data-v="${arg}"]`).focus(); });
$("#b-tema").addEventListener("click", () => vai("argomento-" + arg));
$("main").addEventListener("click", e => {
  const c = e.target.closest("[data-carta]"), t = e.target.closest("[data-tema]");
  if (c) vai(c.dataset.carta.toLowerCase());
  else if (t) vai("argomento-" + t.dataset.tema);
  else if (e.target.closest("[data-torna]")) vai("elenco");
  else if (e.target.closest("#b-apri")) { const si = $("#commento").hidden; EduApp.ferma(); apri(si); annuncia(si ? "Commento aperto" : "Commento nascosto"); }
  else if (e.target.closest("#b-stampa")) window.print();
});
$("main").addEventListener("change", e => { if (e.target.id === "preparo") { store.set("preparo", e.target.checked); apri(e.target.checked); } });
addEventListener("hashchange", mostra);
document.addEventListener("eduapp:azzerato", () => { store.del("preparo"); mostra(); });

/* Collaudo: ogni carta si trova per codice, si apre chiusa e mostra tutte le parti del commento */
EduApp.registraCollaudo(async () => {
  const esiti = [];
  for (const c of carte) {
    $("#cerca").value = c.id; disegnaLista(); const trovata = trovate.length === 1 && trovate[0] === c;
    disegnaCarta(c); const chiusa = $("#commento").hidden; $("#b-apri").click();
    const parti = $$("#testo-commento section p").filter(p => p.textContent.trim()).length;
    const ok = trovata && chiusa && !$("#commento").hidden && parti === 5;
    esiti.push({ livello:c.id, ok, nota:ok ? "" : `trovata ${trovata}, chiusa ${chiusa}, parti ${parti}` });
  }
  for (const a of ARGOMENTI) {
    disegnaTema(a);
    const n = $$("#vista-tema .voce").length, attese = CARTE.filter(c => c.a === a.n).length;
    esiti.push({ livello:"argomento " + a.n, ok:n === attese && n > 0, nota:n + " carte su " + attese });
  }
  $("#cerca").value = ""; disegnaLista(); mostra();
  return esiti;
});
disegnaFiltri(); disegnaLista(); mostra();
}
