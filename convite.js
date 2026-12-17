const $ = (id) => document.getElementById(id), show = (id, on = true) => $(id).classList.toggle("hidden", !on);
const c = (new URLSearchParams(location.search).get("c") || "").trim().slice(0, 40);
const dest = "comunidade.html" + (c ? "?entrar=" + encodeURIComponent(c) : "");
if (c) { PT.set("protecttu_invite", { c, ts: Date.now() }); $("invName").textContent = c; show("invBox"); }   // guardado: sobrevive à instalação (Android)
if (PTInstall.standalone()) location.replace(dest);          // já dentro da app instalada → vai direto
$("go").href = dest;
function paint() {
  const can = PTInstall.can();
  show("btnInstall", can); show("iosBox", PTInstall.ios); show("andBox", !PTInstall.ios && !can);
}
$("btnInstall").onclick = async () => { const r = await PTInstall.prompt(); if (r === "accepted") { show("done"); show("btnInstall", false); } paint(); };
addEventListener("pt-install-ready", paint); addEventListener("appinstalled", () => { show("done"); paint(); });
paint();
