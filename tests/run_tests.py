#!/usr/bin/env python3
"""Testes ponta a ponta do PROTECTTÚ com uma base de dados simulada e PARTILHADA (vários utilizadores, um navegador cada).
Não testa o Firebase real nem as regras de segurança (precisam do emulador). Uso:  pip install playwright && python3 tests/run_tests.py"""
import asyncio, http.server, socketserver, threading, functools, json, os, re, sys, time, urllib.parse, urllib.request
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8830; B = f"http://127.0.0.1:{PORT}/"; SHOT = os.environ.get("PT_SHOTS", "/tmp")
# ───────────── servidor + base de dados simulada ─────────────
LOCK = threading.Lock(); DB = {}; CNT = [0]; now_ms = lambda: int(time.time() * 1000)
def resolve(v):
    if isinstance(v, dict): return now_ms() if v.get(".sv") == "timestamp" else {k: resolve(x) for k, x in v.items()}
    if isinstance(v, list): return {str(i): resolve(x) for i, x in enumerate(v)}
    return v
keys = lambda p: [x for x in p.split("/") if x]
def getp(p):
    cur = DB
    for k in keys(p):
        if not isinstance(cur, dict) or k not in cur: return None
        cur = cur[k]
    return cur
def setp(p, val):
    ks = keys(p); cur = DB
    for k in ks[:-1]:
        if not isinstance(cur.get(k), dict): cur[k] = {}
        cur = cur[k]
    if val is None: cur.pop(ks[-1], None)
    else: cur[ks[-1]] = resolve(val)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def _j(self, o):
        b = json.dumps(o).encode(); self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("cache-control", "no-store"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/__db/get":
            with LOCK: return self._j(getp(urllib.parse.parse_qs(u.query).get("path", [""])[0]))
        return super().do_GET()
    def do_POST(self):
        o = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
        with LOCK:
            if self.path == "/__db/seed": DB.clear(); DB.update(o["value"]); return self._j({"ok": 1})
            op, p, v = o["op"], o.get("path", ""), o.get("value")
            if op == "set": setp(p, v)
            elif op == "update":
                for k, x in (v or {}).items(): setp(p + "/" + k if p else k, x)
            elif op == "push":
                CNT[0] += 1; key = "%013d%04d" % (now_ms(), CNT[0]); setp(p + "/" + key, v); return self._j({"key": key})
            return self._j({"ok": 1})
socketserver.ThreadingTCPServer.allow_reuse_address = True; socketserver.ThreadingTCPServer.request_queue_size = 256
threading.Thread(target=socketserver.ThreadingTCPServer(("127.0.0.1", PORT), functools.partial(H, directory=ROOT)).serve_forever, daemon=True).start()
def seed(v): urllib.request.urlopen(urllib.request.Request(B + "__db/seed", data=json.dumps({"value": v}).encode(), headers={"content-type": "application/json"}))
def dbget(p): return json.load(urllib.request.urlopen(B + "__db/get?path=" + p))
# ───────────── Firebase simulado no navegador ─────────────
STUB = {
"firebase-app.js": "export const initializeApp=(c)=>({c});",
"firebase-auth.js": """let cur=null;const U={'admin@x.com':{uid:'ADM1',email:'admin@x.com',emailVerified:true},'novo@x.com':{uid:'UID_NOVO',email:'novo@x.com',emailVerified:false}};
const mk=(o)=>Object.assign({},o,{reload:async()=>{},getIdToken:async()=>'t'});const anon=()=>({uid:localStorage.getItem('__uid')||'A',isAnonymous:true});
export const getAuth=()=>({authStateReady:async()=>{},get currentUser(){return cur||(localStorage.getItem('__uid')?anon():null)}});export const signInAnonymously=async()=>({user:anon()});
export const signInWithEmailAndPassword=async(a,e,p)=>{if(!U[e]||p!=='ok')throw {code:'auth/invalid-credential'};cur=mk(U[e]);return {user:cur}};
export const signOut=async()=>{cur=null};export const sendEmailVerification=async(u)=>{localStorage.setItem('__verif',u.email)};""",
"firebase-database.js": r'''const API="/__db",J=(r)=>r.json();const get1=(p)=>fetch(API+"/get?path="+encodeURIComponent(p)).then(J);
const post=(o)=>fetch(API+"/op",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(o)}).then(J);
const snap=(v,key)=>({key,val:()=>v,exists:()=>v!=null,size:v&&typeof v==="object"?Object.keys(v).length:0,forEach:(fn)=>{if(v&&typeof v==="object")for(const k of Object.keys(v).sort()){if(fn(snap(v[k],k))===true)break}}});
export const getDatabase=()=>({});export const ref=(d,p)=>({p:p||""});export const query=(r,...m)=>Object.assign({},r,...m);export const limitToLast=(n)=>({lim:n});
export const serverTimestamp=()=>({".sv":"timestamp"});export const onDisconnect=()=>({remove:async()=>{}});
export const get=async(r)=>{if(r.p==="index"&&localStorage.getItem("__deny")==="1")throw {code:"PERMISSION_DENIED"};return snap(await get1(r.p),r.p.split("/").pop())};
export const set=async(r,v)=>{if(r.p.startsWith("communities/")&&v!==null&&localStorage.getItem("__fail_set")==="1")throw {code:"PERMISSION_DENIED",message:"PERMISSION_DENIED: Permission denied"};if(r.p.startsWith("communities/")&&v!==null&&localStorage.getItem("__hang_set")==="1")return new Promise(()=>{});await post({op:"set",path:r.p,value:v===undefined?null:v})};export const update=async(r,o)=>{await post({op:"update",path:r.p,value:o})};
export const remove=async(r)=>{await post({op:"set",path:r.p,value:null})};export const push=async(r,v)=>{const o=await post({op:"push",path:r.p,value:v===undefined?null:v});return {key:o.key}};
export const onValue=(r,cb)=>{if(r.p===".info/connected"){setTimeout(()=>cb(snap(true,"c")),20);return()=>{}}let last,stop=false;const tick=async()=>{if(stop)return;try{let v=await get1(r.p);if(r.lim&&v&&typeof v==="object"){const ks=Object.keys(v).sort().slice(-r.lim),o={};ks.forEach(k=>o[k]=v[k]);v=o}const s=JSON.stringify(v);if(s!==last){last=s;cb(snap(v,r.p.split("/").pop()))}}catch(e){}setTimeout(tick,150)};tick();return()=>{stop=true}};
export const onChildAdded=(r,cb)=>{let seen=null,stop=false;const tick=async()=>{if(stop)return;try{const v=(await get1(r.p))||{},ks=Object.keys(v).sort();if(seen===null){seen=new Set();(r.lim?ks.slice(-r.lim):ks).forEach(k=>cb(snap(v[k],k)));ks.forEach(k=>seen.add(k))}else ks.forEach(k=>{if(!seen.has(k)){seen.add(k);cb(snap(v[k],k))}})}catch(e){}setTimeout(tick,150)};tick();return()=>{stop=true}};'''}
# ───────────── utilitários de teste ─────────────
CTXS = []
RES = []; norm = lambda s: re.sub(r"[\s\u00a0\u202f]+", " ", s).strip()
def check(name, cond, detail=""):
    RES.append((bool(cond), name)); print(("  ✔ " if cond else "  ✘ ") + name + (("   → " + str(detail)[:150]) if (detail != "" and not cond) else ""))
async def ctx(b, uid=None, name=None, phone=None, contacts=None, w=430, h=900, cid="bairro-luz", geo=True):
    c = await b.new_context(viewport={"width": w, "height": h}, permissions=["geolocation"] if geo else [], geolocation={"latitude": -8.8385, "longitude": 13.288}); CTXS.append(c)
    async def gst(r): await r.fulfill(status=200, content_type="application/javascript", headers={"access-control-allow-origin": "*"}, body=STUB.get(r.request.url.split('/')[-1], ""))
    await c.route("https://www.gstatic.com/**", gst); await c.route("https://tile.openstreetmap.org/**", lambda r: r.abort())
    if uid:
        init = f"""if(!localStorage.getItem('__init')){{localStorage.setItem('__init','1');localStorage.setItem('__uid','{uid}');
        localStorage.setItem('protecttu_session',JSON.stringify({{cid:'{cid}',communityName:'Bairro Luz',userName:'{name}',uid:'{uid}'}}));
        localStorage.setItem('protecttu_perfil',JSON.stringify({{nome:'{name}',telefone:'{phone}',tratamento:'senhor',consentimento:true}}));
        {"localStorage.setItem('protecttu_contatos',JSON.stringify(" + json.dumps(contacts) + "));" if contacts else ""}}}"""
        await c.add_init_script(init)
    return c
async def page(c, errs, tag):
    p = await c.new_page(); p.on("pageerror", lambda e: errs.append(tag + ": " + str(e)[:140])); p.on("dialog", lambda d: asyncio.ensure_future(d.accept())); return p
flash = lambda p: p.evaluate("document.body.classList.contains('alarm-flash')")
# ═════════════ 1) COMUNIDADE: chat, S.O.S, SMS, alarme, chamadas, posição ═════════════
async def t_comunidade(b, errs):
    print("\n[1] Comunidade — chat, S.O.S, SMS, alarme para todos")
    n = now_ms(); mem = lambda x: {"name": x, "joined": n, "key": "k" * 64}; cid = "bairro-luz"
    seed({"index": {cid: {"name": "Bairro Luz", "adminUid": "U_A", "created": n}}, "communities": {cid: {"meta": {"name": "Bairro Luz", "adminUid": "U_A", "created": n}, "secret": {"joinKey": "x" * 64}, "members": {"U_A": {**mem("Ana"), "phone": "+244923111111"}, "U_B": {**mem("Rui"), "phone": "+244924000222"}, "U_C": mem("Eva")}}}})
    A = await ctx(b, "U_A", "Ana", "+244923111111", [{"nome": "Rui", "telefone": "+244924000222"}, {"nome": "Mãe", "telefone": "+244923000111"}]); Bc = await ctx(b, "U_B", "Rui", "+244924000222"); Cc = await ctx(b, "U_C", "Eva", "+244925000333")
    pa, pb, pc = await page(A, errs, "A"), await page(Bc, errs, "B"), await page(Cc, errs, "C")
    await pb.goto(B + "home.html"); await pc.goto(B + "home.html"); await pa.goto(B + "comunidade.html"); await pa.wait_for_timeout(1200)
    await pa.click('.tab[data-tab="tChat"]'); payload = 'Olá vizinhos! <img src=x onerror="window.__xss=1"> <b>negrito</b>'
    await pa.fill("#chatText", payload); await pa.click('#chatForm button[type=submit]'); await pa.wait_for_timeout(700)
    check("chat: A vê a sua mensagem", await pa.locator("#chatList .msg").count() == 1)
    check("chat: HTML é mostrado como texto (sem XSS)", await pa.locator("#chatList img").count() == 0 and not await pa.evaluate("window.__xss===1") and payload in await pa.locator("#chatList .msg").first.inner_text())
    await pb.goto(B + "comunidade.html"); await pb.wait_for_timeout(1000); await pb.click('.tab[data-tab="tChat"]'); await pb.wait_for_timeout(500)
    check("chat: B recebe o histórico", await pb.locator("#chatList .msg").count() == 1)
    await pa.click('.tab[data-tab="tAlerts"]'); await pb.fill("#chatText", "Recebido, Ana!"); await pb.click('#chatForm button[type=submit]'); await pa.wait_for_timeout(900)
    check("chat: A recebe aviso em tempo real (noutra aba)", "Rui" in await pa.locator("#toast").inner_text())
    await pa.click('.tab[data-tab="tChat"]'); check("chat: conversa com 2 mensagens", await pa.locator("#chatList .msg").count() == 2)
    await pa.fill("#chatText", "   "); await pa.click('#chatForm button[type=submit]'); await pa.wait_for_timeout(300); check("chat: mensagem vazia não é enviada", await pa.locator("#chatList .msg").count() == 2)
    await pa.fill("#chatText", "x" * 700); await pa.click('#chatForm button[type=submit]'); await pa.wait_for_timeout(500)
    check("chat: limite de 500 caracteres", max(len(v["text"]) for v in dbget(f"communities/{cid}/chat").values()) <= 500)
    # chamadas e posição
    await pa.click('.tab[data-tab="tMembers"]') if await pa.locator('.tab[data-tab="tMembers"]').count() else None; await pa.wait_for_timeout(300)
    check("chamadas: membros com telefone têm botão 📞 (tel:)", await pa.locator('a[data-call][href^="tel:"]').count() >= 1)
    # S.O.S da Ana
    await pa.goto(B + "sos.html"); await pa.wait_for_timeout(900)
    check("chamadas: cartão «Ligar» no ecrã S.O.S com os contactos", await pa.locator('#callCard a[href^="tel:"]').count() == 2)
    box = await pa.locator("#sos-magic-btn").bounding_box(); await pa.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); await pa.mouse.down(); await pa.wait_for_timeout(1900); await pa.mouse.up(); await pa.wait_for_timeout(2500)
    al = dbget(f"communities/{cid}/alerts") or {}; a = al[sorted(al)[-1]] if al else {}; k = sorted(al)[-1] if al else None
    check("S.O.S: gravado na nuvem com posição e 2 contactos", a.get("type") == "sos" and isinstance(a.get("lat"), (int, float)) and len(a.get("for", {})) == 2, a)
    href = await pa.locator("#resSms").get_attribute("href"); check("SMS: preparado para TODOS os contactos", href.startswith("sms:") and "+244924000222" in href and "+244923000111" in href, href)
    check("SMS: texto de emergência com ligação ao mapa", "EMERGÊNCIA" in await pa.locator("#resMsg").inner_text() and "maps" in await pa.locator("#resMsg").inner_text())
    check("S.O.S: sirene própria ligada", await flash(pa))
    await pb.goto(B + "home.html"); await pb.wait_for_timeout(1500); ov = await pb.locator(".gd-overlay").all_inner_texts()
    check("alarme: contacto (Rui) recebe overlay + sirene", len(ov) == 1 and "Ana" in ov[0] and await flash(pb), ov)
    check("alarme: membro sem ser contacto (Eva) também toca (alarme comum)", await pc.locator(".gd-overlay").count() == 1 and await flash(pc))
    await pb.click('.gd-overlay button:has-text("Já vi")'); await pb.wait_for_timeout(800)
    check("resposta «Já vi / vou ajudar» gravada na nuvem", "U_B" in (dbget(f"communities/{cid}/alerts/{k}/acks") or {}))
    await pa.goto(B + "comunidade.html"); await pa.wait_for_timeout(1200); check("A vê a resposta do Rui", "1" in await pa.locator("#aList .item").first.inner_text())
    await pb.reload(); await pb.wait_for_timeout(1200); check("alarme não repete depois de respondido", await pb.locator(".gd-overlay").count() == 0)
    await pc.click('.gd-overlay button:has-text("Silenciar")'); await pc.evaluate("localStorage.setItem('protecttu_prefs',JSON.stringify({rxAll:false}))")
    await pa.goto(B + "sos.html"); await pa.wait_for_timeout(700)
    if await pa.locator("#resStop").count() and await pa.locator("#resStop").is_visible(): await pa.click("#resStop")
    box = await pa.locator("#sos-magic-btn").bounding_box(); await pa.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); await pa.mouse.down(); await pa.wait_for_timeout(1900); await pa.mouse.up(); await pa.wait_for_timeout(2500)
    check("2.º S.O.S: contacto continua a ter sirene", await flash(pb))
    check("2.º S.O.S: membro com «alarme comum» desligado não tem sirene", not await flash(pc))
    Cn = await ctx(b, "U_C", "Eva", "+244925000333"); pn = await page(Cn, errs, "C2"); await pn.goto(B + "home.html"); await pn.wait_for_timeout(1500)
    check("membro que abre a app depois (≤3 min) também recebe", await pn.locator(".gd-overlay").count() == 1)
    X = await b.new_context(viewport={"width": 430, "height": 900}); await X.route("https://www.gstatic.com/**", lambda r: r.fulfill(status=200, content_type="application/javascript", headers={"access-control-allow-origin": "*"}, body=STUB.get(r.request.url.split('/')[-1], ""))); px = await X.new_page(); await px.goto(B + "home.html"); await px.wait_for_timeout(1500)
    check("sem sessão (fora da comunidade): não recebe alarme", await px.locator(".gd-overlay").count() == 0)
    # posição opcional
    await pa.goto(B + "comunidade.html"); await pa.wait_for_timeout(800); await pa.click('.tab[data-tab="tInfo"]') if await pa.locator('.tab[data-tab="tInfo"]').count() else None
    await pa.check("#sharePos"); await pa.wait_for_timeout(500); await pa.goto(B + "home.html"); await pa.wait_for_timeout(4800); pr = dbget("presence/U_A") or {}
    check("posição: só partilhada com consentimento (arredondada a ≈100 m)", isinstance(pr.get("lat"), (int, float)) and round(pr["lat"] * 1000) == pr["lat"] * 1000, pr)
    await pa.goto(B + "comunidade.html"); await pa.wait_for_timeout(800); await pa.click('.tab[data-tab="tInfo"]') if await pa.locator('.tab[data-tab="tInfo"]').count() else None; await pa.uncheck("#sharePos"); await pa.wait_for_timeout(700)
    check("posição: ao desligar, é apagada da nuvem", "lat" not in (dbget("presence/U_A") or {}))
