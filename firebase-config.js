/* PROTECTTÚ — Camada Firebase (Firestore + Auth Anónima)
   Suporta:
   - Criação de comunidades com senha/código partilhado
   - Entrada de vizinhos/membros mediante validação da senha
   - Troca de mensagens em tempo real na comunidade
   - Disparo e escuta de alarmes sincronizados entre todos os membros
*/

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// 1. Configuração do projeto PROTECTTÚ
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyC7_ePQI2_JdcRJuspdyh7m8MhbzyKAjn4",
  authDomain: "proctcomp.firebaseapp.com",
  databaseURL: "https://proctcomp-default-rtdb.firebaseio.com",
  projectId: "proctcomp",
  storageBucket: "proctcomp.firebasestorage.app",
  messagingSenderId: "51877215518",
  appId: "1:51877215518:web:ff504b361146eaf95c1d0f",
  measurementId: "G-TXB5SDNECL"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);










const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Coleções principais no Firestore
const COL_COMUNIDADES = "comunidades";
const SUB_MEMBROS = "membros";
const SUB_MENSAGENS = "mensagens";
const SUB_ALARMES = "alarmes";

// Utilitário: normaliza ID da comunidade (ex: "Bairro 4 de Abril" -> "bairro-4-de-abril")
export function normalizarIdComunidade(nome) {
  return String(nome || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

// Hash SHA-256 para não guardar a senha da comunidade em texto puro
export async function gerarHashSenha(comunidadeId, senha) {
  const texto = `${comunidadeId}::${String(senha || "").trim()}`;
  const dados = new TextEncoder().encode(texto);
  const digest = await crypto.subtle.digest("SHA-256", dados);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Garante autenticação (anónima) antes de ler/escrever no Firestore
export async function garantirSessaoAuth() {
  if (auth.currentUser) return auth.currentUser;

  const cred = await signInAnonymously(auth);
  if (cred.user) return cred.user;

  return new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      if (user) resolve(user);
      else reject(new Error("Falha ao iniciar sessão anónima no Firebase."));
    }, reject);
  });
}

// 2. Criar uma nova comunidade e definir o criador como administrador
export async function criarComunidade({ nomeComunidade, senha, nomeMembro, telefone = "" }) {
  const user = await garantirSessaoAuth();
  const cid = normalizarIdComunidade(nomeComunidade);
  const nomeLimpo = String(nomeComunidade || "").trim();
  const membroLimpo = String(nomeMembro || "Vizinho").trim();
  const senhaLimpa = String(senha || "").trim();

  if (cid.length < 3) throw new Error("O nome da comunidade deve ter pelo menos 3 caracteres.");
  if (senhaLimpa.length < 6) throw new Error("A senha da comunidade deve ter pelo menos 6 caracteres.");

  const comunidadeRef = doc(db, COL_COMUNIDADES, cid);
  const existente = await getDoc(comunidadeRef);
  if (existente.exists()) {
    throw new Error("Já existe uma comunidade com esse identificador. Escolha outro nome.");
  }

  const senhaHash = await gerarHashSenha(cid, senhaLimpa);

  await setDoc(comunidadeRef, {
    id: cid,
    nome: nomeLimpo,
    adminUid: user.uid,
    senhaHash,
    criadaEm: serverTimestamp(),
    atualizadaEm: serverTimestamp(),
  });

  await setDoc(doc(db, COL_COMUNIDADES, cid, SUB_MEMBROS, user.uid), {
    uid: user.uid,
    nome: membroLimpo,
    telefone: String(telefone || "").trim(),
    papel: "admin",
    ativo: true,
    entrouEm: serverTimestamp(),
  });

  return {
    cid,
    nomeComunidade: nomeLimpo,
    uid: user.uid,
    nomeMembro: membroLimpo,
    papel: "admin",
  };
}

// 3. Entrar numa comunidade existente usando a senha partilhada pelo criador
export async function entrarComunidade({ nomeComunidade, senha, nomeMembro, telefone = "" }) {
  const user = await garantirSessaoAuth();
  const cid = normalizarIdComunidade(nomeComunidade);
  const membroLimpo = String(nomeMembro || "Vizinho").trim();
  const senhaLimpa = String(senha || "").trim();

  if (!cid || !senhaLimpa) {
    throw new Error("Informe o nome da comunidade e a senha partilhada.");
  }

  const comunidadeRef = doc(db, COL_COMUNIDADES, cid);
  const snap = await getDoc(comunidadeRef);
  if (!snap.exists()) {
    throw new Error("Comunidade não encontrada.");
  }

  const dadosComunidade = snap.data();
  const hashTentativa = await gerarHashSenha(cid, senhaLimpa);

  if (!dadosComunidade.senhaHash || hashTentativa !== dadosComunidade.senhaHash) {
    throw new Error("Senha da comunidade incorreta.");
  }

  await setDoc(
    doc(db, COL_COMUNIDADES, cid, SUB_MEMBROS, user.uid),
    {
      uid: user.uid,
      nome: membroLimpo,
      telefone: String(telefone || "").trim(),
      papel: dadosComunidade.adminUid === user.uid ? "admin" : "membro",
      ativo: true,
      entrouEm: serverTimestamp(),
    },
    { merge: true }
  );

  return {
    cid,
    nomeComunidade: dadosComunidade.nome || cid,
    uid: user.uid,
    nomeMembro: membroLimpo,
    papel: dadosComunidade.adminUid === user.uid ? "admin" : "membro",
  };
}

