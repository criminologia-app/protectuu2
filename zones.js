/* PROTECTTÚ — zonas de risco a partir das ocorrências reportadas (células de ≈550 m, últimos 60 dias, peso decrescente) */
(function () {
  const CELL = 0.005;
  const TYPES = {
    assalto: { l: "Assalto / agressão", w: 3, neg: true }, roubo_telemovel: { l: "Roubo de telemóvel", w: 3, neg: true }, roubo_veiculo: { l: "Roubo / furto de veículo", w: 3, neg: true },
    suspeito: { l: "Atividade suspeita", w: 1.5, neg: true }, acidente: { l: "Acidente de viação", w: 1, neg: true }, escuro: { l: "Zona mal iluminada", w: 1, neg: true },
    tranquila: { l: "Zona tranquila", w: -2, neg: false }, iluminada: { l: "Bem iluminada / policiamento visível", w: -2, neg: false },
  };
  const LEVEL = { alto: ["Risco alto", "#ff4d4f"], atencao: ["Atenção", "#fbbf24"], boa: ["Zona tranquila", "#22d36b"], neutra: ["Poucos dados", "#8c98ad"], sem: ["Sem dados", "#5d687c"] };
  const key = (lat, lng) => Math.floor(lat / CELL) + "," + Math.floor(lng / CELL);
  const decay = (ts, now) => Math.exp(-Math.max(0, now - ts) / 864e5 / 20);
  const level = (score, n) => (score >= 4 ? "alto" : score >= 2 ? "atencao" : score <= -1.5 ? "boa" : n ? "neutra" : "sem");
  function compute(list, now) {
    const cells = {};
    (list || []).forEach((r) => {
      const T = TYPES[r.t]; if (!T || typeof r.lat !== "number" || typeof r.ts !== "number" || now - r.ts > 60 * 864e5) return;
      const k = key(r.lat, r.lng);
      const c = cells[k] || (cells[k] = { k, lat0: Math.floor(r.lat / CELL) * CELL, lng0: Math.floor(r.lng / CELL) * CELL, score: 0, n: 0, neg: 0, night: 0, by: {} });
      c.score += T.w * decay(r.ts, now); c.n++; c.by[r.t] = (c.by[r.t] || 0) + 1;
      if (T.neg) { c.neg++; const h = new Date(r.ts).getHours(); if (h >= 19 || h < 5) c.night++; }
    });
    Object.values(cells).forEach((c) => { c.score = Math.round(c.score * 10) / 10; c.level = level(c.score, c.n); });
    return cells;
  }
  function around(cells, lat, lng) {                                           // 3×3 células (≈1,6 km) à volta de um ponto
    const i = Math.floor(lat / CELL), j = Math.floor(lng / CELL), s = { score: 0, n: 0, neg: 0, night: 0, by: {} };
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = cells[(i + a) + "," + (j + b)]; if (!c) continue;
      s.score += c.score; s.n += c.n; s.neg += c.neg; s.night += c.night; Object.entries(c.by).forEach(([t, v]) => (s.by[t] = (s.by[t] || 0) + v));
    }
    s.score = Math.round(s.score * 10) / 10; s.level = level(s.score, s.n); return s;
  }
  window.PTZones = { CELL, TYPES, LEVEL, compute, around, key };
})();
