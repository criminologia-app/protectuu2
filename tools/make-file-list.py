#!/usr/bin/env python3
"""Gera diagnostico-lista.js: ficheiros que o SITE precisa + impressão digital (SHA-256) de cada um, para detetar versões antigas. Correr antes de publicar."""
import hashlib, json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
EXC_DIRS = {"mobile", "tests", "tools", "node_modules"}; EXC_FILES = {"database.rules.json", "diagnostico-lista.js"}; EXC_EXT = {".md", ".zip", ".py"}
out = []
for p in sorted(root.rglob("*")):
    rel = p.relative_to(root)
    if not p.is_file() or rel.parts[0] in EXC_DIRS or any(x.startswith(".") for x in rel.parts) or p.suffix in EXC_EXT or rel.name in EXC_FILES or rel.name.startswith("database.rules"): continue
    out.append({"f": rel.as_posix(), "h": hashlib.sha256(p.read_bytes()).hexdigest()[:16]})
(root / "diagnostico-lista.js").write_text("window.PT_FILES=" + json.dumps(out, ensure_ascii=False) + ";\n", encoding="utf-8")
print(len(out), "ficheiros na lista")
