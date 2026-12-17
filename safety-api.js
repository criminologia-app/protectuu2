/* PROTECTTÚ — Segurança (Firebase): ocorrências, avisos da Central e perguntas */
import { db, ensureAuth, configured } from "./community-api.js";
import { ref, push, remove, onValue, query, limitToLast, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
export { configured };
const list = (s) => { const l = []; s.forEach((c) => { l.push({ id: c.key, ...c.val() }); }); return l; };
export async function reportIncident({ t, lat, lng, d }) {
  const u = await ensureAuth();
  const rec = { t, lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000, ts: serverTimestamp(), u: u.uid };
  if (d) rec.d = String(d).trim().slice(0, 140);
  await push(ref(db, "incidents"), rec);
}
export const watchIncidents = (cb) => ensureAuth().then(() => onValue(query(ref(db, "incidents"), limitToLast(2000)), (s) => cb(list(s)), () => cb([])));
export const watchNotices = (cb) => ensureAuth().then(() => onValue(query(ref(db, "notices"), limitToLast(50)), (s) => cb(list(s).reverse()), () => cb([])));
export async function askQuestion(text) { const u = await ensureAuth(); await push(ref(db, `questions/${u.uid}`), { text: String(text).trim().slice(0, 500), ts: serverTimestamp() }); }
export async function watchMyQuestions(cb) { const u = await ensureAuth(); return onValue(ref(db, `questions/${u.uid}`), (s) => cb(list(s).reverse()), () => cb([])); }
export const deleteIncident = (id) => remove(ref(db, "incidents/" + id));
