
import {
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    updateProfile,
    getIdTokenResult
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth } from "./firebase.js";

// ========================================
// ELEMENTOS DA PÁGINA
// ========================================

const loginContainer = document.getElementById("login-container");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const crmLayout = document.querySelector(".crm-layout");

const adminName = document.getElementById("admin-name");
const adminAvatar = document.getElementById("admin-avatar");
const logoutButton = document.getElementById("logout-button");

const usersMenu = document.getElementById("users-menu");
const dashboardMenu = document.querySelector('a[href="dashboard.html"]');

const adminRole = document.getElementById("admin-role");

const currentPage = document.body.dataset.page;

const isUsersPage = currentPage === "users";
const isDashboardPage = currentPage === "dashboard";

// ========================================
// UID DO ADMINISTRADOR RAIZ
// ========================================

const ROOT_ADMIN_UID = (
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1"
)
    ? "Vd8Wyojs3fp8msBhrVEfTwA71vpt"
    : "LkpNHdWiiPSSW3Hl8TBiiMCu2jK2";

// ========================================
// INFORMAÇÕES DO USUÁRIO
// ========================================

function updateUserInfo(user, role) {

    const name = user.displayName ||
        (user.email ? user.email.split("@")[0] : "Usuário");

    const initials = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part.charAt(0).toUpperCase())
        .join("");

    if (adminName) adminName.textContent = name;

    if (adminAvatar) adminAvatar.textContent = initials || "U";

    if (adminRole) {
        adminRole.textContent =
            role === "admin" ? "Administrador" : "Atendente";
    }
}

// ========================================
// VERIFICAÇÃO DE ADMINISTRADOR
// ========================================

async function isAdmin(user) {

    if (user.uid === ROOT_ADMIN_UID) {
        return true;
    }

    const tokenResult = await getIdTokenResult(user, true);

    return tokenResult.claims.role === "admin";
}

// ========================================
// AUTENTICAÇÃO
// ========================================

onAuthStateChanged(auth, async (user) => {

    if (!loginContainer || !crmLayout) return;

    if (user) {

        try {

            const admin = await isAdmin(user);

            if ((isUsersPage || isDashboardPage) && !admin) {

                alert("Acesso permitido somente para administradores.");

                window.location.replace("crm.html");

                return;
            }

            loginContainer.style.display = "none";
            crmLayout.style.display = "flex";

            updateUserInfo(user, admin ? "admin" : "attendant");

            if (usersMenu) {
                usersMenu.style.display = admin ? "flex" : "none";
            }

            if (dashboardMenu) {
                dashboardMenu.style.display = admin ? "flex" : "none";
            }

            console.log("Usuário autenticado:", user.email);

        } catch (error) {

            console.error("Erro ao verificar permissões:", error);

            loginContainer.style.display = "flex";
            crmLayout.style.display = "none";

            if (isUsersPage || isDashboardPage) {
                window.location.replace("crm.html");
            }

        }

    } else {

        loginContainer.style.display = "flex";
        crmLayout.style.display = "none";

    }

});

// ========================================
// LOGIN
// ========================================

if (loginForm) {

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const email = document.getElementById("login-email").value.trim();
        const password = document.getElementById("login-password").value;

        loginError.textContent = "";

        try {

            const userCredential = await signInWithEmailAndPassword(
                auth,
                email,
                password
            );

            const user = userCredential.user;

            if (!user.displayName) {

                const name = prompt("Digite seu nome completo:");

                if (name && name.trim()) {

                    await updateProfile(user, {
                        displayName: name.trim()
                    });

                }

            }

            loginForm.reset();

            console.log("Login realizado com sucesso!");

        } catch (error) {

            console.error("Erro no login:", error);

            loginError.textContent = "E-mail ou senha incorretos.";

        }

    });

}

// ========================================
// LOGOUT
// ========================================

if (logoutButton) {

    logoutButton.addEventListener("click", async () => {

        try {

            await signOut(auth);

            console.log("Sessão encerrada com sucesso!");

        } catch (error) {

            console.error("Erro ao sair:", error);

            alert("Não foi possível encerrar a sessão.");

        }

    });

}
