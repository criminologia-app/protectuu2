import * as A from "./anti-api.js";
const $ = (id) => document.getElementById(id), show = (id, on = true) => $(id).classList.toggle("hidden", !on);
let cfg = PT.get("protecttu_anti", null), maps = {}, own = null, stopOwn = null, ownData = null, ownStolen = null;
if (!A.configured) show("cfgNotice");

/* ---- ponte com o Encontrar Dispositivo (Google) / Buscar (Apple) ---- */
const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua);
const link = (href, t) => PT.el("a", { class: "btn-secondary btn-block", href, target: "_blank", rel: "noopener noreferrer", text: t });
const sf = $("sysFind");
if (!ios) sf.append(link("https://www.google.com/android/find", "Abrir Encontrar Dispositivo (Google)"), PT.el("p", { class: "muted", text: "Ative em Definições → Google → Encontrar Dispositivo (ou «Find Hub»), com a localização ligada." }));
if (!android) sf.append(link("https://www.icloud.com/find", "Abrir Buscar (Apple)"), PT.el("p", { class: "muted", text: "Ative em Definições → [o seu nome] → Buscar → Buscar iPhone e «Enviar última localização»." }));
sf.append(PT.el("p", { class: "muted", text: "Se o telemóvel for roubado: use estes serviços noutro aparelho para o localizar ou marcar como perdido, e use aqui o código para registar a posição e gerar o relatório." }));

