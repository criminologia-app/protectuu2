/* PROTECTTÚ — Camada Firebase (Firestore + Auth Anónima)
   Suporta:
   - Criação de comunidades com senha/código partilhado
   - Entrada de vizinhos/membros mediante validação da senha
   - Troca de mensagens em tempo real na comunidade
   - Disparo e escuta de alarmes sincronizados entre todos os membros
*/
 from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// 1. Configuração do projeto PROTECTTÚ
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAYEth74sE4h64HEn7hZ76m-zwcqxVFvsk",
  authDomain: "proctcomp.firebaseapp.com",
  databaseURL: "https://proctcomp-default-rtdb.firebaseio.com",
  projectId: "proctcomp",
  storageBucket: "proctcomp.firebasestorage.app",
  messagingSenderId: "51877215518",
  appId: "1:51877215518:web:ff504b361146eaf95c1d0f",
  measurementId: "G-TXB5SDNECL",
};

