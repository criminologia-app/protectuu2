/* PROTECTTÚ — teste do Firebase passo a passo */
import * as api from "./community-api.js";
const $ = (id) => document.getElementById(id), el = PT.el;
async function run() {
  const out = $("fbOut"), ver = $("fbVer"); out.replaceChildren(); ver.replaceChildren(); $("fbRun").disabled = true;
  let falhou = null;
  const ok = await api.selfTest((nome, estado, detalhe, dica) => {
    out.append(el("li", {}, (estado === "ok" ? "✅ " : "❌ ") + nome + (detalhe ? " — " + detalhe : ""), dica ? el("div", { class: "muted", style: "margin-top:4px", text: "👉 " + dica }) : null));
    if (estado !== "ok" && !falhou) falhou = nome;
  }).catch((e) => { out.append(el("li", { text: "❌ Erro inesperado — " + (e && e.message ? e.message : e) })); return false; });
  ver.append(el("span", { class: "zbadge", style: "background:" + (ok && !falhou ? "#22d36b" : "#ff4d4f"), text: ok && !falhou ? "Tudo certo: criar comunidades deve funcionar" : "Falhou em: " + (falhou || "teste") }));
  $("fbRun").disabled = false;
}
$("fbRun").onclick = run;
if (location.hash === "#firebase") run();
