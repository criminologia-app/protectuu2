/* PROTECTTÚ — ponte com a app nativa Android: Guardião em segundo plano (serviço em primeiro plano) */
(function () {
  const cap = window.Capacitor;
  const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const android = native && cap.getPlatform && cap.getPlatform() === "android";
  const G = android ? cap.registerPlugin("Guardian") : null;
  window.PTNative = { native, android, G };
  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());

  /* Se o serviço disparou um S.O.S com a app fechada, a app avisa agora a comunidade e regista o histórico */
  async function pending() {
    if (!G) return;
    try {
      const r = await G.consumePending({ peek: !window.PTSOS });
      if (!r.pending) return;
      if (window.PTSOS) window.PTSOS.fire({ sms: false, alarm: false });   // o SMS e a sirene já foram feitos pelo serviço
      else if (!/sos\.html$/.test(location.pathname)) location.replace("sos.html");
    } catch (e) { console.warn("[nativo]", e); }
  }

  const ask = (title, text, okLabel) => new Promise((res) => {
    const o = PT.el("div", { class: "gd-overlay", role: "dialog" }, PT.el("h2", { text: title }), PT.el("p", { class: "muted", text }),
      PT.el("button", { class: "btn-primary", text: okLabel, onclick: () => { o.remove(); res(true); } }),
      PT.el("button", { class: "btn-secondary", text: "Cancelar", onclick: () => { o.remove(); res(false); } }));
    document.body.append(o);
  });
  const cfg = () => {
    const p = PT.get("protecttu_perfil", {}) || {}, g = PT.get("protecttu_guardian", {}) || {}, pr = PT.get("protecttu_prefs", {}) || {};
    return { name: p.nome || "", treatment: p.tratamento || "senhor", timeout: g.timeout || 30, threshold: 30, siren: pr.sirenSelf !== false, contacts: PT.getContacts().map((c) => c.telefone) };
  };

  function card() {
    const host = document.querySelector(".container"); if (!host || !document.getElementById("gdToggle")) return;
    const box = PT.el("section", { class: "glass-card", id: "nativeCard" }, PT.el("h3", { text: "🛡️ Guardião em segundo plano" }));
    const body = PT.el("div"); box.append(body); host.insertBefore(box, document.getElementById("nav") || null);
    if (!native) { body.append(PT.el("p", { class: "muted", text: "No navegador, o Guardião só funciona com a app aberta. Para vigiar com o ecrã desligado e a app fechada, use a app Android do PROTECTTÚ (instalável, com ícone)." })); return; }
    if (!android) { body.append(PT.el("p", { class: "muted", text: "No iPhone a Apple não permite vigiar movimentos em segundo plano. Mantenha a app aberta com o «Modo discreto» (ecrã preto)." })); return; }

    const lines = PT.el("div", { class: "lines", style: "font-size:.85rem;line-height:1.8;margin-bottom:10px" });
    const on = PT.el("button", { class: "btn-primary", type: "button" }), perm = PT.el("button", { class: "btn-secondary btn-block", type: "button", text: "Conceder permissões" });
    const bat = PT.el("button", { class: "btn-secondary btn-block", type: "button", text: "Desativar otimização de bateria" });
    const tst = PT.el("button", { class: "btn-secondary btn-block", type: "button", text: "Enviar SMS de teste aos contactos" });
    body.append(PT.el("p", { class: "muted", style: "margin-bottom:10px", text: "Fica ativo mesmo com o ecrã apagado ou a app fechada (aparece a notificação «Guardião ativo»). Movimento brusco → pergunta «está bem?» → sem resposta: sirene, SMS aos seus contactos e localização." }),
      lines, PT.el("div", { class: "stack" }, on, perm, bat, tst),
      PT.el("p", { class: "muted", style: "margin-top:10px", text: "Em Tecno, Infinix, Xiaomi, Itel e Huawei, permita também o «arranque automático» e bloqueie a app nos recentes, ou o sistema pode desligá-la." }));
    let st = {};
    const mark = (ok) => (ok ? "✅" : "❌");
    async function refresh() {
      try { st = await G.status(); } catch { return; }
      lines.replaceChildren(...[["Guardião", st.running ? "ATIVO" : "desativado", st.running], ["Notificações", "", st.notifications], ["Enviar SMS", "", st.sms], ["Localização", "", st.location], ["Fazer chamadas", "", st.call], ["Bateria sem restrições", "", st.battery]]
        .map(([k, v, ok]) => PT.el("div", {}, mark(ok) + " " + k + (v ? ": " + v : ""))));
      on.textContent = st.running ? "Desativar Guardião" : "Ativar em segundo plano";
    }
    on.onclick = async () => {
      if (st.running) { await G.stop(); PT.toast("Guardião desativado"); return refresh(); }
      if (!PT.getContacts().length) { PT.toast("Guarde primeiro os contactos no Cadastro", "err"); return; }
      const ok = await ask("Autorização", "Autoriza o PROTECTTÚ a funcionar em segundo plano, usar o sensor de movimento, a sua localização e enviar SMS de socorro aos seus contactos sem lhe pedir confirmação? Gasta mais bateria. Pode desativar quando quiser.", "Autorizo");
      if (!ok) return;
      await G.requestPermissions(); await new Promise((r) => setTimeout(r, 1500));
      const g = PT.get("protecttu_guardian", {}) || {}; g.on = false; PT.set("protecttu_guardian", g);   // evita avisos duplicados com o Guardião do navegador
      await G.start(cfg()); PT.toast("Guardião ativo em segundo plano"); refresh();
    };
    perm.onclick = async () => { await G.requestPermissions(); setTimeout(refresh, 2000); };
    bat.onclick = () => G.openBatterySettings();
    tst.onclick = async () => {
      const cs = PT.getContacts(); if (!cs.length) { PT.toast("Guarde primeiro os contactos no Cadastro", "err"); return; }
      if (!(await ask("SMS de teste", "Vai enviar uma SMS de teste a " + cs.length + " contacto(s). Pode gastar saldo. Continuar?", "Enviar"))) return;
      try { await G.sendSms({ numbers: cs.map((c) => c.telefone), text: "[PROTECTTÚ] Teste: se recebeu esta SMS, o envio automático de socorro está a funcionar." }); PT.toast("SMS de teste enviado"); }
      catch (e) { PT.toast("Falhou: " + (e && e.message ? e.message : "verifique a permissão de SMS e o saldo"), "err"); }
    };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    refresh(); setInterval(refresh, 4000);
  }
  // Chamadas diretas (com permissão) em vez de abrir o marcador
  if (G) document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[data-call]"); if (!a) return;
    e.preventDefault(); G.call({ number: a.getAttribute("data-call") }).catch(() => { location.href = a.href; });
  }, true);
  ready(() => { card(); pending(); });
})();
