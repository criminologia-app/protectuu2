/* PROTECTTÚ — ligar com um toque: contactos de emergência e polícia (ecrã S.O.S) */
(function () {
  const host = document.querySelector(".container"); if (!host) return;
  const N = window.PTNative || {};
  const aviso = PT.el("div", { class: "notice", id: "smsMode" }, N.android
    ? "✅ SMS automático: ao premir o S.O.S a app Android envia logo os SMS aos seus contactos, sem tocar em mais nada (precisa da permissão de SMS e de saldo no cartão)."
    : "⚠️ SMS: nesta versão (navegador) a app de mensagens abre já preenchida, mas é preciso carregar em «Enviar». O envio 100% automático só existe na app Android do PROTECTTÚ (no iPhone o sistema não permite).");
  host.insertBefore(aviso, host.querySelector("section, .glass-card") || null);
  const list = PT.getContacts().map((c) => ({ nome: c.nome || "Contacto", tel: c.telefone, tag: "Contacto" }));
  const pol = PT.get("protecttu_policia", null); if (pol && pol.numero) list.push({ nome: pol.nome || "Polícia", tel: pol.numero, tag: "Polícia" });
  const card = PT.el("section", { class: "glass-card", id: "callCard" }, PT.el("h3", { text: "📞 Ligar" }));
  if (!list.length) card.append(PT.el("p", { class: "muted", text: "Guarde os contactos (e a polícia) no Cadastro para ligar daqui com um toque." }), PT.el("a", { class: "btn-secondary btn-block", href: "cadastro.html", text: "Ir ao Cadastro" }));
  list.forEach((x) => card.append(PT.el("div", { class: "item" }, PT.el("div", { class: "grow" }, PT.el("strong", { text: x.nome }), PT.el("div", { class: "meta", text: x.tag + " · " + x.tel })),
    PT.el("a", { class: "btn-primary btn-sm", style: "width:auto", href: "tel:" + String(x.tel).replace(/[^\d+]/g, ""), "data-call": x.tel, "aria-label": "Ligar a " + x.nome, text: "Ligar" }))));
  const nav = document.getElementById("nav");
  if (nav && nav.parentNode === host) host.insertBefore(card, nav); else host.append(card);
})();