// 4. Enviar mensagem no chat da comunidade
export async function enviarMensagemComunidade(cid, { nomeAutor, texto }) {
  const user = await garantirSessaoAuth();
  const msg = String(texto || "").trim().slice(0, 500);
  if (!cid || !msg) return null;

  const refMsg = collection(db, COL_COMUNIDADES, cid, SUB_MENSAGENS);
  const docRef = await addDoc(refMsg, {
    autorUid: user.uid,
    autorNome: String(nomeAutor || "Vizinho").trim().slice(0, 40),
    texto: msg,
    criadaEm: serverTimestamp(),
  });

  return docRef.id;
}

// 5. Escutar mensagens da comunidade em tempo real
export function escutarMensagensComunidade(cid, aoReceber, aoErro) {
  if (!cid) return () => {};
  const q = query(
    collection(db, COL_COMUNIDADES, cid, SUB_MENSAGENS),
    orderBy("criadaEm", "asc"),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const mensagens = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      aoReceber(mensagens);
    },
    (err) => {
      console.error("[PROTECTTÚ Chat]", err);
      if (aoErro) aoErro(err);
    }
  );
}

// 6. Disparar alarme para TODOS os membros da comunidade (qualquer membro pode acionar)
export async function dispararAlarmeComunidade(cid, {
  nomeEmissor,
  tipo = "sos",
  mensagem = "Pedido de ajuda imediato na comunidade!",
  localizacao = null,
}) {
  const user = await garantirSessaoAuth();
  if (!cid) throw new Error("Comunidade inválida.");

  const payload = {
    emissorUid: user.uid,
    emissorNome: String(nomeEmissor || "Vizinho").trim().slice(0, 40),
    tipo: tipo === "alerta" ? "alerta" : "sos",
    mensagem: String(mensagem || "").trim().slice(0, 500),
    localizacao: localizacao && typeof localizacao.lat === "number" && typeof localizacao.lng === "number"
      ? {
          lat: localizacao.lat,
          lng: localizacao.lng,
          acc: typeof localizacao.acc === "number" ? localizacao.acc : null,
        }
      : null,
    status: "ativo",
    confirmacoes: {},
    criadoEm: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, COL_COMUNIDADES, cid, SUB_ALARMES), payload);
  return docRef.id;
}

// 7. Escutar alarmes da comunidade em tempo real (todos os membros recebem ao mesmo tempo)
export function escutarAlarmesComunidade(cid, aoReceberAlarme, aoErro) {
  if (!cid) return () => {};
  const q = query(
    collection(db, COL_COMUNIDADES, cid, SUB_ALARMES),
    orderBy("criadoEm", "desc"),
    limit(20)
  );

  let primeiraCarga = true;

  return onSnapshot(
    q,
    (snapshot) => {
      const todos = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      const novos = snapshot
        .docChanges()
        .filter((ch) => ch.type === "added")
        .map((ch) => ({ id: ch.doc.id, ...ch.doc.data() }));

      aoReceberAlarme({
        todos,
        novos,
        primeiraCarga,
      });
      primeiraCarga = false;
    },
    (err) => {
      console.error("[PROTECTTÚ Alarme]", err);
      if (aoErro) aoErro(err);
    }
  );
}

// 8. Responder / confirmar apoio num alarme ("Já vi / vou ajudar")
export async function confirmarApoioAlarme(cid, alarmeId, nomeMembro = "Vizinho") {
  const user = await garantirSessaoAuth();
  if (!cid || !alarmeId) return;

  await updateDoc(doc(db, COL_COMUNIDADES, cid, SUB_ALARMES, alarmeId), {
    [`confirmacoes.${user.uid}`]: {
      uid: user.uid,
      nome: String(nomeMembro || "Vizinho").trim().slice(0, 40),
      respondidoEm: new Date().toISOString(),
    },
  });
}

// 9. Escutar lista de membros da comunidade
export function escutarMembrosComunidade(cid, aoAtualizar, aoErro) {
  if (!cid) return () => {};
  return onSnapshot(
    collection(db, COL_COMUNIDADES, cid, SUB_MEMBROS),
    (snapshot) => {
      const membros = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      aoAtualizar(membros);
    },
    (err) => {
      console.error("[PROTECTTÚ Membros]", err);
      if (aoErro) aoErro(err);
    }
  );
}

window.PTFirebase = {
  auth,
  db,
  garantirSessaoAuth,
  criarComunidade,
  entrarComunidade,
  enviarMensagemComunidade,
  escutarMensagensComunidade,
  dispararAlarmeComunidade,
  escutarAlarmesComunidade,
  confirmarApoioAlarme,
  escutarMembrosComunidade,
};

window.dispatchEvent(new Event("protecttu-firebase-pronto"));
