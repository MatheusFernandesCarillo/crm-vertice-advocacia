
import {
    getIdTokenResult
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    httpsCallable
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";

import { auth, functions } from "./firebase.js";

// ==========================================
// FUNÇÕES DO FIREBASE
// ==========================================

const createLeadFunction = httpsCallable(functions, "createLead");
const updateLeadFunction = httpsCallable(functions, "updateLead");
const deleteLeadFunction = httpsCallable(functions, "deleteLead");
const listLeadsFunction = httpsCallable(functions, "listLeads");
const listAssignableUsersFunction = httpsCallable(functions, "listAssignableUsers");

// ==========================================
// ELEMENTOS DO CRM
// ==========================================

const leadsList = document.getElementById("leads-list");
const emptyMessage = document.getElementById("empty-message");

const totalLeadsElement = document.getElementById("total-leads");
const newLeadsElement = document.getElementById("new-leads");
const progressLeadsElement = document.getElementById("progress-leads");
const completedLeadsElement = document.getElementById("completed-leads");
const lostLeadsElement = document.getElementById("lost-leads");

const leadForm = document.getElementById("lead-form");
const searchInput = document.getElementById("search-leads");
const statusFilter = document.getElementById("filter-status");
const assignedFilter = document.getElementById("filter-assigned-to");

// ==========================================
// ELEMENTOS DO MODAL
// ==========================================

const editLeadModal = document.getElementById("edit-lead-modal");
const editLeadForm = document.getElementById("edit-lead-form");

const editLeadId = document.getElementById("edit-lead-id");
const editLeadName = document.getElementById("edit-lead-name");
const editLeadEmail = document.getElementById("edit-lead-email");
const editLeadPhone = document.getElementById("edit-lead-phone");
const editLeadSubject = document.getElementById("edit-lead-subject");
const editLeadMessage = document.getElementById("edit-lead-message");
const editLeadStatus = document.getElementById("edit-lead-status");

const editLeadAssignedTo = document.getElementById("edit-lead-assigned-to");
const editLeadAssigneeGroup = document.getElementById("edit-lead-assignee-group");

const editLeadMessageStatus = document.getElementById("edit-lead-message-status");
const saveEditLeadButton = document.getElementById("save-edit-lead");

const closeEditLeadModalButton = document.getElementById("close-edit-lead-modal");
const cancelEditLeadButton = document.getElementById("cancel-edit-lead");

// ==========================================
// ESTADO
// ==========================================

let leads = [];
let assignableUsers = [];
let currentUserRole = null;

// ==========================================
// IDENTIFICAR PERFIL
// ==========================================


async function identifyUserRole() {
    const user = auth.currentUser;

    if (!user) {
        throw new Error("Usuário não autenticado.");
    }

    const ROOT_ADMIN_UIDS = [
        "Vd8Wyojs3fp8msBhrVEfTwA71vpt",
        "LkpNHdWiiPSSW3Hl8TBiiMCu2jK2"
    ];

    const tokenResult = await getIdTokenResult(user, true);

    currentUserRole =
        ROOT_ADMIN_UIDS.includes(user.uid)
            ? "admin"
            : tokenResult.claims.role || "attendant";

    const isAdmin = currentUserRole === "admin";

    if (editLeadAssigneeGroup) {
        editLeadAssigneeGroup.hidden = !isAdmin;
    }

    if (assignedFilter) {
        assignedFilter.hidden = !isAdmin;
    }

    console.log("Perfil identificado:", currentUserRole);
}

// ==========================================
// BUSCAR ATENDENTES
// ==========================================

async function getAssignableUsers() {
    if (currentUserRole !== "admin") return;

    try {
        const result = await listAssignableUsersFunction();

        assignableUsers = result.data.users || [];

        populateAssigneeSelects();

    } catch (error) {
        console.error("Erro ao carregar atendentes:", error);
        alert("Não foi possível carregar a lista de atendentes.");
    }
}

// ==========================================
// PREENCHER SELETORES
// ==========================================

function populateAssigneeSelects() {
    if (editLeadAssignedTo) {
        editLeadAssignedTo.innerHTML = "";

        const unassignedOption = document.createElement("option");
        unassignedOption.value = "";
        unassignedOption.textContent = "Sem responsável";

        editLeadAssignedTo.appendChild(unassignedOption);

        assignableUsers.forEach((user) => {
            const option = document.createElement("option");
            option.value = user.uid;
            option.textContent = user.name;

            editLeadAssignedTo.appendChild(option);
        });
    }

    if (assignedFilter) {
        const currentValue = assignedFilter.value;

        assignedFilter.innerHTML = "";

        const allOption = document.createElement("option");
        allOption.value = "Todos";
        allOption.textContent = "Todos os responsáveis";
        assignedFilter.appendChild(allOption);

        const unassignedOption = document.createElement("option");
        unassignedOption.value = "Sem responsável";
        unassignedOption.textContent = "Sem responsável";
        assignedFilter.appendChild(unassignedOption);

        assignableUsers.forEach((user) => {
            const option = document.createElement("option");
            option.value = user.uid;
            option.textContent = user.name;

            assignedFilter.appendChild(option);
        });

        if ([...assignedFilter.options].some(
            (option) => option.value === currentValue
        )) {
            assignedFilter.value = currentValue;
        }
    }
}

// ==========================================
// BUSCAR LEADS PELO BACKEND
// ==========================================

async function getLeads() {
    try {
        const result = await listLeadsFunction();

        leads = result.data.leads || [];

        renderLeads();

    } catch (error) {
        console.error("Erro ao buscar leads:", error);
        alert("Não foi possível carregar os leads.");
    }
}

// ==========================================
// CRIAR CÉLULA
// ==========================================

function createCell(value) {
    const cell = document.createElement("td");
    cell.textContent = value || "";
    return cell;
}

// ==========================================
// CRIAR BOTÃO
// ==========================================

function createButton(text, className, id) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = text;
    button.className = className;
    button.dataset.id = id;

    return button;
}