# ═════════════ 2) CENTRAL ═════════════
async def t_central(b, errs):
    print("\n[2] Central — entrada por e-mail, globo, tabelas")
    n = now_ms(); mem = lambda x, ph="": {"name": x, "joined": n, "key": "k" * 64, **({"phone": ph} if ph else {})}
    seed({"index": {"bairro-luz": {"name": "Bairro Luz", "adminUid": "U_A", "created": n}, "cazenga-seguro": {"name": "Cazenga Seguro", "adminUid": "U_D", "created": n}},
      "presence": {"U_A": {"cid": "bairro-luz", "name": "Ana", "ts": n, "lat": -8.839, "lng": 13.289}, "U_B": {"cid": "bairro-luz", "name": "Rui", "ts": n, "lat": -8.90, "lng": 13.20}, "U_D": {"cid": "cazenga-seguro", "name": "Mário", "ts": n, "lat": -8.80, "lng": 13.25}},
      "config": {"police": {"p1": {"name": "Esquadra do Cazenga", "number": "923000111", "lat": -8.825, "lng": 13.29}}},
      "anti": {"AB12CD34EF": {"info": {"brand": "Samsung", "model": "A14", "imei": "490154203237518", "owner": "Ana"}, "pos": {"lat": -8.78, "lng": 13.1, "acc": 20, "bat": 23, "ts": n - 120000}}}, "antiPub": {"AB12CD34EF": {"stolen": n - 600000}},
      "communities": {"bairro-luz": {"members": {"U_A": mem("Ana", "+244923111111"), "U_B": mem("Rui", "+244924000222"), "U_C": mem("Eva")},
          "alerts": {"a1": {"uid": "U_A", "user": "Ana", "type": "sos", "text": "S.O.S", "ts": n - 300000, "lat": -8.838, "lng": 13.288}, "a2": {"uid": "U_C", "user": "Eva", "type": "sos", "text": "S.O.S", "ts": n - 3600000, "lat": -8.95, "lng": 13.4, "acks": {"U_B": n - 3500000}}}},
        "cazenga-seguro": {"members": {"U_D": mem("Mário", "+244925000333"), "U_E": mem("Joana")}, "alerts": {"c1": {"uid": "U_E", "user": "Joana", "type": "alerta", "text": "Carro suspeito", "ts": n - 7200000, "lat": -8.7, "lng": 13.5}}}}})
    c = await ctx(b, w=1500, h=950, geo=False); pg = await page(c, errs, "Central"); await pg.goto(B + "central.html"); await pg.wait_for_timeout(500)
    await pg.evaluate("localStorage.setItem('__deny','1')"); await pg.fill("#em", "novo@x.com"); await pg.fill("#pw", "ok"); await pg.click("#go"); await pg.wait_for_timeout(600)
    check("entrada: e-mail ainda não verificado → pede verificação (sem ecrã de UID)", await pg.locator("#verifyBtn").is_visible() and await pg.locator("#hud").is_hidden())
    await pg.click("#verifyBtn"); await pg.wait_for_timeout(300); check("entrada: e-mail de verificação enviado", await pg.evaluate("localStorage.getItem('__verif')") == "novo@x.com")
    await pg.evaluate("localStorage.setItem('__deny','0')"); await pg.click("#retryBtn"); await pg.wait_for_timeout(1500); check("entrada: depois de verificado abre a Central", await pg.locator("#hud").is_visible())
    await pg.screenshot(path=f"{SHOT}/pt_central_home.png")
    cm = [norm(x) for x in await pg.locator("#tCommsH tr:has(td)").all_inner_texts()]; us = [norm(x) for x in await pg.locator("#tUsersH tr:has(td)").all_inner_texts()]
    check("tabela: todas as comunidades criadas", len(cm) == 2 and any("Bairro Luz 3" in x for x in cm) and any("Cazenga Seguro 2" in x for x in cm), cm)
    check("tabela: todos os utilizadores identificados pela comunidade", len(us) == 5 and any(x.startswith("Mário Cazenga Seguro") for x in us) and any(x.startswith("Ana Bairro Luz") and "S.O.S" in x for x in us), us)
    px = await pg.evaluate("(()=>{const c=document.getElementById('globe');const g=c.getContext('2d');const d=g.getImageData(0,0,c.width,c.height).data;let r=0,o=0;for(let i=0;i<d.length;i+=4){if(d[i+3]>0)o++;if(d[i]>200&&d[i+1]<80&&d[i+2]<90&&d[i+3]>200)r++}return [o>0,r]})()")
    check("globo: desenhado, com ponto vermelho do S.O.S", px[0] and px[1] > 5, px)
    await pg.click('.side .tb[data-v="map"]'); await pg.wait_for_timeout(2600); await pg.screenshot(path=f"{SHOT}/pt_central_mapa.png")
    check("mapa: globo grande com tabelas ao lado", await pg.locator("#globe2").is_visible() and await pg.locator("#tCommsM").is_visible() and await pg.locator("#tUsersM").is_visible())
    await pg.click('#tCommsM tr:has-text("Cazenga")'); await pg.wait_for_timeout(400); f = [norm(x) for x in await pg.locator("#tUsersM tr:has(td)").all_inner_texts()]
    check("mapa: filtrar por comunidade", len(f) == 2 and all("Cazenga" in x for x in f), f)
    await pg.click('#tCommsM tr:has-text("Cazenga")'); await pg.click('.seg .tb[data-m="streets"]'); await pg.wait_for_timeout(600); check("mapa: alternar para ruas (Leaflet carrega só quando é pedido)", await pg.locator("#map2").is_visible() and await pg.locator("#map2.leaflet-container").count() == 1); await pg.click('.seg .tb[data-m="globe"]')
