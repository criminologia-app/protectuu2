const $ = (id) => document.getElementById(id), sess = PT.get("protecttu_session", null);
const sel = $("kind");
if (sess) sel.append(PT.el("option", { value: "c", text: "A minha comunidade: " + sess.communityName }));
sel.append(PT.el("option", { value: "app", text: "Só instalar a app" }));
$("site").value = PT.get("protecttu_site_url", "") || PT.siteBase();
let url = "";
function paint() {
  const name = sel.value === "c" && sess ? sess.communityName : "";
  url = PT.inviteUrl(name);
  try { $("qr").src = PT.qrUrl(url); } catch { PT.toast("Não foi possível gerar o QR", "err"); }
  $("link").textContent = url;
  $("warn").classList.toggle("hidden", !PT.isLocalUrl(url));
  $("warn").textContent = "⚠ Este endereço é local (" + new URL(url).host + "): só funciona na sua rede. Escreva abaixo o endereço público e guarde.";
  const text = (name ? `Foste convidado(a) para a comunidade "${name}" no PROTECTTÚ. ` : "Instala o PROTECTTÚ: ") + "Abre e instala aqui: " + url;
  $("wa").href = "https://wa.me/?text=" + encodeURIComponent(text); $("sms").href = PT.smsLink([], text);
  $("share").onclick = () => navigator.share ? navigator.share({ title: "PROTECTTÚ", text, url }).catch(() => {}) : navigator.clipboard?.writeText(text).then(() => PT.toast("Convite copiado"));
}
sel.onchange = paint;
$("copy").onclick = () => navigator.clipboard?.writeText(url).then(() => PT.toast("Link copiado"), () => PT.toast("Copie manualmente", "err"));
$("siteSave").onclick = () => {
  const v = $("site").value.trim(); $("siteErr").textContent = "";
  if (!/^https:\/\/[^\s]+$/.test(v) && !/^http:\/\/(localhost|127\.)/.test(v)) { $("siteErr").textContent = "Use um endereço https:// completo."; return; }
  PT.set("protecttu_site_url", v); paint(); PT.toast("Endereço guardado");
};
$("png").onclick = () => {
  const img = new Image(); img.onload = () => { const cv = document.createElement("canvas"); cv.width = cv.height = 800; const x = cv.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, 800, 800); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 800, 800);
    cv.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "protecttu-convite.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }); };
  img.src = $("qr").src;
};
paint();
