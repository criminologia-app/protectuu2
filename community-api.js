/* PROTECTTÚ — camada Firebase (Auth anónima + Realtime Database).
   A senha NUNCA vai para a base de dados nem para o caminho: guarda-se só um hash
   (joinKey) num nó ilegível; as regras (database.rules.json) comparam o hash. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase, ref, get, set, update, push, onValue, onChildAdded, onDisconnect, query, limitToLast, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

export const configured =
  /^AIza/.test(firebaseConfig.apiKey) && !/COLOQUE/.test(firebaseConfig.databaseURL);

let auth, db;
if (configured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
}

export const slug = (s) =>
  String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

async function deriveKey(cid, password) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode("protecttu:" + cid), iterations: 200000 }, base, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const TMO = (ms) => (typeof window !== "undefined" && window.PT_TIMEOUT_MS) || ms;
function withTimeout(p, ms, label) {                                     // sem isto, um endereço de base de dados errado deixa a escrita pendurada para sempre
  let t; const limite = new Promise((_, ko) => { t = setTimeout(() => ko(Object.assign(new Error("Sem resposta do Firebase em " + Math.round(TMO(ms) / 1000) + " s"), { code: "pt/timeout" })), TMO(ms)); });
  return Promise.race([p, limite]).finally(() => clearTimeout(t));
}
async function step(label, p, ms = 15000) { try { return await withTimeout(p, ms, label); } catch (e) { if (e && typeof e === "object" && !e.step) e.step = label; throw e; } }
export async function ensureAuth() {
  if (!configured) throw new Error("not-configured");
  return step("login anónimo", (async () => { await auth.authStateReady(); if (auth.currentUser) return auth.currentUser; return (await signInAnonymously(auth)).user; })(), 12000);
}

const base = (cid) => `communities/${cid}`;

export async function createCommunity({ name, password, userName, phone }) {
  const u = await ensureAuth();
  const cid = slug(name), nome = String(name).trim();
  if (cid.length < 3) throw new Error("O nome da comunidade precisa de pelo menos 3 letras.");
  if (nome.length < 3 || nome.length > 40) throw new Error("O nome da comunidade tem de ter entre 3 e 40 caracteres.");
  if (!userName || userName.length > 40) throw new Error("O seu nome tem de ter entre 1 e 40 caracteres.");
  if (phone && String(phone).length > 20) throw new Error("O telefone é demasiado longo.");
  if (password.length < 8) throw new Error("A senha precisa de pelo menos 8 caracteres.");
  if (typeof crypto === "undefined" || !crypto.subtle) throw new Error("O navegador só protege a senha em páginas seguras: abra o site por https:// (não por http:// nem por ficheiro).");
  const key = await deriveKey(cid, password);
  const member = { name: userName, joined: serverTimestamp(), key };
  if (phone) member.phone = phone;
  await step("gravar a comunidade", set(ref(db, base(cid)), {
    meta: { name: nome, adminUid: u.uid, created: serverTimestamp() },
    secret: { joinKey: key },
    members: { [u.uid]: member },
  }));
  let indexOk = true;                 // lista usada pela Central; falhar aqui não impede a criação
  try { await step("registar no índice", set(ref(db, `index/${cid}`), { name: nome, adminUid: u.uid, created: serverTimestamp() }), 8000); }
  catch (err) { indexOk = false; console.warn("[index]", err); }
  return { cid, communityName: nome, userName, uid: u.uid, indexOk };
}
export async function deleteCommunity(cid) {                       // só o criador (regras); usado também pelo teste automático
  await step("apagar a comunidade", set(ref(db, base(cid)), null)); try { await set(ref(db, `index/${cid}`), null); } catch (e) { /* índice: opcional */ }
}
/* Teste automático (diagnostico.html): percorre os passos reais e diz qual falha e o que fazer. */
export async function selfTest(report) {
  const dica = (e) => {
    const m = String((e && e.code) || "") + " " + String((e && e.message) || e);
    if (/pt\/timeout/.test(m)) return "O Firebase não respondeu. Confirme o databaseURL em firebase-config.js (tem de ser EXATAMENTE o endereço de Realtime Database → Dados, com a região) e que a base de dados foi criada; verifique também a Internet.";
    if (/operation-not-allowed|admin-restricted/.test(m)) return "Ative o login Anónimo: Firebase → Authentication → Sign-in method → Anónimo → Ativar.";
    if (/api-key|invalid-api-key|API_KEY/i.test(m)) return "A chave da API do firebase-config.js é inválida ou está restrita a outros sites (Google Cloud → Credenciais).";
    if (/network-request-failed|network/i.test(m)) return "Sem ligação ao Firebase: verifique a Internet e se a rede não bloqueia googleapis.com / gstatic.com.";
    if (/PERMISSION_DENIED|permission/i.test(m)) return "As regras do Realtime Database recusaram. Publique o database.rules.json (sem erro vermelho). Se o Firebase recusar o ficheiro, publique o database.rules.simples.json.";
    return "";
  };
  const run = async (nome, fn) => { try { const d = await fn(); report(nome, "ok", d || ""); return true; } catch (e) { report(nome, "erro", ((e && e.message) || String(e)) + ((e && e.code) ? " [" + e.code + "]" : ""), dica(e)); return false; } };
  const cfg = firebaseConfig;
  report("Configuração", configured ? "ok" : "erro", configured ? `projeto ${cfg.projectId} · base ${new URL(cfg.databaseURL).host} · site ${location.origin}` : "firebase-config.js sem chave/endereço válidos", "");
  if (!configured) return false;
  if (!(await run("Login anónimo", async () => { const u = await ensureAuth(); return "uid " + u.uid.slice(0, 6) + "…"; }))) return false;
  if (!(await run("Ligação à base de dados", () => step("ligação", new Promise((ok) => { const off = onValue(ref(db, ".info/connected"), (s) => { if (s.val() === true) { off(); ok("ligado"); } }); }), 10000)))) return false;
  const cid = "zz-teste-" + Math.random().toString(36).slice(2, 6); let criada = false;
  if (!(await run("Criar uma comunidade de teste (as regras)", async () => { await createCommunity({ name: cid, password: Math.random().toString(36).slice(2) + "Aa1!xyz", userName: "Teste", phone: "" }); criada = true; return "criada «" + cid + "»"; }))) return false;
  await run("Apagar a comunidade de teste", async () => { try { await deleteCommunity(cid); return "apagada"; } catch (e) { throw Object.assign(new Error("ficou a comunidade de teste «" + cid + "» (pode ignorar). Publique as regras mais recentes para poder apagar."), { code: e.code }); } });
  return criada;
}

