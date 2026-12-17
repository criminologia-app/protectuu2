/* PROTECTTÚ — escuta S.O.S da comunidade. Toca o alarme se eu for contacto de quem pediu ajuda. */
import * as api from "./community-api.js";
const s = PT.get("protecttu_session", null);
let ov = null;
const dismissed = new Set(PT.get("protecttu_seen_alerts", [])), shown = new Set();   // «visto» só quando alguém silencia/responde

async function start() {
  api.announcePresence(s).catch(() => {});
  const sharePos = () => {                                   // só com autorização explícita; arredondada a ~100 m
    if (!PT.get("protecttu_share_pos", false) || !navigator.geolocation || document.hidden) return;
    navigator.geolocation.getCurrentPosition((p) => api.setPresencePos({ lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000 }).catch(() => {}), () => {}, { timeout: 8000, maximumAge: 60000 });
  };
  setTimeout(sharePos, 3000); setInterval(sharePos, 60000);
  let me; try { me = await api.ensureAuth(); } catch { return; }
  const perfil = PT.get("protecttu_perfil", {}) || {};
  const myH = perfil.telefone ? await api.phoneHash(s.cid, PT.normPhone(perfil.telefone)) : null;
  api.watchAlerts(s.cid, (a) => {
    if (a.type !== "sos" || a.uid === me.uid || dismissed.has(a.id) || shown.has(a.id)) return;
    if (Date.now() - (a.ts || Date.now()) > 180000) return;            // ignora alertas antigos
    shown.add(a.id);
    { const contact = !!(myH && a.for && a.for[myH]); show(a, contact || (PT.get("protecttu_prefs", {}) || {}).rxAll !== false, contact); }
  });
}
function show(a, loud, contact) {
  if (ov) ov.remove();
  const close = () => { dismissed.add(a.id); PT.set("protecttu_seen_alerts", [...dismissed].slice(-30)); PTAlarm.siren(false); ov && ov.remove(); ov = null; };
  ov = PT.el("div", { class: "gd-overlay", role: "alertdialog", "aria-live": "assertive" },
    PT.el("h2", { text: "🚨 S.O.S — " + a.user }),
    PT.el("p", { class: "muted", text: `Pede ajuda${contact ? " (é um dos seus contactos)" : ""} · ${PT.fmtDate(a.ts)}` }),
    typeof a.lat === "number" ? PT.el("a", { class: "btn-secondary", target: "_blank", rel: "noopener noreferrer", href: `https://maps.google.com/?q=${a.lat},${a.lng}`, text: "📍 Ver localização" }) : null,
    PT.el("button", { class: "btn-primary", text: "✋ Já vi / vou ajudar", onclick: () => { api.ackAlert(s.cid, a.id).catch(() => {}); close(); } }),
    PT.el("button", { class: "btn-secondary", text: "Silenciar", onclick: close }));
  document.body.append(ov);
  navigator.vibrate && navigator.vibrate([400, 150, 400]);
  loud ? PTAlarm.siren(true) : PTAlarm.beep();
}
const pAll = document.getElementById("pAll");
if (pAll) { pAll.checked = (PT.get("protecttu_prefs", {}) || {}).rxAll !== false; pAll.onchange = () => PT.set("protecttu_prefs", { ...(PT.get("protecttu_prefs", {}) || {}), rxAll: pAll.checked }); }
if (s && api.configured) start();

/* Mantém «a última posição conhecida» fresca (só com a permissão de localização já concedida) — usada no SMS imediato do S.O.S */
(function () {
  const refreshLast = async () => {
    try {
      if (document.hidden || !navigator.geolocation) return;
      const st = navigator.permissions && (await navigator.permissions.query({ name: "geolocation" })); if (st && st.state !== "granted") return;
      navigator.geolocation.getCurrentPosition((p) => PT.set("protecttu_lastpos", { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), ts: Date.now() }), () => {}, { timeout: 8000, maximumAge: 120000 });
    } catch (e) { /* ignorar */ }
  };
  setTimeout(refreshLast, 2500); setInterval(refreshLast, 5 * 60000);
})();