# ═════════════ 3) SEGURANÇA ═════════════
async def t_seguranca(b, errs):
    print("\n[3] Segurança — zonas, reportar, conselhos, perguntas, avisos, Central")
    n = now_ms(); D = 86400000; inc = lambda t, la, lo, d: {"t": t, "lat": la, "lng": lo, "ts": n - int(d * D), "u": "X"}
    seed({"incidents": {"i1": inc("assalto", -8.838, 13.288, 1), "i2": inc("assalto", -8.837, 13.287, 2), "i3": inc("roubo_telemovel", -8.839, 13.288, 3), "i4": inc("assalto", -8.836, 13.286, 5),
        "i5": inc("tranquila", -8.900, 13.200, 2), "i6": inc("iluminada", -8.901, 13.201, 4), "i7": inc("suspeito", -8.950, 13.400, 3), "i8": inc("assalto", -8.838, 13.288, 90)},
      "notices": {"n1": {"title": "Dicas de verão", "text": "Beba água.", "sev": "info", "ts": n - D}}})
    c = await ctx(b); pg = await page(c, errs, "U"); await pg.goto(B + "seguranca.html"); await pg.wait_for_timeout(1500)
    check("zonas: a minha zona = Risco alto (4 assaltos/roubos recentes; o de 90 dias é ignorado)", "Risco alto" in await pg.locator("#rLevel").inner_text() and "4 ocorrência" in await pg.locator("#rText").inner_text())
    await pg.screenshot(path=f"{SHOT}/pt_seg_resumo.png"); await pg.click('.tab[data-tab="pMapa"]'); await pg.wait_for_timeout(1300); await pg.screenshot(path=f"{SHOT}/pt_seg_mapa.png")
    check("zonas: mapa com células coloridas", await pg.locator("#zmap path.leaflet-interactive").count() >= 4)
    await pg.click('.tab[data-tab="pReportar"]'); await pg.select_option("#rTipo", "roubo_telemovel"); await pg.fill("#rDesc", "Dois homens de mota"); await pg.click("#rUse"); await pg.wait_for_timeout(900); await pg.click('#rForm button[type=submit]'); await pg.wait_for_timeout(1100)
    m = [v for v in dbget("incidents").values() if v.get("d")]; check("reportar: gravado com posição arredondada e autor anónimo", len(m) == 1 and m[0]["t"] == "roubo_telemovel" and abs(m[0]["lat"] * 1000 - round(m[0]["lat"] * 1000)) < 1e-6 and m[0]["u"] == "A", m)
    await pg.click('.tab[data-tab="pReportar"]'); await pg.click("#rUse"); await pg.wait_for_timeout(500); await pg.click('#rForm button[type=submit]'); await pg.wait_for_timeout(400); check("reportar: limite de 1 ocorrência / 2 min", "2 minutos" in await pg.locator("#rErr").inner_text())
    await pg.click('.tab[data-tab="pConselhos"]'); check("conselhos: 10 cartões", await pg.locator("details.adv").count() == 10)
    await pg.click('.tab[data-tab="pPerguntas"]'); await pg.fill("#qSearch", "roubaram o meu telemóvel, o que faço?"); await pg.wait_for_timeout(300); r = await pg.locator("#qRes strong").all_inner_texts(); check("perguntas: responde sobre roubo de telemóvel", any("roubarem" in x for x in r), r)
    await pg.fill("#qSearch", "localizar pelo imei"); await pg.wait_for_timeout(300); check("perguntas: explica que NÃO localiza pelo IMEI", "Não." in await pg.locator("#qRes .item").first.inner_text())
    await pg.fill("#qText", "Posso reportar uma ocorrência de forma anónima?"); await pg.click('#qForm button[type=submit]'); await pg.wait_for_timeout(900); check("perguntas: enviada à Central", len(dbget("questions/A") or {}) == 1)
    A = await ctx(b, w=1500, h=950, geo=False); ca = await page(A, errs, "Central"); await ca.goto(B + "central.html"); await ca.wait_for_timeout(500); await ca.fill("#em", "admin@x.com"); await ca.fill("#pw", "ok"); await ca.click("#go"); await ca.wait_for_timeout(1500)
    await ca.click('.side .tb[data-v="seg"]'); await ca.wait_for_timeout(700); check("Central: vê a pergunta e as ocorrências", await ca.locator("#tQ tr:has(td)").count() == 1 and await ca.locator("#tInc tr:has(td)").count() == 9)
    await ca.click('#tQ tr:has-text("anónima")'); await ca.fill("#qans textarea", "Sim. Não aparece o seu nome; só o tipo, a data e a zona (≈100 m)."); await ca.click('#qans button:has-text("Responder")'); await ca.wait_for_timeout(800)
    check("Central: resposta gravada", any(v.get("answer", "").startswith("Sim") and v.get("ats") for v in (dbget("questions/A") or {}).values()))
    await ca.fill("#nt", "Assaltos na zona da paragem"); await ca.fill("#nx", "Registámos vários assaltos ao fim da tarde."); await ca.select_option("#ns", "perigo"); await ca.fill("#nlat", "-8.838"); await ca.fill("#nlng", "13.288"); await ca.fill("#nrad", "3"); await ca.click('#nform button[type=submit]'); await ca.wait_for_timeout(900)
    check("Central: aviso publicado", any(v["sev"] == "perigo" for v in dbget("notices").values()))
    n0 = len(dbget("incidents")); await ca.click('#tInc tr:has(td) button >> nth=0'); await ca.wait_for_timeout(700); check("Central: apagar ocorrência (moderação)", len(dbget("incidents")) == n0 - 1)
    await ca.screenshot(path=f"{SHOT}/pt_seg_central.png"); await pg.wait_for_timeout(500)
    check("utilizador vê a resposta da Central em tempo real", "Central: Sim." in await pg.locator("#qMine").inner_text())
    await pg.click('.tab[data-tab="pAvisos"]'); await pg.wait_for_timeout(300); av = await pg.locator("#nList .glass-card").all_inner_texts()
    check("utilizador vê o aviso (e que é da sua zona)", any("Perigo" in x and "zona do aviso" in x for x in av) and any("Dicas de verão" in x for x in av), av)
