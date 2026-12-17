/* PROTECTTÚ — envia posição/bateria (Guardião ativo + app aberta) e, se o aparelho foi marcado como roubado, em silêncio */
import * as A from "./anti-api.js";
const cfg = PT.get("protecttu_anti", null);
if (cfg && cfg.id && A.configured) run(cfg.id);
async function run(id) {
  let stolen = false, n = 0;
  A.watchStolen(id, (v) => { stolen = !!v; });
  const tick = async () => {
    const c = PT.get("protecttu_anti", null); if (!c || !c.on) return;
    const guardian = !!(PT.get("protecttu_guardian", {}) || {}).on, here = /antirroubo\.html$/.test(location.pathname);
    if (!(stolen || guardian || here)) return;
    if (!stolen && n++ % 3) return;                                  // normal: de 3 em 3 min · roubado: todos os minutos
    if (stolen && navigator.permissions) {                           // roubado: nunca mostra pedidos de permissão
      try { if ((await navigator.permissions.query({ name: "geolocation" })).state !== "granted") return; } catch {}
    }
    const p = await A.getPos(); if (p) A.ping(id, p).catch(() => {});
  };
  setTimeout(tick, 2000); setInterval(tick, 60000);
}