export async function joinCommunity({ name, password, userName, phone }) {
  const u = await ensureAuth();
  const cid = slug(name);
  const key = await deriveKey(cid, password);
  const member = { name: userName, joined: serverTimestamp(), key };
  if (phone) member.phone = phone;
  await set(ref(db, `${base(cid)}/members/${u.uid}`), member);   // a regra compara o hash com o guardado
  const meta = (await get(ref(db, `${base(cid)}/meta`))).val();
  return { cid, communityName: meta ? meta.name : name.trim(), userName, uid: u.uid };
}

export async function leaveCommunity(session) {
  const u = await ensureAuth();
  await set(ref(db, `${base(session.cid)}/members/${u.uid}`), null);
}

export async function sendAlert(session, text, extra = {}) {
  const u = await ensureAuth();
  const a = {
    uid: u.uid, user: session.userName, text: String(text).trim().slice(0, 500),
    type: extra.type === "sos" ? "sos" : "alerta", ts: serverTimestamp(),
  };
  if (extra.pol) { a.pol = String(extra.pol).slice(0, 20); if (extra.polNome) a.polNome = String(extra.polNome).slice(0, 60); }
  if (Array.isArray(extra.for) && extra.for.length) {         // contactos cujo telemóvel deve tocar o alarme (só hashes)
    a.for = {}; for (const p of extra.for.slice(0, 5)) a.for[await phoneHash(session.cid, p)] = true;
  }
  if (typeof extra.lat === "number" && typeof extra.lng === "number") { a.lat = extra.lat; a.lng = extra.lng; }
  const r = await push(ref(db, `${base(session.cid)}/alerts`), a);
  return r.key;
}