/* ---- mapas ---- */
function mk(id) {
  if (maps[id]) return maps[id];
  if (!window.L) { const m = document.getElementById(id); if (m && !m.textContent) m.textContent = "O mapa não carregou: falta o ficheiro leaflet.js no site. Abra diagnostico.html."; return null; }
  const m = L.map(id, { attributionControl: false }).setView([-8.839, 13.289], 12);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(m);
  return (maps[id] = { m, g: L.layerGroup().addTo(m) });
}
const pin = (o, p, label) => { o.g.clearLayers(); L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", html: '<span class="rdot2"></span>', iconSize: [16, 16] }) }).bindTooltip(label).addTo(o.g); o.m.setView([p.lat, p.lng], 16); };

/* ---- ficha / registo ---- */
function paintState() {
  const reg = !!(cfg && cfg.id);
  show("sFicha", !reg); show("sReg", reg);
  if (reg) $("aOn").checked = !!cfg.on;
  $("sub").textContent = reg ? (cfg.on ? "Proteção ativa" : "Proteção registada (localização desligada)") : "Proteja o seu telemóvel";
}
$("aForm").addEventListener("submit", async (e) => {
  e.preventDefault(); $("aErr").textContent = "";
  const v = (id) => $(id).value.trim(), digits = (s) => s.replace(/\D/g, "");
  if (!v("aOwner") || !v("aBrand") || !v("aModel")) { $("aErr").textContent = "Preencha o nome, a marca e o modelo."; return; }
  if (!A.luhn(v("aImei"))) { $("aErr").textContent = "IMEI 1 inválido: são 15 dígitos (marque *#06#)."; return; }
  if (v("aImei2") && !A.luhn(v("aImei2"))) { $("aErr").textContent = "IMEI 2 inválido."; return; }
  if (!$("aConsent").checked) { $("aErr").textContent = "É preciso autorizar para continuar."; return; }
  const info = { owner: v("aOwner"), brand: v("aBrand"), model: v("aModel"), imei: digits(v("aImei")) };
  [["ownerTel", "aOwnerTel"], ["color", "aColor"], ["imei2", "aImei2"], ["serial", "aSerial"], ["operator", "aOp"], ["notes", "aNotes"]].forEach(([k, id]) => { if (v(id)) info[k] = k === "imei2" ? digits(v(id)) : v(id); });
  $("aGo").disabled = true;
  try {
    const r = await A.register(info);
    cfg = { id: r.id, on: false, since: Date.now() }; PT.set("protecttu_anti", cfg);
    $("codeBox").textContent = r.code; show("codeWrap"); paintState();
  } catch (err) { $("aErr").textContent = "Não foi possível guardar (" + (err.code || err.message) + "). Republique as regras do Firebase."; }
  finally { $("aGo").disabled = false; }
});
$("codeCopy").onclick = () => navigator.clipboard?.writeText($("codeBox").textContent).then(() => PT.toast("Código copiado"), () => PT.toast("Copie manualmente", "err"));
$("codeOk").onchange = () => { if ($("codeOk").checked) { show("codeWrap", false); $("codeBox").textContent = ""; } };   // apaga o código do ecrã
$("aOn").onchange = () => { cfg.on = $("aOn").checked; PT.set("protecttu_anti", cfg); paintState(); PT.toast(cfg.on ? "Localização anti-roubo ativada" : "Desativada"); };
$("locBtn").onclick = async () => {
  $("myInfo").textContent = "A obter posição…"; const [p, b] = await Promise.all([A.getPos(), A.getBattery()]);
  if (!p) { $("myInfo").textContent = "Sem localização: ative o GPS e a permissão."; return; }
  show("myMap"); const o = mk("myMap"); if (o) { pin(o, p, "Está aqui"); setTimeout(() => o.m.invalidateSize(), 100); }
  $("myInfo").textContent = `Lat ${p.lat.toFixed(5)}, Lng ${p.lng.toFixed(5)} (±${p.acc} m)` + (b ? ` · bateria ${b.bat}%${b.chg ? " (a carregar)" : ""}` : "");
  PT.set("protecttu_lastpos", { lat: p.lat, lng: p.lng, acc: p.acc, ts: Date.now() });
};

/* ---- dono noutro aparelho ---- */
$("ownGo").onclick = async () => {
  $("ownErr").textContent = ""; $("ownGo").disabled = true;
  try {
    const id = await A.claim($("ownCode").value); own = id; $("ownCode").value = "";
    show("ownBox"); const o = mk("ownMap"); setTimeout(() => o && o.m.invalidateSize(), 150);
    if (stopOwn) stopOwn();
    stopOwn = await A.watchOwner(id, (d) => { ownData = d; paintOwn(); }, () => { $("ownErr").textContent = "Sem acesso a este aparelho."; });
    A.watchStolen(id, (v) => { ownStolen = v; paintOwn(); });
  } catch (err) { $("ownErr").textContent = /30/.test(err.message) ? err.message : "Código inválido ou sem ligação."; }
  finally { $("ownGo").disabled = false; }
};
const rel = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? "agora" : m < 60 ? `há ${m} min` : `há ${Math.round(m / 60)} h`; };
function paintOwn() {
  const d = ownData || {}, i = d.info || {}, p = d.pos;
  $("ownState").textContent = ownStolen ? `🚨 MARCADO COMO ROUBADO (${PT.fmtDate(ownStolen)}). Se alguém abrir o PROTECTTÚ nesse telemóvel com internet, a posição chega aqui.` : `Aparelho: ${i.brand || "?"} ${i.model || ""} — protegido.`;
  $("ownStolen").textContent = ownStolen ? "✅ Recuperado — desmarcar" : "🚨 Marcar como ROUBADO";
  const o = maps.ownMap;
  if (p && o) { pin(o, p, i.model || "Aparelho"); (d.trail ? Object.values(d.trail) : []).forEach((t) => L.circleMarker([t.lat, t.lng], { radius: 3, color: "#ff9d2e" }).addTo(o.g)); }
  $("ownInfo").textContent = p ? `Última posição ${rel(p.ts)}: ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} (±${p.acc || "?"} m)` + (p.bat != null ? ` · bateria ${p.bat}%${p.chg ? " (a carregar)" : ""}` : "") : "Ainda sem posição registada (o aparelho só envia com o Guardião ativo e a app aberta).";
  const pol = PT.get("protecttu_policia", null); show("ownSms", !!(pol && pol.numero)); if (pol && pol.numero) $("ownSms").href = PT.smsLink([pol.numero], report());
}
function report() {
  const d = ownData || {}, i = d.info || {}, p = d.pos;
  return ["RELATÓRIO DE ROUBO — PROTECTTÚ", `Aparelho: ${i.brand || ""} ${i.model || ""} (${i.color || "—"})`, `IMEI: ${i.imei || "—"}${i.imei2 ? " / " + i.imei2 : ""}   Série: ${i.serial || "—"}`,
    `Operadora/SIM: ${i.operator || "—"}`, `Proprietário: ${i.owner || "—"} ${i.ownerTel || ""}`, ownStolen ? `Marcado como roubado: ${PT.fmtDate(ownStolen)}` : "Ainda não marcado como roubado",
    p ? `Última posição: https://maps.google.com/?q=${p.lat},${p.lng} (${PT.fmtDate(p.ts)}${p.bat != null ? ", bateria " + p.bat + "%" : ""})` : "Sem posição registada", i.notes ? "Notas: " + i.notes : ""].filter(Boolean).join("\n");
}
$("ownStolen").onclick = async () => {
  if (!own) return;
  if (!ownStolen && !confirm("Marcar este aparelho como ROUBADO?")) return;
  try { await A.setStolen(own, !ownStolen); PT.toast(ownStolen ? "Desmarcado" : "Marcado como roubado"); } catch { PT.toast("Sem permissão — republique as regras", "err"); }
};
$("ownCopy").onclick = () => navigator.clipboard?.writeText(report()).then(() => PT.toast("Relatório copiado"), () => PT.toast("Não foi possível copiar", "err"));
paintState();