// ==========================================
// NOME DO RESPONSÁVEL
// ==========================================

function getLeadAssigneeName(lead) {
    if (!lead.assignedTo) return "Sem responsável";

    if (typeof lead.assignedTo === "string") {
        return assignableUsers.find(
            (user) => user.uid === lead.assignedTo
        )?.name || "Atendente";
    }

    return lead.assignedTo.name || "Atendente";
}

// ==========================================
// EXIBIR LEADS
// ==========================================

function renderLeads() {
    const searchTerm = searchInput.value.toLowerCase().trim();
    const selectedStatus = statusFilter.value;
    const selectedAssignee = assignedFilter?.value || "Todos";

    const filteredLeads = leads.filter((lead) => {
        const matchesSearch =
            (lead.name || "").toLowerCase().includes(searchTerm) ||
            (lead.email || "").toLowerCase().includes(searchTerm);

        const matchesStatus =
            selectedStatus === "Todos" ||
            lead.status === selectedStatus;

        const assigneeUid = typeof lead.assignedTo === "object"
            ? lead.assignedTo?.uid
            : lead.assignedTo;

        const matchesAssignee =
            currentUserRole !== "admin" ||
            selectedAssignee === "Todos" ||
            (
                selectedAssignee === "Sem responsável" &&
                !assigneeUid
            ) ||
            assigneeUid === selectedAssignee;

        return matchesSearch && matchesStatus && matchesAssignee;
    });

    leadsList.innerHTML = "";

    emptyMessage.style.display =
        filteredLeads.length === 0 ? "block" : "none";

    filteredLeads.forEach((lead) => {
        const row = document.createElement("tr");
        row.className = "lead-row";

        // CONTATO

        const contactCell = document.createElement("td");
        contactCell.dataset.label = "Contato";

        const contactName = document.createElement("strong");
        contactName.textContent = lead.name || "";

        const contactEmail = document.createElement("small");
        contactEmail.textContent = lead.email || "";
        contactEmail.style.display = "block";
        contactEmail.style.marginTop = "5px";
        contactEmail.style.color = "#8992A1";

        contactCell.appendChild(contactName);
        contactCell.appendChild(contactEmail);
        row.appendChild(contactCell);

        // ASSUNTO

        const subjectCell = createCell(lead.subject);
        subjectCell.dataset.label = "Assunto";
        row.appendChild(subjectCell);

        // DATA

        const dateCell = createCell(lead.date);
        dateCell.dataset.label = "Data";
        row.appendChild(dateCell);

        // RESPONSÁVEL

        if (currentUserRole === "admin") {
            const assigneeCell = createCell(getLeadAssigneeName(lead));
            assigneeCell.dataset.label = "Responsável";
            row.appendChild(assigneeCell);
        }

        // STATUS

        const statusCell = document.createElement("td");
        statusCell.dataset.label = "Status";

        const statusSelect = document.createElement("select");

        statusSelect.className = "status-select";
        statusSelect.dataset.id = lead.id;

        [
            "Novo",
            "Em atendimento",
            "Concluído",
            "Perdido"
        ].forEach((status) => {
            const option = document.createElement("option");
            option.value = status;
            option.textContent = status;
            option.selected = lead.status === status;

            statusSelect.appendChild(option);
        });

        statusCell.appendChild(statusSelect);
        row.appendChild(statusCell);

        // AÇÕES

        const actionsCell = document.createElement("td");

        actionsCell.dataset.label = "Ações";
        actionsCell.className = "lead-actions-cell";

        actionsCell.appendChild(
            createButton("Editar", "edit-lead", lead.id)
        );

        if (currentUserRole === "admin") {
            actionsCell.appendChild(
                createButton("Excluir", "delete-lead", lead.id)
            );
        }

        row.appendChild(actionsCell);

        leadsList.appendChild(row);
    });

    updateDashboard(leads);
}

