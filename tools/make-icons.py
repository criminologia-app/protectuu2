#!/usr/bin/env python3
"""Gera TODOS os ícones da app a partir de UMA imagem: images/logo-source.png (quadrada, ideal 1024x1024).
Uso:  python3 tools/make-icons.py [caminho-da-imagem]"""
import sys, os
from PIL import Image
BG = (5, 7, 10)                                    # fundo escuro da app (#05070a)
src = sys.argv[1] if len(sys.argv) > 1 else "images/logo-source.png"
im = Image.open(src).convert("RGBA")
side = max(im.size); sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2)); im = sq   # centra se não for quadrada
def flat(img, size, scale=1.0):                    # logo sobre fundo sólido (sem transparência), com margem
    c = Image.new("RGB", (size, size), BG); k = int(size * scale)
    l = img.resize((k, k), Image.LANCZOS); c.paste(l, ((size - k) // 2, (size - k) // 2), l); return c
os.makedirs("images", exist_ok=True)
im.resize((192, 192), Image.LANCZOS).save("images/icon-192.png")                 # any (mantém transparência)
im.resize((512, 512), Image.LANCZOS).save("images/icon-512.png")
flat(im, 512, 0.72).save("images/icon-maskable-512.png")                         # maskable: zona segura de 80%
flat(im, 180, 0.9).save("images/apple-touch-icon.png")                           # iOS não aceita transparência
im.resize((32, 32), Image.LANCZOS).save("images/favicon-32.png")
print("Ícones gerados a partir de", src)

# ---- recursos para a app nativa (Capacitor) ----
os.makedirs("mobile/assets", exist_ok=True)
big = im.resize((1024, 1024), Image.LANCZOS)
flat(im, 1024, 0.9).save("mobile/assets/icon-only.png")                                  # ícone completo
fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0)); k = int(1024 * 0.62); l = im.resize((k, k), Image.LANCZOS)
fg.paste(l, ((1024 - k) // 2, (1024 - k) // 2), l); fg.save("mobile/assets/icon-foreground.png")   # Android adaptativo (primeiro plano)
Image.new("RGB", (1024, 1024), BG).save("mobile/assets/icon-background.png")                       # Android adaptativo (fundo)
for n in ("splash", "splash-dark"):
    sp = Image.new("RGB", (2732, 2732), BG); k = 900; l = im.resize((k, k), Image.LANCZOS); sp.paste(l, ((2732 - k) // 2, (2732 - k) // 2), l); sp.save(f"mobile/assets/{n}.png")
print("Recursos nativos gerados em mobile/assets")
