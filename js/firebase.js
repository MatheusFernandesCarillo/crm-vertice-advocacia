
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getFirestore,
    connectFirestoreEmulator
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
    getAuth,
    connectAuthEmulator
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getFunctions,
    connectFunctionsEmulator
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";


// ========================================
// CONFIGURAÇÃO DO FIREBASE
// ========================================

const firebaseConfig = {
    apiKey: "AIzaSyB0bq03_-_F3LZ1TD9cil2rLPhnrbtbINI",
    authDomain: "vertice-advocacia-b27f4.firebaseapp.com",
    projectId: "vertice-advocacia-b27f4",
    storageBucket: "vertice-advocacia-b27f4.firebasestorage.app",
    messagingSenderId: "1086731546987",
    appId: "1:6731546987:web:aec5c9d627d8d1c2c51c2e"
};


// ========================================
// INICIALIZAÇÃO
// ========================================

const app = initializeApp(firebaseConfig);

const db = getFirestore(app);

const auth = getAuth(app);

const functions = getFunctions(app);


// ========================================
// EMULADORES LOCAIS
// ========================================

if (
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1"
) {

    // Authentication
    connectAuthEmulator(
        auth,
        "http://127.0.0.1:9099"
    );

    // Firestore
    connectFirestoreEmulator(
        db,
        "127.0.0.1",
        8081
    );

    // Cloud Functions
    connectFunctionsEmulator(
        functions,
        "127.0.0.1",
        5001
    );

    console.log("Conectado aos emuladores locais!");

} else {

    console.log("Conectado ao Firebase de produção!");

}


// ========================================
// EXPORTAÇÕES
// ========================================

export { app, db, auth, functions };

console.log("Firebase inicializado com sucesso!");
