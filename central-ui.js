/* PROTECTTÚ — Central: globo 3D + tabelas de comunidades e utilizadores */
(function () {
  const $ = (id) => document.getElementById(id);
  let G1, G2;
  const opts = () => ({ onPick: (pt) => PT.toast(pt.label + (pt.sub ? " — " + pt.sub : "")) });
  function ensure() {
    if (G1 || !window.PTGlobe || !$("globe")) return;
    G1 = PTGlobe($("globe"), Object.assign(opts(), { radius: 0.46 })); G2 = PTGlobe($("globe2"), opts());
    document.querySelectorAll(".seg .tb").forEach((b) => b.addEventListener("click", () => {
      document.querySelectorAll(".seg .tb").forEach((x) => x.classList.toggle("on", x === b));
      $("gbox").classList.toggle("hidden", b.dataset.m !== "globe"); $("map2").classList.toggle("hidden", b.dataset.m !== "streets");
      dispatchEvent(new CustomEvent("pt-streets", { detail: { mode: b.dataset.m } }));
    }));
  }
  function focus(lat, lng, z) { ensure(); if (G1) { G1.focus(lat, lng, z); G2.focus(lat, lng, z); } }

  function update(c) {
    ensure(); if (!G1) return;
    const D = c.D, now = Date.now(), sel = c.sel, pts = [], users = [], sosBy = {}, lastBy = {};
    const all = Object.values(D.alerts).flat();
    all.forEach((a) => {
      if (typeof a.lat === "number" && (!lastBy[a.uid] || (a.ts || 0) > lastBy[a.uid].ts)) lastBy[a.uid] = { lat: a.lat, lng: a.lng, ts: a.ts || 0 };
      if (a.type === "sos" && !a.handled && now - (a.ts || now) < 864e5) sosBy[a.uid] = a;
    });
    all.forEach((a) => {                                                     // S.O.S ativos → ponto vermelho
      if (a.type !== "sos" || a.handled || typeof a.lat !== "number" || now - (a.ts || now) >= 864e5 || (sel && a.cid !== sel)) return;
      pts.push({ id: "s" + a.id, kind: "sos", lat: a.lat, lng: a.lng, label: "S.O.S — " + a.user, sub: c.cname(a.cid) + " · " + c.dt(a.ts) + (c.nAcks(a) ? " · respondido" : " · sem resposta") });
    });
    Object.entries(D.members).forEach(([cid, list]) => list.forEach((m) => {   // utilizadores → ponto ciano
      const pr = D.presence[m.uid], pos = pr && typeof pr.lat === "number" ? { lat: pr.lat, lng: pr.lng } : lastBy[m.uid] || null, sos = sosBy[m.uid];
      users.push({ m, cid, online: !!pr, pos, sos });
      if (pos && !(sos && typeof sos.lat === "number") && (!sel || cid === sel))
        pts.push({ id: "u" + m.uid, kind: "user", lat: pos.lat, lng: pos.lng, label: m.name, sub: c.cname(cid) + (pr ? " · online" : " · offline") });
    }));
    Object.entries(D.anti).forEach(([id, d]) => {                            // aparelhos roubados → laranja
      const p = d.pos, i = d.info || {}; if (!p || !(D.antiPub[id] || {}).stolen) return;
      pts.push({ id: "a" + id, kind: "stolen", lat: p.lat, lng: p.lng, label: "ROUBADO: " + (i.brand || "") + " " + (i.model || ""), sub: "visto " + c.dt(p.ts) });
    });
    Object.entries(D.police).forEach(([id, u]) => { if (typeof u.lat === "number") pts.push({ id: "p" + id, kind: "police", lat: u.lat, lng: u.lng, label: u.name, sub: u.number }); });
    G1.set(pts); G2.set(pts);

    const commRows = Object.keys(D.comms).map((cid) => {
      const al = D.alerts[cid] || [];
      return [c.cname(cid), (D.members[cid] || []).length, Object.values(D.presence).filter((p) => p.cid === cid).length, al.length, al.filter((a) => a.type === "sos" && !a.handled && now - (a.ts || now) < 864e5).length];
    });
    const cids = Object.keys(D.comms), shown = users.filter((u) => !sel || u.cid === sel);
    const userRows = shown.map((u) => [u.m.name, c.cname(u.cid), u.m.phone || "—", u.online ? "ONLINE" : "offline", u.sos ? "S.O.S" : "—", u.pos ? "✓" : "—"]);
    [["tCommsH", "tUsersH"], ["tCommsM", "tUsersM"]].forEach(([a, b]) => {
      if (!$(a)) return;
      c.fill($(a), ["COMUNIDADE", "MEMBROS", "ONLINE", "ALERTAS", "S.O.S"], commRows,
        { click: (i) => c.setSel(cids[i]), cls: (r) => (sel && r[0] === c.cname(sel) ? "selrow " : "") + (r[4] > 0 ? "sosr" : "") });
      c.fill($(b), ["UTILIZADOR", "COMUNIDADE", "TELEFONE", "ESTADO", "ALARME", "POS."], userRows,
        { click: (i) => { const u = shown[i]; const p = u.sos && typeof u.sos.lat === "number" ? u.sos : u.pos; if (p) focus(p.lat, p.lng, 2.4); else PT.toast("Sem posição conhecida para " + u.m.name); }, cls: (r) => (r[4] === "S.O.S" ? "sosr" : "") });
    });
    ["uHd", "uHd2"].forEach((id) => { if ($(id)) $(id).textContent = "Utilizadores — " + shown.length + (sel ? " (" + c.cname(sel) + ")" : " (todas as comunidades)"); });
  }
  window.PTCentral = { update, focus };
})();
