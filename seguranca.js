import * as API from "./safety-api.js";
const $ = (id) => document.getElementById(id), el = PT.el, Z = window.PTZones;
let incidents = [], cells = {}, pos = PT.get("protecttu_lastpos", null), map, layer, pin, pickMode = false, rpos = null;
if (!API.configured) $("cfgNotice").classList.remove("hidden");

/* ---------- abas ---------- */
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
  document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("hidden", p.id !== t.dataset.tab));
  if (t.dataset.tab === "pMapa") initMap();
}));
const go = (id) => document.querySelector(`.tab[data-tab="${id}"]`).click();

/* ---------- posição ---------- */
function locate() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => { pos = { lat: p.coords.latitude, lng: p.coords.longitude, ts: Date.now() }; PT.set("protecttu_lastpos", pos); res(pos); }, () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  });
}
$("locBtn").onclick = async () => { $("rText").textContent = "A obter a posição…"; if (!(await locate())) PT.toast("Sem localização: ative o GPS e a permissão.", "err"); draw(); };

/* ---------- resumo ---------- */
const TIPS = {
  alto: ["Evite andar sozinho/a e com o telemóvel à vista; prefira ruas movimentadas.", "Avise um contacto da sua rota e mantenha o S.O.S ao alcance.", "Se puder, escolha outro caminho ou transporte de confiança."],
  atencao: ["Fique atento/a ao que o rodeia e evite distrações (auscultadores, telemóvel na mão).", "Prefira ruas iluminadas e partilhe a localização com alguém.", ],
  boa: ["Os utilizadores reportaram esta zona como tranquila, mas mantenha o bom senso.", "Mesmo em zonas boas, não mostre objetos de valor."],
  neutra: ["Há poucas ocorrências reportadas: mantenha cuidados normais.", "Ajude a melhorar o mapa reportando o que observar."],
  sem: ["Ainda não há dados para esta zona. Isto NÃO significa que seja segura.", "Mantenha cuidados normais e, se observar algo, reporte."],
};
function draw() {
  cells = Z.compute(incidents, Date.now());
  const lv = $("rLevel"), by = $("rBy"); by.replaceChildren();
  if (!pos) { lv.replaceChildren(el("span", { class: "zbadge", style: "background:#5d687c", text: "Sem posição" })); $("rText").textContent = "Toque em «Usar a minha posição» para ver o nível de risco à sua volta."; $("rTips").replaceChildren(...TIPS.sem.map((t) => el("li", { text: t }))); }
  else {
    const s = Z.around(cells, pos.lat, pos.lng), L = Z.LEVEL[s.level];
    lv.replaceChildren(el("span", { class: "zbadge", style: "background:" + L[1], text: L[0] }));
    $("rText").textContent = s.n ? `${s.n} ocorrência(s) reportada(s) num raio de ≈1,5 km nos últimos 60 dias.` + (s.neg >= 4 && s.night / s.neg >= 0.5 ? " A maioria aconteceu à noite." : "") : "Sem ocorrências reportadas nesta zona nos últimos 60 dias.";
    Object.entries(s.by).forEach(([t, n]) => by.append(el("span", { class: "chip2", text: `${Z.TYPES[t].l}: ${n}` })));
    $("rTips").replaceChildren(...TIPS[s.level].map((t) => el("li", { text: t })));
  }
  $("rNote").textContent = `Baseado em ${incidents.length} ocorrência(s) reportada(s) por utilizadores. Dados incompletos: use como apoio, não como garantia.`;
  if (map) drawCells();
  notices();
}

/* ---------- mapa ---------- */
async function initMap() {
  if (!window.L) { try { await PT.loadLeaflet(); } catch (e) { $("zmap").textContent = "O mapa não carregou: falta o ficheiro leaflet.js no site. Abra diagnostico.html para ver o que falta."; return; } }
  if (!map) {
    map = L.map("zmap", { attributionControl: false }).setView(pos ? [pos.lat, pos.lng] : [-8.839, 13.289], 14);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map); layer = L.layerGroup().addTo(map);
    map.on("click", (e) => { if (pickMode) { pickMode = false; setReportPos(e.latlng.lat, e.latlng.lng); go("pReportar"); } });
  }
  setTimeout(() => { map.invalidateSize(); drawCells(); if (pos) map.setView([pos.lat, pos.lng], 14); }, 80);
}
function drawCells() {
  layer.clearLayers(); const C = Z.CELL;
  Object.values(cells).forEach((c) => {
    const col = Z.LEVEL[c.level][1];
    const r = L.rectangle([[c.lat0, c.lng0], [c.lat0 + C, c.lng0 + C]], { color: col, weight: 1, fillColor: col, fillOpacity: 0.35 }).addTo(layer);
    const box = el("div", {}, el("b", { text: Z.LEVEL[c.level][0] }), el("div", { text: c.n + " ocorrência(s) · pontuação " + c.score }), ...Object.entries(c.by).map(([t, n]) => el("div", { text: Z.TYPES[t].l + ": " + n })));
    r.bindPopup(box);
  });
  if (pos) { pin && pin.remove(); pin = L.circleMarker([pos.lat, pos.lng], { radius: 7, color: "#fff", fillColor: "#00f2fe", fillOpacity: 1 }).addTo(layer); }
}

