// Copia o site (pasta acima) para mobile/www — é isto que vai dentro da app nativa.
const fs = require("fs"), path = require("path");
const src = path.resolve(__dirname, "../.."), dst = path.resolve(__dirname, "../www");
const skip = new Set(["mobile", "tools", "node_modules", ".git", "README.md", "database.rules.json"]);   // só ao nível de topo
fs.rmSync(dst, { recursive: true, force: true });
(function walk(from, to) {                       // cópia manual (o Node não deixa copiar uma pasta para dentro de si própria)
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (from === src && skip.has(e.name)) continue;
    if (e.name.endsWith(".zip")) continue;
    const a = path.join(from, e.name), b = path.join(to, e.name);
    e.isDirectory() ? walk(a, b) : fs.copyFileSync(a, b);
  }
})(src, dst);
console.log("Site copiado para", dst);
