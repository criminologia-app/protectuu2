#!/usr/bin/env python3
"""Define o e-mail do administrador nas regras do Firebase.
Uso:  python3 tools/set-admin-email.py o-seu@email.com
Depois publique database.rules.json em Firebase → Realtime Database → Regras."""
import re, sys, pathlib
if len(sys.argv) != 2 or not re.fullmatch(r"[^@\s'\"]+@[^@\s'\"]+\.[^@\s'\"]+", sys.argv[1]):
    sys.exit("Indique um e-mail válido:  python3 tools/set-admin-email.py o-seu@email.com")
p = pathlib.Path(__file__).resolve().parent.parent / "database.rules.json"
t = p.read_text(encoding="utf-8")
t2 = re.sub(r"auth\.token\.email === '[^']*'", "auth.token.email === '" + sys.argv[1].lower() + "'", t)
if t2 == t and sys.argv[1].lower() not in t: sys.exit("Não encontrei o campo do e-mail em database.rules.json.")
p.write_text(t2, encoding="utf-8")
print("Pronto: administrador =", sys.argv[1].lower(), "\nAgora publique o ficheiro database.rules.json no Firebase (Realtime Database → Regras).")
