/* PROTECTTÚ — globo 3D em canvas (projeção ortográfica), sem dependências.
   PTGlobe(canvas, { onPick }) → { set(points), focus(lat,lng,zoom), auto(bool), destroy() }
   point = { id, lat, lng, kind: "user"|"sos"|"stolen"|"police", label, sub }          */
(function () {
  const D = Math.PI / 180, TAU = Math.PI * 2;
  let LAND = null;
  function land() {
    if (LAND) return LAND; LAND = [];
    const t = window.PT_LAND; if (!t) return LAND;
    const sc = t.transform.scale, tr = t.transform.translate;
    const arcs = t.arcs.map((a) => { let x = 0, y = 0; return a.map((p) => { x += p[0]; y += p[1]; return [x * sc[0] + tr[0], y * sc[1] + tr[1]]; }); });
    const arc = (i) => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
    const ring = (ids) => { let o = []; ids.forEach((i, k) => { const a = arc(i); o = o.concat(k ? a.slice(1) : a); }); return o; };
    const obj = t.objects.land, gs = obj.type === "GeometryCollection" ? obj.geometries : [obj];
    const push = (r) => LAND.push(r.map((p) => { const f = p[1] * D; return [Math.sin(f), Math.cos(f), p[0] * D]; }));   // [sinφ, cosφ, λ]
    gs.forEach((g) => { if (g.type === "Polygon") g.arcs.forEach((r) => push(ring(r))); else if (g.type === "MultiPolygon") g.arcs.forEach((p) => p.forEach((r) => push(ring(r)))); });
    return LAND;
  }
  const GRAT = [];                                                        // paralelos e meridianos de 20° em 20°
  for (let lat = -80; lat <= 80; lat += 20) { const l = []; for (let lng = -180; lng <= 180; lng += 6) l.push([lat, lng]); GRAT.push(l); }
  for (let lng = -180; lng < 180; lng += 20) { const l = []; for (let lat = -90; lat <= 90; lat += 6) l.push([lat, lng]); GRAT.push(l); }

  window.PTGlobe = function (canvas, opts) {
    opts = opts || {};
    const ctx = canvas.getContext("2d"), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const st = { l0: 13.3 * D, p0: -6 * D, zoom: 1, pts: [], hit: [], auto: !reduce && opts.auto !== false, idle: 0, drag: null, tgt: null, hover: null, t: 0 };
    const tip = document.createElement("div"); tip.className = "gtip"; tip.style.display = "none"; canvas.parentElement.append(tip);

    function P(sf, cf, lam) {                                              // → [x, y, z] com z>0 = face visível
      const a = lam - st.l0, x = cf * Math.sin(a), y0 = sf, z0 = cf * Math.cos(a), c = Math.cos(st.p0), s = Math.sin(st.p0);
      return [x, y0 * c - z0 * s, y0 * s + z0 * c];
    }
    const PL = (lat, lng) => P(Math.sin(lat * D), Math.cos(lat * D), lng * D);

    function frame() {
      st.raf = requestAnimationFrame(frame);
      const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
      const d = Math.min(2, devicePixelRatio || 1);
      if (canvas.width !== Math.round(W * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
      st.t += 0.016;
      if (st.tgt) {                                                         // animação de foco
        const k = 0.08; let dl = st.tgt.l0 - st.l0; while (dl > Math.PI) dl -= TAU; while (dl < -Math.PI) dl += TAU;
        st.l0 += dl * k; st.p0 += (st.tgt.p0 - st.p0) * k; st.zoom += (st.tgt.zoom - st.zoom) * k;
        if (Math.abs(dl) < 0.002 && Math.abs(st.tgt.p0 - st.p0) < 0.002) st.tgt = null;
      } else if (st.auto && !st.drag) { st.idle++; if (st.idle > 240) st.l0 += 0.0016; }
      const cx = W / 2, cy = H / 2, R = Math.min(W, H) * (opts.radius || 0.4) * st.zoom;
      // halo / atmosfera
      let g = ctx.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.22); g.addColorStop(0, "rgba(39,230,255,.38)"); g.addColorStop(1, "rgba(39,230,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.22, 0, TAU); ctx.fill();
      // oceano
      g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      g.addColorStop(0, "#14506f"); g.addColorStop(0.55, "#082436"); g.addColorStop(1, "#030a11");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
      // grelha
      ctx.strokeStyle = "rgba(39,230,255,.13)"; ctx.lineWidth = 1;
      GRAT.forEach((l) => { ctx.beginPath(); let on = false; l.forEach((q) => { const p = PL(q[0], q[1]); if (p[2] > 0) { const X = cx + R * p[0], Y = cy - R * p[1]; on ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); on = true; } else on = false; }); ctx.stroke(); });
      // continentes (pontos escondidos ficam no limbo)
      ctx.fillStyle = "rgba(34,211,200,.20)"; ctx.strokeStyle = "rgba(60,235,255,.75)"; ctx.lineWidth = 1.1;
      land().forEach((r) => {
        ctx.beginPath(); let any = false;
        for (let i = 0; i < r.length; i++) {
          const p = P(r[i][0], r[i][1], r[i][2]); let x = p[0], y = p[1];
          if (p[2] > 0) any = true; else { const m = Math.hypot(x, y) || 1; x /= m; y /= m; }
          i ? ctx.lineTo(cx + R * x, cy - R * y) : ctx.moveTo(cx + R * x, cy - R * y);
        }
        if (any) { ctx.closePath(); ctx.fill(); ctx.stroke(); }
      });
      // sombra esférica (efeito de bolha)
      g = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.2, cx, cy, R * 1.02);
      g.addColorStop(0, "rgba(255,255,255,.10)"); g.addColorStop(0.6, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.55)");
      ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.restore();
      ctx.strokeStyle = "rgba(39,230,255,.65)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
      // pontos
      st.hit = [];
      const order = { user: 0, police: 1, stolen: 2, sos: 3 };
      st.pts.slice().sort((a, b) => order[a.kind] - order[b.kind]).forEach((pt) => {
        const p = PL(pt.lat, pt.lng); if (p[2] <= 0.02) return;
        const X = cx + R * p[0], Y = cy - R * p[1], pulse = (Math.sin(st.t * 4) + 1) / 2;
        const col = pt.kind === "sos" ? "255,23,68" : pt.kind === "stolen" ? "255,157,46" : pt.kind === "police" ? "80,140,255" : "39,230,255";
        const r = pt.kind === "sos" ? 5.5 : 3.6;
        if (pt.kind === "sos" || pt.kind === "stolen") { ctx.strokeStyle = "rgba(" + col + "," + (1 - pulse) + ")"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, r + 3 + pulse * 14, 0, TAU); ctx.stroke(); }
        const gg = ctx.createRadialGradient(X, Y, 0, X, Y, r * 3.2); gg.addColorStop(0, "rgba(" + col + ",.9)"); gg.addColorStop(1, "rgba(" + col + ",0)");
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(X, Y, r * 3.2, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgb(" + col + ")"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2;
        ctx.beginPath(); if (pt.kind === "police") ctx.rect(X - r, Y - r, r * 2, r * 2); else ctx.arc(X, Y, r, 0, TAU); ctx.fill(); ctx.stroke();
        st.hit.push({ pt, X, Y, r: Math.max(10, r + 6) });
      });
    }

    const loc = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    function pick(x, y) { let best = null, bd = 1e9; st.hit.forEach((h) => { const dd = Math.hypot(h.X - x, h.Y - y); if (dd < h.r && dd < bd) { bd = dd; best = h; } }); return best; }
    canvas.addEventListener("pointerdown", (e) => { st.drag = { x: e.clientX, y: e.clientY, moved: 0 }; st.tgt = null; st.idle = 0; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
    canvas.addEventListener("pointermove", (e) => {
      if (st.drag) {
        const dx = e.clientX - st.drag.x, dy = e.clientY - st.drag.y; st.drag.moved += Math.abs(dx) + Math.abs(dy);
        const k = 0.006 / st.zoom; st.l0 -= dx * k; st.p0 = Math.max(-1.3, Math.min(1.3, st.p0 + dy * k)); st.drag.x = e.clientX; st.drag.y = e.clientY; st.idle = 0; return;
      }
      const l = loc(e), h = pick(l[0], l[1]);
      if (h) { tip.textContent = ""; const b = document.createElement("b"); b.textContent = h.pt.label || ""; tip.append(b); if (h.pt.sub) { const s = document.createElement("div"); s.textContent = h.pt.sub; tip.append(s); }
        tip.style.display = "block"; tip.style.left = canvas.offsetLeft + l[0] + 14 + "px"; tip.style.top = canvas.offsetTop + l[1] - 10 + "px"; canvas.style.cursor = "pointer"; }
      else { tip.style.display = "none"; canvas.style.cursor = "grab"; }
    });
    canvas.addEventListener("pointerup", (e) => {
      const moved = st.drag ? st.drag.moved : 99; st.drag = null; canvas.style.cursor = "grab";
      if (moved < 5 && opts.onPick) { const l = loc(e), h = pick(l[0], l[1]); if (h) opts.onPick(h.pt); }
    });
    canvas.addEventListener("pointerleave", () => { tip.style.display = "none"; });
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); st.zoom = Math.max(0.7, Math.min(3.2, st.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); st.tgt = null; }, { passive: false });
    canvas.style.cursor = "grab"; canvas.style.touchAction = "none";
    frame();
    return {
      set(pts) { st.pts = pts || []; },
      focus(lat, lng, zoom) { st.tgt = { l0: lng * D, p0: lat * D, zoom: zoom || Math.max(st.zoom, 1.6) }; st.idle = 0; },
      auto(on) { st.auto = !!on; },
      destroy() { cancelAnimationFrame(st.raf); tip.remove(); },
    };
  };
})();