/* ---------- reportar ---------- */
Object.entries(Z.TYPES).forEach(([k, v]) => $("rTipo").append(el("option", { value: k, text: (v.neg ? "⚠️ " : "✅ ") + v.l })));
function setReportPos(lat, lng) { rpos = { lat, lng }; $("rPos").textContent = `Lat ${lat.toFixed(3)}, Lng ${lng.toFixed(3)} (arredondado)`; }
$("rUse").onclick = async () => { const p = await locate(); if (p) { setReportPos(p.lat, p.lng); draw(); } else PT.toast("Sem localização.", "err"); };
$("rPick").onclick = () => { pickMode = true; PT.toast("Toque no mapa para escolher o local"); go("pMapa"); };
$("rForm").addEventListener("submit", async (e) => {
  e.preventDefault(); $("rErr").textContent = "";
  if (!rpos) { $("rErr").textContent = "Escolha a posição (a sua ou no mapa)."; return; }
  const last = PT.get("protecttu_last_report", 0); if (Date.now() - last < 120000) { $("rErr").textContent = "Aguarde 2 minutos entre ocorrências."; return; }
  try { await API.reportIncident({ t: $("rTipo").value, lat: rpos.lat, lng: rpos.lng, d: $("rDesc").value }); PT.set("protecttu_last_report", Date.now()); $("rDesc").value = ""; PT.toast("Obrigado! Ocorrência enviada."); go("pResumo"); }
  catch (err) { $("rErr").textContent = "Não foi possível enviar (" + (err.code || err.message) + ")."; }
});

/* ---------- conselhos ---------- */
$("adv").replaceChildren(...window.PT_ADVICE.map((a) => el("details", { class: "glass-card adv", id: "adv_" + a.id }, el("summary", { text: a.t }), el("ul", { class: "tips" }, a.i.map((t) => el("li", { text: t }))))));

/* ---------- perguntas ---------- */
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ");
const STOP = new Set("o a os as um uma de do da dos das em no na nos nas que como se me meu minha por para com e ou ao aos ser ter".split(" "));
function search(q) {
  const tk = norm(q).split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)); if (!tk.length) return [];
  const docs = window.PT_FAQ.map((f) => ({ kind: "faq", f, text: norm(f.q + " " + f.tags + " " + f.a) })).concat(window.PT_ADVICE.map((a) => ({ kind: "adv", a, text: norm(a.t + " " + a.tags + " " + a.i.join(" ")) })));
  return docs.map((d) => ({ d, s: tk.reduce((n, w) => n + (d.text.indexOf(w) >= 0 ? 1 : 0) + (d.kind === "faq" && norm(d.f.q + d.f.tags).indexOf(w) >= 0 ? 1 : 0), 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
}
$("qSearch").addEventListener("input", () => {
  const q = $("qSearch").value.trim(), res = $("qRes"); res.replaceChildren(); if (q.length < 3) return;
  const r = search(q);
  if (!r.length) { res.append(el("p", { class: "muted", text: "Não encontrei uma resposta. Pode perguntar à Central aqui em baixo." })); return; }
  r.forEach(({ d }) => res.append(d.kind === "faq" ? el("div", { class: "item" }, el("div", { class: "grow" }, el("strong", { text: d.f.q }), el("div", { class: "body", text: d.f.a })))
    : el("div", { class: "item" }, el("div", { class: "grow" }, el("strong", { text: d.a.t }), el("ul", { class: "tips" }, d.a.i.map((t) => el("li", { text: t })))))));
});
$("qForm").addEventListener("submit", async (e) => {
  e.preventDefault(); $("qErr").textContent = ""; const t = $("qText").value.trim();
  if (t.length < 3) { $("qErr").textContent = "Escreva a pergunta."; return; }
  try { await API.askQuestion(t); $("qText").value = ""; PT.toast("Pergunta enviada à Central."); } catch (err) { $("qErr").textContent = "Não foi possível enviar (" + (err.code || err.message) + ")."; }
});
function mine(l) {
  const box = $("qMine"); box.replaceChildren(); if (!l.length) { box.append(el("p", { class: "muted", text: "Ainda não fez perguntas." })); return; }
  l.forEach((q) => box.append(el("div", { class: "item" + (q.answer ? "" : "") }, el("div", { class: "grow" }, el("div", { class: "meta", text: PT.fmtDate(q.ts) }), el("div", { class: "body", text: q.text }),
    q.answer ? el("div", { class: "body", style: "margin-top:8px;padding:8px 10px;border-left:3px solid var(--neon)" }, el("b", { text: "Central: " }), q.answer) : el("div", { class: "meta", text: "⏳ A aguardar resposta da Central" })))));
}

/* ---------- avisos da Central ---------- */
let noticeList = [];
const dist = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const SEV = { info: ["Informação", "#00f2fe"], atencao: ["Atenção", "#fbbf24"], perigo: ["Perigo", "#ff4d4f"] };
function notices() {
  const box = $("nList"); box.replaceChildren();
  if (!noticeList.length) { box.append(el("p", { class: "muted", text: "Sem avisos da Central neste momento." })); return; }
  noticeList.forEach((n) => {
    const near = pos && typeof n.lat === "number" ? dist(pos.lat, pos.lng, n.lat, n.lng) : null, local = typeof n.lat === "number";
    const [lb, col] = SEV[n.sev] || SEV.info;
    box.append(el("div", { class: "glass-card" }, el("span", { class: "zbadge", style: "background:" + col, text: lb }), el("h3", { style: "margin-top:8px", text: n.title }),
      el("p", { class: "muted", style: "white-space:pre-wrap", text: n.text }),
      el("div", { class: "meta", text: PT.fmtDate(n.ts) + (local ? (near != null ? ` · a ${near.toFixed(1)} km de si` + (near <= (n.rad || 3) ? " (zona do aviso)" : "") : " · zona específica") : " · para todos") })));
  });
}

/* ---------- arranque ---------- */
draw();
if (API.configured) {
  API.watchIncidents((l) => { incidents = l; draw(); });
  API.watchNotices((l) => { noticeList = l; notices(); });
  API.watchMyQuestions(mine);
} else mine([]);
locate().then(() => draw());
