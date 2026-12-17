/* PROTECTTÚ — anti-roubo (Firebase). O código de recuperação NUNCA fica no telemóvel: só o id. */
import { db, ensureAuth, configured } from "./community-api.js";
import { ref, get, set, onValue, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
export { configured };

const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => B32[x % 32]).join("");
async function hash(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const luhn = (s) => { s = String(s).replace(/\D/g, ""); if (s.length !== 15) return false; let t = 0;
  for (let i = 0; i < 15; i++) { let d = +s[14 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } t += d; } return t % 10 === 0; };

export async function getBattery() {
  try { if (!navigator.getBattery) return null; const b = await navigator.getBattery(); return { bat: Math.round(b.level * 100), chg: !!b.charging }; } catch { return null; }
}
export function getPos() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) }), () => res(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
  });
}
export async function register(info) {
  await ensureAuth();
  const id = rnd(10), secret = rnd(20);
  await set(ref(db, `antiSecret/${id}`), await hash(`${id}:${secret}`));
  await set(ref(db, `anti/${id}/info`), { ...info, ts: serverTimestamp() });
  return { id, code: (id + secret).match(/.{5}/g).join("-") };
}
export async function claim(code) {                       // prova que o dono tem o código; este aparelho passa a poder ver/marcar
  const c = String(code).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length !== 30) throw new Error("O código tem 30 caracteres.");
  const id = c.slice(0, 10), u = await ensureAuth();
  await set(ref(db, `antiProof/${id}/${u.uid}`), await hash(`${id}:${c.slice(10)}`));
  return id;
}
export async function ping(id, p) {
  await ensureAuth(); const b = (await getBattery()) || {};
  const rec = { lat: p.lat, lng: p.lng, acc: p.acc || 0, ts: serverTimestamp() };
  if (b.bat != null) { rec.bat = b.bat; rec.chg = b.chg; }
  await set(ref(db, `anti/${id}/pos`), rec);
  await set(ref(db, `anti/${id}/trail/${Math.floor(Date.now() / 300000) % 48}`), rec);   // rasto circular: 48 pontos de 5 min
}
export const setStolen = (id, on) => set(ref(db, `antiPub/${id}/stolen`), on ? serverTimestamp() : null);
export const watchStolen = (id, cb) => ensureAuth().then(() => onValue(ref(db, `antiPub/${id}/stolen`), (s) => cb(s.val()), () => {}));
export const watchOwner = (id, cb, err) => ensureAuth().then(() => onValue(ref(db, `anti/${id}`), (s) => cb(s.val()), err));