# ═════════════ 4) SMS AUTOMÁTICO (app Android simulada) ═════════════
FAKE_NATIVE = """window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',registerPlugin:()=>new Proxy({},{get:(t,k)=>k==='then'?undefined:k==='status'?(async()=>({sms:true,call:true,location:true,notifications:true,battery:true,running:false})):k==='sendSms'?(async(o)=>{(window.__sms=window.__sms||[]).push({ms:Date.now(),numbers:o.numbers,text:o.text});return {sent:o.numbers.length}}):(async()=>({}))})};"""
SLOW_GPS = "navigator.geolocation.getCurrentPosition=(ok)=>setTimeout(()=>ok({coords:{latitude:-8.85,longitude:13.30,accuracy:12}}),4000);"
async def t_sms(b, errs):
    print("\n[4] SMS de socorro — imediato, sem carregar em nada (app Android simulada)")
    n = now_ms(); cid = "bairro-luz"
    seed({"index": {cid: {"name": "Bairro Luz", "adminUid": "U_A", "created": n}}, "communities": {cid: {"meta": {"name": "Bairro Luz", "adminUid": "U_A", "created": n}, "secret": {"joinKey": "x" * 64}, "members": {"U_A": {"name": "Ana", "joined": n, "key": "k" * 64}}}}})
    contacts = [{"nome": "Rui", "telefone": "+244924000222"}, {"nome": "Mãe", "telefone": "+244923000111"}]
    async def run(native, lastpos):
        c = await ctx(b, "U_A", "Ana", "+244923111111", contacts)
        if native: await c.add_init_script(FAKE_NATIVE)
        await c.add_init_script(SLOW_GPS)
        if lastpos: await c.add_init_script("localStorage.setItem('protecttu_lastpos',JSON.stringify({lat:-8.8385,lng:13.288,acc:20,ts:Date.now()-120000}))")
        p = await page(c, errs, "SMS"); await p.goto(B + "sos.html"); await p.wait_for_timeout(900)
        box = await p.locator("#sos-magic-btn").bounding_box(); await p.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); await p.mouse.down(); await p.wait_for_timeout(1900); await p.mouse.up(); return p, time.time()
    async def waitsms(p, k, t=9000):
        for _ in range(t // 100):
            if await p.evaluate("(window.__sms||[]).length") >= k: return True
            await p.wait_for_timeout(100)
        return False
    p, t0 = await run(True, True); ok1 = await waitsms(p, 1, 3000); dt1 = time.time() - t0
    m1 = (await p.evaluate("window.__sms||[]"))
    check("SMS imediato: sai em < 1,5 s, sem esperar pelo GPS (que demora 4 s)", ok1 and dt1 < 1.5 and len(m1) == 1, dt1)
    check("SMS imediato: vai para TODOS os contactos, com a última posição conhecida", m1 and m1[0]["numbers"] == ["+244924000222", "+244923000111"] and "última posição conhecida" in m1[0]["text"] and "maps.google.com" in m1[0]["text"], m1)
    check("SMS imediato: aviso «enviados automaticamente»", "automaticamente" in await p.locator("#resNote").inner_text() or await waitsms(p, 2) and "automaticamente" in await p.locator("#resNote").inner_text())
    ok2 = await waitsms(p, 2, 9000); m2 = await p.evaluate("window.__sms||[]")
    check("2.º SMS com a localização atualizada quando o GPS responde", ok2 and "Localização atualizada" in m2[1]["text"] and "-8.85,13.3" in m2[1]["text"], m2)
    p, t0 = await run(True, False); await waitsms(p, 1, 3000); m = await p.evaluate("window.__sms||[]")
    check("sem posição guardada: 1.º SMS diz «a enviar a seguir» e o 2.º traz a posição", len(m) == 1 and "a enviar a seguir" in m[0]["text"] and await waitsms(p, 2) and "maps.google.com" in (await p.evaluate("window.__sms"))[1]["text"])
    p, t0 = await run(False, True); await p.wait_for_timeout(1200)
    check("versão web: não envia sozinha — prepara o SMS e avisa que só a app Android envia", await p.evaluate("typeof window.__sms") == "undefined" and "app Android" in await p.locator("#resNote").inner_text() or await p.wait_for_timeout(5000) is None and "app Android" in await p.locator("#resNote").inner_text())
    check("ecrã S.O.S mostra o aviso web/Android", await p.locator("#smsMode").count() == 1)
# ═════════════ 5) SITE INCOMPLETO (falta vendor/leaflet) + DIAGNÓSTICO ═════════════
async def t_site(b, errs):
    print("\n[5] Site incompleto (falta leaflet.js, como no servidor do utilizador) e página de diagnóstico")
    n = now_ms()
    seed({"index": {"bairro-luz": {"name": "Bairro Luz", "adminUid": "U_A", "created": n}}, "presence": {}, "config": {}, "anti": {}, "antiPub": {},
          "communities": {"bairro-luz": {"members": {"U_A": {"name": "Ana", "joined": n, "key": "k" * 64}}, "alerts": {"a1": {"uid": "U_A", "user": "Ana", "type": "sos", "text": "S.O.S", "ts": n - 300000, "lat": -8.838, "lng": 13.288}}}}})
    c = await ctx(b, w=1500, h=950, geo=False); await c.route(re.compile(r".*/leaflet\.(js|css)(\?.*)?$"), lambda r: r.fulfill(status=404, body="não existe"))
    pg = await page(c, errs, "Site"); await pg.goto(B + "central.html"); await pg.wait_for_timeout(500); await pg.fill("#em", "admin@x.com"); await pg.fill("#pw", "ok"); await pg.click("#go"); await pg.wait_for_timeout(1800)
    check("Central abre normalmente e SEM aviso de erro, mesmo sem leaflet.js", await pg.locator("#hud").is_visible() and await pg.locator("#jsErr").count() == 0)
    px = await pg.evaluate("(()=>{const c=document.getElementById('globe');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let o=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)o++;return o})()"); check("globo continua a funcionar sem Leaflet", px > 1000, px)
    await pg.click('.side .tb[data-v="map"]'); await pg.wait_for_timeout(800); await pg.click('.seg .tb[data-m="streets"]'); await pg.wait_for_timeout(800)
    check("«Ruas»: mensagem clara em vez de erro, a apontar o diagnóstico", "diagnostico.html" in await pg.locator("#map2").inner_text())
    u = await ctx(b); await u.route(re.compile(r".*/leaflet\.(js|css)(\?.*)?$"), lambda r: r.fulfill(status=404, body="x")); pu = await page(u, errs, "Site2"); await pu.goto(B + "seguranca.html"); await pu.wait_for_timeout(800); await pu.click('.tab[data-tab="pMapa"]'); await pu.wait_for_timeout(900)
    check("Segurança: o resumo e o resto funcionam; o mapa avisa o que falta", "falta o ficheiro" in await pu.locator("#zmap").inner_text() and await pu.locator("#jsErr").count() == 0)
    pd = await c.new_page(); await pd.goto(B + "diagnostico.html"); await pd.wait_for_timeout(3500); miss = await pd.locator("#miss").inner_text()
    check("diagnóstico: aponta exatamente o ficheiro em falta (leaflet.js)", "leaflet.js" in miss and "Faltam" in await pd.locator("#sum").inner_text(), miss[:120])
    check("diagnóstico: explica o limite de 100 ficheiros do GitHub", "100 ficheiros" in await pd.locator("#help").inner_text())
    nb = await ctx(b); await nb.route("https://www.gstatic.com/**", lambda r: r.abort()); pn = await nb.new_page(); await pn.goto(B + "home.html"); await pn.wait_for_timeout(2500)
    msg = await pn.locator("#jsErr").inner_text() if await pn.locator("#jsErr").count() else ""
    check("rede a bloquear gstatic.com: o aviso culpa a ligação ao Firebase, não um ficheiro em falta", "gstatic" in msg and "não está no site" not in msg, msg)
    old = await ctx(b); await old.route(re.compile(r".*/community-api\.js(\?.*)?$"), lambda r: r.fulfill(status=200, content_type="application/javascript", body="// versão antiga")); pv = await old.new_page(); await pv.goto(B + "diagnostico.html"); await pv.wait_for_timeout(3500)
    check("diagnóstico: deteta ficheiro DESATUALIZADO (versão antiga misturada com a nova)", "community-api.js" in await pv.locator("#old").inner_text() and "desatualizado" in await pv.locator("#sum").inner_text(), await pv.locator("#sum").inner_text())
    ok = await ctx(b); po = await ok.new_page(); await po.goto(B + "diagnostico.html"); await po.wait_for_timeout(3500)
    check("diagnóstico: site completo → «Tudo certo»", "Tudo certo" in await po.locator("#sum").inner_text(), await po.locator("#sum").inner_text())
# ═════════════ 6) CRIAR COMUNIDADE PELA APP + TESTE DO FIREBASE ═════════════
async def t_criar(b, errs):
    print("\n[6] Criar comunidade pela app (sucesso, recusa das regras, sem resposta) e teste do Firebase")
    async def criar(init=None, nome="Bairro Luz Cazenga"):
        c = await ctx(b)
        if init: await c.add_init_script(init)
        p = await page(c, errs, "Criar"); await p.goto(B + "comunidade.html"); await p.wait_for_timeout(700)
        await p.click("#goCreate"); await p.fill("#fUser", "Soana Sergira de Jesus Miranda Campos"); await p.fill("#fComm", nome); await p.fill("#fPass", "senha-forte-123"); await p.click("#fSubmit"); return p
    seed({"index": {}, "communities": {}, "presence": {}})
    p = await criar(); await p.wait_for_timeout(2800)
    meta = dbget("communities/bairro-luz-cazenga/meta") or {}
    check("criar pela app: entra na comunidade e fica gravada (meta, membro, índice)", await p.locator("#vMain").is_visible() and meta.get("name") == "Bairro Luz Cazenga" and bool(dbget("communities/bairro-luz-cazenga/members")) and bool(dbget("index/bairro-luz-cazenga")), meta)
    p = await criar("localStorage.setItem('__fail_set','1')", "Outra Comunidade"); await p.wait_for_timeout(1800); e = await p.locator("#fErr").inner_text()
    check("regras a recusar: a app diz o PASSO e o CÓDIGO e oferece o diagnóstico", "PERMISSION_DENIED" in e and "gravar a comunidade" in e and await p.locator("#fDiag").is_visible(), e[:200])
    p = await criar("window.PT_TIMEOUT_MS=900;localStorage.setItem('__hang_set','1')", "Terceira Comunidade"); await p.wait_for_timeout(2500); e = await p.locator("#fErr").inner_text()
    check("sem resposta do Firebase: não fica pendurada — diz que não respondeu e onde procurar", "não respondeu" in e and "databaseURL" in e and await p.locator("#fDiag").is_visible(), e[:200])
    p = await criar(None, "ab"); await p.wait_for_timeout(1500); e = await p.locator("#fErr").inner_text()
    check("nome demasiado curto: mensagem clara, sem culpar o Firebase", "pelo menos 3" in e and not await p.locator("#fDiag").is_visible(), e)
    c = await ctx(b); pd = await c.new_page(); await pd.goto(B + "diagnostico.html#firebase"); await pd.wait_for_timeout(4500); out = await pd.locator("#fbOut").inner_text(); ver = await pd.locator("#fbVer").inner_text()
    check("teste do Firebase: login, ligação e criar passam → «Tudo certo»", "Criar uma comunidade de teste" in out and "Tudo certo" in ver and "❌" not in out, out[:200] + ver)
    check("teste do Firebase: apaga a comunidade de teste", not any(k.startswith("zz-teste") for k in (dbget("communities") or {})), list((dbget("communities") or {}).keys()))
    c = await ctx(b); await c.add_init_script("localStorage.setItem('__fail_set','1')"); pf = await c.new_page(); await pf.goto(B + "diagnostico.html#firebase"); await pf.wait_for_timeout(4500)
    check("teste do Firebase: com regras a recusar aponta o passo e a solução", "❌ Criar uma comunidade de teste" in await pf.locator("#fbOut").inner_text() and "regras" in await pf.locator("#fbOut").inner_text() and "Falhou" in await pf.locator("#fbVer").inner_text())
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for t in (t_comunidade, t_central, t_seguranca, t_sms, t_site, t_criar):
            await t(b, errs)
            for c in CTXS: await c.close()                       # páginas antigas não podem continuar a consultar a base de dados
            CTXS.clear()
        await b.close()
    ok = sum(1 for r in RES if r[0]); print(f"\nErros de JavaScript nas páginas: {errs or 'nenhum'}"); print(f"RESULTADO: {ok}/{len(RES)} verificações OK"); sys.exit(0 if ok == len(RES) and not errs else 1)
asyncio.run(main())
