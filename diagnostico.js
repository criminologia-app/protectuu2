/* PROTECTTÚ — verifica se cada ficheiro do site está servido e se é a versão certa */
(function () {
  const $ = (id) => document.getElementById(id), el = PT.el, files = window.PT_FILES || [];
  $("base").textContent = location.href.replace(/diagnostico\.html.*$/, "");
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  async function check(item) {
    const f = item.f;
    try {
      const r = await fetch(f + "?d=" + Date.now(), { cache: "no-store" }), ct = r.headers.get("content-type") || "";
      const html = /text\/html/.test(ct), wantHtml = /\.html$/.test(f);
      if (!r.ok) return { f, kind: "falta", why: "erro " + r.status };
      if (!wantHtml && html) return { f, kind: "falta", why: "o servidor devolveu uma página em vez do ficheiro" };
      if (item.h && window.crypto && crypto.subtle) {
        const h = hex(await crypto.subtle.digest("SHA-256", await r.arrayBuffer())).slice(0, 16);
        if (h !== item.h) return { f, kind: "velho", why: "versão diferente da do pacote (ficheiro antigo ou alterado)" };
      }
      return { f, kind: "ok" };
    } catch (e) { return { f, kind: "falta", why: "sem ligação" }; }
  }
  const fill = (id, box, list) => { $(id).replaceChildren(...list.map((b) => el("li", {}, el("code", { text: b.f }), " — " + b.why))); $(box).classList.toggle("hidden", !list.length); };
  async function run() {
    ["missBox", "oldBox", "helpBox"].forEach((i) => $(i).classList.add("hidden"));
    if (!files.length) { $("sum").textContent = "A lista de ficheiros (diagnostico-lista.js) não chegou ao site: envie também esse ficheiro."; return; }
    $("sum").textContent = "A verificar " + files.length + " ficheiros…";
    const res = await Promise.all(files.map(check)), miss = res.filter((r) => r.kind === "falta"), old = res.filter((r) => r.kind === "velho"), bad = miss.length + old.length;
    $("sum").replaceChildren(el("span", { class: "zbadge", style: "background:" + (bad ? "#ff4d4f" : "#22d36b"), text: bad ? (miss.length ? "Faltam " + miss.length + " ficheiro(s)" : "") + (miss.length && old.length ? " · " : "") + (old.length ? old.length + " desatualizado(s)" : "") : "Tudo certo" }),
      el("p", { style: "margin-top:8px", text: (files.length - bad) + " de " + files.length + " ficheiros estão corretos e atualizados." }));
    if (!bad) return;
    fill("miss", "missBox", miss); fill("old", "oldBox", old);
    const tips = [], dirs = {};
    files.forEach((i) => { const d = i.f.includes("/") ? i.f.split("/")[0] : ""; if (d) (dirs[d] = dirs[d] || []).push(i.f); });
    Object.entries(dirs).forEach(([d, l]) => { if (l.every((f) => miss.some((b) => b.f === f))) tips.push("A pasta «" + d + "» não chegou ao site. Envie a pasta «" + d + "» inteira, com esse nome."); });
    if (miss.length) { tips.push("O GitHub aceita no máximo 100 ficheiros por envio e deixa de fora os últimos da lista: envie em duas partes (primeiro a pasta images, depois os ficheiros soltos)."); tips.push("Se os ficheiros aparecem no GitHub mas continuam em falta aqui, crie na raiz do repositório um ficheiro vazio chamado .nojekyll e espere 1–2 minutos."); }
    if (old.length) tips.push("Os ficheiros «desatualizados» são de uma versão antiga: carregue por cima, com o mesmo nome, os do pacote mais recente. Misturar versões é a causa mais comum de botões que deixam de funcionar (por exemplo, não criar comunidades).");
    tips.push("Depois de corrigir, carregue em «Limpar a cache da app e recarregar» e volte a verificar.");
    $("help").replaceChildren(...tips.map((t) => el("li", { text: t }))); $("helpBox").classList.remove("hidden");
  }
  $("again").onclick = run;
  $("clean").onclick = async () => {
    try { (await navigator.serviceWorker.getRegistrations()).forEach((r) => r.unregister()); } catch (e) { /* sem SW */ }
    try { (await caches.keys()).forEach((k) => caches.delete(k)); } catch (e) { /* sem cache */ }
    location.reload();
  };
  run();
})();