// ==========================================
// INDICADORES
// ==========================================

function updateDashboard(currentLeads) {
    if (totalLeadsElement) {
        totalLeadsElement.textContent = currentLeads.length;
    }

    if (newLeadsElement) {
        newLeadsElement.textContent = currentLeads.filter(
            (lead) => lead.status === "Novo"
        ).length;
    }

    if (progressLeadsElement) {
        progressLeadsElement.textContent = currentLeads.filter(
            (lead) => lead.status === "Em atendimento"
        ).length;
    }

    if (completedLeadsElement) {
        completedLeadsElement.textContent = currentLeads.filter(
            (lead) => lead.status === "Concluído"
        ).length;
    }

    if (lostLeadsElement) {
        lostLeadsElement.textContent = currentLeads.filter(
            (lead) => lead.status === "Perdido"
        ).length;
    }
}

// ==========================================
// ABRIR MODAL
// ==========================================

function openEditLeadModal(id) {
    const lead = leads.find((item) => item.id === id);

    if (!lead) {
        alert("Não foi possível encontrar este lead.");
        return;
    }

    editLeadId.value = lead.id;
    editLeadName.value = lead.name || "";
    editLeadEmail.value = lead.email || "";
    editLeadPhone.value = lead.phone || "";
    editLeadSubject.value = lead.subject || "";
    editLeadMessage.value = lead.message || "";
    editLeadStatus.value = lead.status || "Novo";

    if (currentUserRole === "admin" && editLeadAssignedTo) {
        const assignedUid = typeof lead.assignedTo === "object"
            ? lead.assignedTo?.uid || ""
            : lead.assignedTo || "";

        editLeadAssignedTo.value = assignedUid;
    }

    editLeadMessageStatus.textContent = "";

    saveEditLeadButton.disabled = false;
    saveEditLeadButton.textContent = "Salvar alterações";

    editLeadModal.hidden = false;
}

// ==========================================
// FECHAR MODAL
// ==========================================

function closeEditLeadModal() {
    editLeadModal.hidden = true;
    editLeadForm.reset();

    editLeadMessageStatus.textContent = "";

    saveEditLeadButton.disabled = false;
    saveEditLeadButton.textContent = "Salvar alterações";
}

// ==========================================
// SALVAR EDIÇÃO
// ==========================================

editLeadForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const id = editLeadId.value;

    const updatedLead = {
        id,
        name: editLeadName.value.trim(),
        email: editLeadEmail.value.trim(),
        phone: editLeadPhone.value.trim(),
        subject: editLeadSubject.value.trim(),
        message: editLeadMessage.value.trim(),
        status: editLeadStatus.value
    };

    if (currentUserRole === "admin" && editLeadAssignedTo) {
        updatedLead.assignedTo = editLeadAssignedTo.value || null;
    }

    if (!updatedLead.name || !updatedLead.email) {
        editLeadMessageStatus.textContent =
            "Preencha o nome e o e-mail do contato.";
        return;
    }

    try {
        saveEditLeadButton.disabled = true;
        saveEditLeadButton.textContent = "Salvando...";

        await updateLeadFunction(updatedLead);

        leads = leads.map((lead) => {
            if (lead.id !== id) return lead;

            const updated = { ...lead, ...updatedLead };

            if (currentUserRole === "admin") {
                const selectedUser = assignableUsers.find(
                    (user) => user.uid === updatedLead.assignedTo
                );

                updated.assignedTo = selectedUser
                    ? {
                        uid: selectedUser.uid,
                        name: selectedUser.name,
                        email: selectedUser.email
                    }
                    : null;
            }

            return updated;
        });

        closeEditLeadModal();
        renderLeads();

        alert("Lead atualizado com sucesso!");

    } catch (error) {
        console.error("Erro ao editar lead:", error);

        editLeadMessageStatus.textContent =
            error.message || "Não foi possível atualizar o lead.";

        saveEditLeadButton.disabled = false;
        saveEditLeadButton.textContent = "Salvar alterações";
    }
});