export const deleteAlert = (cid, id) => update(ref(db), { [`${base(cid)}/alerts/${id}`]: null });
export const removeMember = (cid, uid) => update(ref(db), { [`${base(cid)}/members/${uid}`]: null });
export const saveInfo = (cid, description) => update(ref(db, `${base(cid)}/info`), { description: description.slice(0, 500) });

export function watchCommunity(cid, h) {
  const err = (e) => h.error && h.error(e);
  const offs = [
    onValue(ref(db, `${base(cid)}/meta`), (s) => h.meta && h.meta(s.val()), err),
    onValue(ref(db, `${base(cid)}/info`), (s) => h.info && h.info(s.val()), err),
    onValue(ref(db, `${base(cid)}/members`), (s) => {
      const list = []; s.forEach((c) => { list.push({ uid: c.key, ...c.val() }); });
      h.members && h.members(list);
    }, err),
    onValue(query(ref(db, `${base(cid)}/alerts`), limitToLast(50)), (s) => {
      const list = []; s.forEach((c) => { list.push({ id: c.key, ...c.val() }); });
      h.alerts && h.alerts(list.reverse());
    }, err),
    onValue(ref(db, ".info/connected"), (s) => h.connected && h.connected(!!s.val())),
  ];
  return () => offs.forEach((off) => off());
}

/* "Já vi / vou ajudar" — resposta de um membro a um S.O.S */
export async function ackAlert(cid, id) {
  const u = await ensureAuth();
  await set(ref(db, `${base(cid)}/alerts/${id}/acks/${u.uid}`), serverTimestamp());
}
export async function countAcks(cid, id) {
  await ensureAuth();
  const s = await get(ref(db, `${base(cid)}/alerts/${id}/acks`));
  return s.exists() ? Object.keys(s.val()).length : 0;
}
export { auth, db };

export async function ensureIndex(cid, name) {
  try { const u = await ensureAuth(); await set(ref(db, `index/${cid}`), { name, adminUid: u.uid, created: serverTimestamp() }); }
  catch (e) { /* já existe ou regras antigas: ignora */ }
}

export async function phoneHash(cid, phone) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cid + "|" + phone));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const watchAlerts = (cid, cb) =>
  onChildAdded(query(ref(db, `${base(cid)}/alerts`), limitToLast(1)), (s) => cb({ id: s.key, ...s.val() }), () => {});
/* Presença: a Central vê quantos membros estão ligados agora */
export function announcePresence(session) {
  return ensureAuth().then((u) => {
    const pr = ref(db, `presence/${u.uid}`);
    return onValue(ref(db, ".info/connected"), (s) => {
      if (!s.val()) return;
      onDisconnect(pr).remove().then(() => set(pr, { cid: session.cid, name: session.userName, ts: serverTimestamp() })).catch(() => {});
    });
  });
}

/* Conversa da comunidade */
export async function sendMessage(session, text) {
  const u = await ensureAuth();
  await push(ref(db, `${base(session.cid)}/chat`), { uid: u.uid, user: session.userName, text: String(text).trim().slice(0, 500), ts: serverTimestamp() });
}
export const watchChat = (cid, cb) =>
  onChildAdded(query(ref(db, `${base(cid)}/chat`), limitToLast(100)), (s) => cb({ id: s.key, ...s.val() }), () => {});

/* Posição aproximada partilhada (opcional) — a Central mostra-a como ponto no globo */
export async function setPresencePos(pos) { const u = await ensureAuth(); await update(ref(db, `presence/${u.uid}`), { lat: pos.lat, lng: pos.lng, pts: serverTimestamp() }); }
export async function clearPresencePos() { const u = await ensureAuth(); await update(ref(db, `presence/${u.uid}`), { lat: null, lng: null, pts: null }); }
