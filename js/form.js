
import {
    collection,
    addDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { db } from "./firebase.js";

// ========================================
// FORMULÁRIO DE CONTATO
// Integração com Firebase
// ========================================

const contactForm = document.querySelector("#contact-form");

const leadsCollection = collection(db, "leads");

contactForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    if (!contactForm.reportValidity()) {
        return;
    }

    // Captura os dados preenchidos
    const name = document.querySelector("#name").value.trim();
    const email = document.querySelector("#email").value.trim();
    const phone = document.querySelector("#phone").value.trim();
    const subject = document.querySelector("#subject").value;
    const message = document.querySelector("#message").value.trim();

    // Monta o objeto que será enviado ao Firestore
    const newLead = {
        name: name,
        email: email,
        phone: phone,
        subject: subject,
        message: message,
        status: "Novo",
        date: new Date().toLocaleDateString("pt-BR")
    };

    try {

        // Salva o contato no Firestore
        await addDoc(leadsCollection, newLead);

        // Limpa o formulário
        contactForm.reset();

        // Confirma o envio
        alert(
            "Mensagem enviada com sucesso! Em breve entraremos em contato."
        );

    } catch (error) {

        console.error("Erro ao enviar formulário:", error);

        alert(
            "Não foi possível enviar sua mensagem. Tente novamente."
        );

    }

});
