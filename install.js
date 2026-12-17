/* PROTECTTÚ — instalação como app (Android/Chrome: botão nativo · iPhone/Safari: instruções) */
(function () {
  let dp = null;
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); dp = e; dispatchEvent(new Event("pt-install-ready")); });
  addEventListener("appinstalled", () => { dp = null; dispatchEvent(new Event("pt-install-ready")); if (window.PT) PT.toast("App instalada ✓"); });
  window.PTInstall = { standalone, ios, can: () => !!dp,
    async prompt() { if (!dp) return "indisponivel"; dp.prompt(); const r = await dp.userChoice; dp = null; return r.outcome; } };
})();