// ==========================================
// ALTERAR STATUS
// ==========================================

async function changeLeadStatus(id, newStatus) {
    try {
        await updateLeadFunction({
            id,
            status: newStatus
        });

        leads = leads.map((lead) =>
            lead.id === id
                ? { ...lead, status: newStatus }
                : lead
        );

        renderLeads();

    } catch (error) {
        console.error("Erro ao atualizar status:", error);
        alert("Não foi possível atualizar o status.");

        await getLeads();
    }
}

// ==========================================
// EXCLUIR LEAD
// ==========================================

async function deleteLead(id) {
    if (currentUserRole !== "admin") return;

    const confirmation = confirm(
        "Deseja realmente excluir este lead?"
    );

    if (!confirmation) return;

    try {
        await deleteLeadFunction({ id });

        leads = leads.filter((lead) => lead.id !== id);

        renderLeads();

        alert("Lead excluído com sucesso!");

    } catch (error) {
        console.error("Erro ao excluir lead:", error);
        alert("Não foi possível excluir o lead.");

        await getLeads();
    }
}

// ==========================================
// CADASTRAR LEAD
// ==========================================

leadForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("lead-name").value.trim();
    const email = document.getElementById("lead-email").value.trim();
    const subject = document.getElementById("lead-subject").value;
    const status = document.getElementById("lead-status").value;

    const newLead = {
        name,
        email,
        subject,
        date: new Date().toLocaleDateString("pt-BR"),
        status
    };

    try {
        const result = await createLeadFunction(newLead);

        leads.push({
            id: result.data.id,
            ...result.data.lead
        });

        leadForm.reset();
        searchInput.value = "";
        statusFilter.value = "Todos";

        if (assignedFilter) {
            assignedFilter.value = "Todos";
        }

        renderLeads();

        alert("Lead cadastrado com sucesso!");

    } catch (error) {
        console.error("Erro ao cadastrar lead:", error);
        alert("Não foi possível cadastrar o lead.");
    }
});

// ==========================================
// EVENTOS DA TABELA
// ==========================================

leadsList.addEventListener("change", (event) => {
    if (event.target.classList.contains("status-select")) {
        changeLeadStatus(
            event.target.dataset.id,
            event.target.value
        );
    }
});

leadsList.addEventListener("click", (event) => {
    const editButton = event.target.closest(".edit-lead");
    const deleteButton = event.target.closest(".delete-lead");

    if (editButton) {
        openEditLeadModal(editButton.dataset.id);
        return;
    }

    if (deleteButton) {
        deleteLead(deleteButton.dataset.id);
    }
});

// ==========================================
// EVENTOS DO MODAL
// ==========================================

closeEditLeadModalButton.addEventListener(
    "click",
    closeEditLeadModal
);

cancelEditLeadButton.addEventListener(
    "click",
    closeEditLeadModal
);

editLeadModal.addEventListener("click", (event) => {
    if (event.target === editLeadModal) {
        closeEditLeadModal();
    }
});

// ==========================================
// PESQUISA E FILTROS
// ==========================================

searchInput.addEventListener("input", renderLeads);
statusFilter.addEventListener("change", renderLeads);

if (assignedFilter) {
    assignedFilter.addEventListener("change", renderLeads);
}

// ==========================================
// INICIALIZAÇÃO
// ==========================================

async function initializeCRM() {
    try {
        if (!auth.currentUser) {
            await new Promise((resolve, reject) => {
                const unsubscribe = auth.onAuthStateChanged((user) => {
                    unsubscribe();

                    if (user) {
                        resolve();
                    } else {
                        reject(new Error("Usuário não autenticado."));
                    }
                });
            });
        }

        await identifyUserRole();
        await getAssignableUsers();
        await getLeads();

    } catch (error) {
        console.error("Erro ao inicializar CRM:", error);
        alert("Não foi possível inicializar o CRM. Faça login novamente.");
    }
}

initializeCRM();
