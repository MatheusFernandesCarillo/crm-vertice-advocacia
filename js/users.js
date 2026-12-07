
import { httpsCallable } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";
import { functions } from "./firebase.js";

// ========================================
// ELEMENTOS
// ========================================

const userForm = document.getElementById("user-form");
const userMessage = document.getElementById("user-message");
const createUserButton = document.getElementById("create-user-button");

const usersTableBody = document.getElementById("users-table-body");
const usersCount = document.getElementById("users-count");
const usersLoading = document.getElementById("users-loading");
const usersError = document.getElementById("users-error");
const usersEmpty = document.getElementById("users-empty");
const refreshUsersButton = document.getElementById("refresh-users-button");

// Auditoria
const auditTableBody = document.getElementById("audit-table-body");
const auditCount = document.getElementById("audit-count");
const auditLoading = document.getElementById("audit-loading");
const auditError = document.getElementById("audit-error");
const auditEmpty = document.getElementById("audit-empty");
const refreshAuditButton = document.getElementById("refresh-audit-button");
const auditExpandButton = document.getElementById("audit-expand-button");

let auditExpanded = false;

// Modal
const editUserModal = document.getElementById("edit-user-modal");
const editUserForm = document.getElementById("edit-user-form");
const editUserUid = document.getElementById("edit-user-uid");
const editUserName = document.getElementById("edit-user-name");
const editUserRole = document.getElementById("edit-user-role");
const editUserMessage = document.getElementById("edit-user-message");
const saveEditUserButton = document.getElementById("save-edit-user");

// Redistribuição
const redistributeForm = document.getElementById("redistribute-leads-form");
const redistributeFrom = document.getElementById("redistribute-from");
const redistributeTo = document.getElementById("redistribute-to");
const redistributeCount = document.getElementById("redistribute-leads-count");
const redistributeButton = document.getElementById("redistribute-leads-button");
const redistributeMessage = document.getElementById("redistribute-leads-message");

// ========================================
// CLOUD FUNCTIONS
// ========================================

const createUser = httpsCallable(functions, "createUser");
const listUsers = httpsCallable(functions, "listUsers");
const updateUser = httpsCallable(functions, "updateUser");
const toggleUserStatus = httpsCallable(functions, "toggleUserStatus");
const deleteUser = httpsCallable(functions, "deleteUser");
const listAuditLogs = httpsCallable(functions, "listAuditLogs");

const countAssignedLeads = httpsCallable(functions, "countAssignedLeads");
const redistributeLeads = httpsCallable(functions, "redistributeLeads");

// ========================================
// AUXILIARES
// ========================================

function formatDate(date) {
    if (!date) return "Não disponível";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Não disponível";
    }

    return parsedDate.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatRole(role) {
    if (role === "admin") return "Administrador";
    if (role === "attendant") return "Atendente";
    return role || "Não informado";
}

function translateStatus(status) {
    const statuses = {
        "Novo": "Novo",
        "Em atendimento": "Em atendimento",
        "Concluído": "Concluído",
        "Perdido": "Perdido"
    };

    return statuses[status] || status || "Não informado";
}

function getErrorCode(error) {
    return error.code?.replace("functions/", "") || "";
}

// ========================================
// MODAL DE EDIÇÃO
// ========================================

function openEditModal(user) {
    editUserUid.value = user.uid;
    editUserName.value = user.name;
    editUserRole.value = user.role;

    editUserMessage.textContent = "";
    editUserMessage.style.color = "";

    editUserModal.hidden = false;
}

function closeEditModal() {
    editUserModal.hidden = true;
    editUserForm.reset();
    editUserMessage.textContent = "";
}

document.getElementById("close-edit-modal").addEventListener("click", closeEditModal);
document.getElementById("cancel-edit-user").addEventListener("click", closeEditModal);

editUserModal.addEventListener("click", (event) => {
    if (event.target === editUserModal) {
        closeEditModal();
    }
});

// ========================================
// REDISTRIBUIÇÃO DE LEADS
// ========================================

function setRedistributionMessage(message, color = "") {
    if (!redistributeMessage) return;

    redistributeMessage.textContent = message;
    redistributeMessage.style.color = color;
}

function resetRedistributionSelects() {
    if (!redistributeFrom || !redistributeTo) return;

    redistributeFrom.innerHTML =
        '<option value="">Selecione o atendente</option>';

    redistributeTo.innerHTML =
        '<option value="">Selecione o novo responsável</option>';
}

async function loadRedistributionUsers() {
    if (!redistributeFrom || !redistributeTo || !redistributeButton) {
        return;
    }

    resetRedistributionSelects();

    redistributeButton.disabled = true;
    setRedistributionMessage("");

    try {
        const result = await listUsers();
        const users = result.data.users || [];

        const attendants = users.filter(
            user => user.role === "attendant"
        );

        attendants.forEach((user) => {
            const fromOption = document.createElement("option");
            fromOption.value = user.uid;
            fromOption.textContent = user.disabled
                ? `${user.name} (Desativado)`
                : user.name;

            redistributeFrom.appendChild(fromOption);

            if (!user.disabled) {
                const toOption = document.createElement("option");
                toOption.value = user.uid;
                toOption.textContent = user.name;

                redistributeTo.appendChild(toOption);
            }
        });

        if (attendants.length < 1) {
            setRedistributionMessage(
                "Não existem atendentes cadastrados."
            );
        }

    } catch (error) {
        console.error("Erro ao carregar atendentes:", error);

        setRedistributionMessage(
            "Não foi possível carregar os atendentes disponíveis.",
            "#c0392b"
        );

    } finally {
        redistributeButton.disabled = true;
    }
}

async function updateRedistributionCount() {
    if (
        !redistributeFrom ||
        !redistributeTo ||
        !redistributeCount ||
        !redistributeButton
    ) {
        return;
    }

    const sourceUid = redistributeFrom.value;
    const destinationUid = redistributeTo.value;

    redistributeButton.disabled = true;

    if (!sourceUid) {
        redistributeCount.textContent =
            "Selecione um atendente para consultar seus leads.";
        return;
    }

    if (sourceUid === destinationUid && destinationUid) {
        redistributeCount.textContent =
            "Escolha um responsável diferente do atendente atual.";
        return;
    }

    redistributeCount.textContent = "Consultando quantidade de leads...";
    setRedistributionMessage("");

    try {
        const result = await countAssignedLeads({
            sourceUid
        });

        const total = Number(result.data.total) || 0;

        redistributeCount.textContent =
            `${total} lead(s) atribuído(s) a este atendente.`;

        redistributeButton.disabled =
            total === 0 || !destinationUid || sourceUid === destinationUid;

    } catch (error) {
        console.error("Erro ao consultar leads:", error);

        redistributeCount.textContent =
            "Não foi possível consultar os leads deste atendente.";

        setRedistributionMessage(
            "Ocorreu um erro ao consultar os leads.",
            "#c0392b"
        );
    }
}

if (redistributeFrom) {
    redistributeFrom.addEventListener("change", () => {
        setRedistributionMessage("");
        updateRedistributionCount();
    });
}

if (redistributeTo) {
    redistributeTo.addEventListener("change", () => {
        setRedistributionMessage("");
        updateRedistributionCount();
    });
}

if (redistributeForm) {
    redistributeForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const sourceUid = redistributeFrom.value;
        const destinationUid = redistributeTo.value;

        if (!sourceUid || !destinationUid) {
            setRedistributionMessage(
                "Selecione os dois atendentes.",
                "#c0392b"
            );
            return;
        }

        if (sourceUid === destinationUid) {
            setRedistributionMessage(
                "O atendente de destino precisa ser diferente do atual.",
                "#c0392b"
            );
            return;
        }

        const sourceName =
            redistributeFrom.selectedOptions[0]?.textContent || "Atendente atual";

        const destinationName =
            redistributeTo.selectedOptions[0]?.textContent || "Novo responsável";

        const confirmed = confirm(
            `Confirma a transferência de todos os leads de ${sourceName} para ${destinationName}?\n\nEssa ação alterará o responsável por todos os leads atribuídos ao atendente atual.`
        );

        if (!confirmed) return;

        redistributeButton.disabled = true;
        redistributeButton.textContent = "Transferindo...";
        setRedistributionMessage("");

        try {
            const result = await redistributeLeads({
                sourceUid,
                destinationUid
            });

            const total = Number(result.data.transferredCount) || 0;

            setRedistributionMessage(
                `${total} lead(s) transferido(s) com sucesso para ${destinationName}.`,
                "#2e8b57"
            );

            await loadAuditLogs();
            await updateRedistributionCount();

        } catch (error) {
            console.error("Erro ao redistribuir leads:", error);

            const messages = {
                unauthenticated: "Você precisa estar autenticado.",
                "permission-denied": "Você não tem permissão para redistribuir leads.",
                "invalid-argument": "Os atendentes selecionados são inválidos.",
                "not-found": "Um dos atendentes não foi encontrado.",
                "failed-precondition": "Não foi possível realizar a transferência com os dados atuais."
            };

            setRedistributionMessage(
                messages[getErrorCode(error)] ||
                error.message ||
                "Não foi possível redistribuir os leads.",
                "#c0392b"
            );

        } finally {
            redistributeButton.disabled = false;
            redistributeButton.textContent = "Transferir leads";
        }
    });
}

// ========================================
// DETALHES DA AUDITORIA
// ========================================

function createAuditDetailsRow(log) {
    const detailsRow = document.createElement("tr");
    detailsRow.className = "audit-details-row";
    detailsRow.hidden = true;

    const details = log.details || {};
    const responsible = log.performedBy || {};

    function createDetailsCell(label) {
        const cell = document.createElement("td");

        cell.dataset.label = label;

        Object.assign(cell.style, {
            padding: "12px",
            verticalAlign: "top",
            background: "#f8fafc",
            boxSizing: "border-box",
            overflow: "visible",
            overflowWrap: "anywhere",
            wordBreak: "break-word"
        });

        return cell;
    }

    function createSection(title) {
        const section = document.createElement("div");

        Object.assign(section.style, {
            padding: "16px",
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            width: "100%",
            minWidth: "0",
            boxSizing: "border-box"
        });

        const heading = document.createElement("h4");
        heading.textContent = title;

        Object.assign(heading.style, {
            fontSize: "13px",
            fontWeight: "700",
            color: "#334155",
            margin: "0 0 14px",
            paddingBottom: "10px",
            borderBottom: "1px solid #e2e8f0"
        });

        const content = document.createElement("div");

        Object.assign(content.style, {
            display: "grid",
            gridTemplateColumns: "1fr",
            gap: "12px",
            minWidth: "0"
        });

        section.append(heading, content);

        return { section, content };
    }

    function addField(container, label, value) {
        if (value === undefined || value === null || value === "") {
            return;
        }

        const field = document.createElement("div");
        field.style.minWidth = "0";

        const fieldLabel = document.createElement("div");
        fieldLabel.textContent = label;

        Object.assign(fieldLabel.style, {
            fontSize: "10px",
            fontWeight: "700",
            color: "#64748b",
            marginBottom: "5px",
            textTransform: "uppercase",
            letterSpacing: "0.04em"
        });

        const fieldValue = document.createElement("div");
        fieldValue.textContent = String(value);

        Object.assign(fieldValue.style, {
            fontSize: "13px",
            fontWeight: "500",
            color: "#1e293b",
            overflowWrap: "anywhere",
            wordBreak: "break-word",
            lineHeight: "1.5"
        });

        field.append(fieldLabel, fieldValue);
        container.appendChild(field);
    }

    const isLeadAction = log.action?.startsWith("lead_");
    const isRedistribution = log.action === "leads_redistributed";

    const activityCell = createDetailsCell("Informações da atividade");
    const activityBlock = createSection("Informações da atividade");

    if (isRedistribution) {
        addField(activityBlock.content, "Atendente anterior", details.sourceName);
        addField(activityBlock.content, "Novo responsável", details.destinationName);
        addField(activityBlock.content, "Quantidade transferida", details.transferredCount);
    } else if (isLeadAction) {
        addField(activityBlock.content, "Nome do lead", details.leadName);
        addField(activityBlock.content, "E-mail do lead", details.leadEmail);

        if (details.previousStatus) {
            addField(
                activityBlock.content,
                "Status anterior",
                translateStatus(details.previousStatus)
            );
        }

        if (details.newStatus) {
            addField(
                activityBlock.content,
                "Novo status",
                translateStatus(details.newStatus)
            );
        }
    } else {
        addField(activityBlock.content, "Nome do usuário", details.targetName);
        addField(activityBlock.content, "E-mail do usuário", details.targetEmail);

        if (details.previousName) {
            addField(activityBlock.content, "Nome anterior", details.previousName);
        }

        if (details.previousRole) {
            addField(
                activityBlock.content,
                "Perfil anterior",
                formatRole(details.previousRole)
            );
        }

        if (details.newRole) {
            addField(
                activityBlock.content,
                "Novo perfil",
                formatRole(details.newRole)
            );
        }
    }

    activityCell.appendChild(activityBlock.section);

    const responsibleCell = createDetailsCell("Responsável pela ação");
    const responsibleBlock = createSection("Responsável pela ação");

    addField(responsibleBlock.content, "Nome", responsible.name || "Não identificado");
    addField(responsibleBlock.content, "E-mail", responsible.email || "Não informado");

    responsibleCell.appendChild(responsibleBlock.section);

    const technicalCell = createDetailsCell("Identificação técnica");
    const technicalBlock = createSection("Identificação técnica");

    addField(technicalBlock.content, "UID do responsável", responsible.uid);
    addField(
        technicalBlock.content,
        "ID do registro",
        details.leadId || details.targetUid
    );

    technicalCell.appendChild(technicalBlock.section);

    const dateCell = createDetailsCell("Registro da atividade");
    const dateBlock = createSection("Registro da atividade");

    addField(dateBlock.content, "Data e horário", formatDate(log.createdAt));

    dateCell.appendChild(dateBlock.section);

    detailsRow.append(
        activityCell,
        responsibleCell,
        technicalCell,
        dateCell
    );

    return detailsRow;
}

// ========================================
// VISIBILIDADE DO HISTÓRICO
// ========================================

function updateAuditVisibility() {
    const rows = auditTableBody.querySelectorAll("tr[data-audit-index]");

    rows.forEach((row) => {
        const index = Number(row.dataset.auditIndex);

        // Linhas de detalhes ficam sempre fechadas
        if (row.classList.contains("audit-details-row")) {
            row.hidden = true;

            const activityRow = row.previousElementSibling;
            const detailsButton = activityRow?.querySelector(".audit-details-button");

            if (detailsButton) {
                detailsButton.textContent = "Ver detalhes";
            }

            return;
        }

        // Mostra somente as 5 primeiras atividades quando recolhido
        row.hidden = !auditExpanded && index >= 5;
    });

    if (auditExpandButton) {
        auditExpandButton.textContent = auditExpanded
            ? "Mostrar menos"
            : "Ver todo o histórico";
    }
}

if (auditExpandButton) {
    auditExpandButton.addEventListener("click", () => {
        auditExpanded = !auditExpanded;
        updateAuditVisibility();
    });
}

// ========================================
// CARREGAR HISTÓRICO DE AUDITORIA
// ========================================

async function loadAuditLogs() {
    auditLoading.hidden = false;
    auditError.textContent = "";
    auditEmpty.hidden = true;
    auditTableBody.innerHTML = "";
    auditCount.textContent = "Carregando...";

    auditExpanded = false;

    if (auditExpandButton) {
        auditExpandButton.hidden = true;
        auditExpandButton.textContent = "Ver todo o histórico";
    }

    refreshAuditButton.disabled = true;
    refreshAuditButton.textContent = "Carregando...";

    try {
        const result = await listAuditLogs();
        const logs = result.data.logs || [];

        auditCount.textContent =
            `${result.data.total} atividade(s) registrada(s)`;

        if (logs.length === 0) {
            auditEmpty.hidden = false;
            return;
        }

        const actionNames = {
            user_created: "Usuário cadastrado",
            user_updated: "Usuário editado",
            user_disabled: "Usuário desativado",
            user_enabled: "Usuário reativado",
            user_deleted: "Usuário excluído",
            lead_created: "Lead criado",
            lead_updated: "Lead atualizado",
            lead_deleted: "Lead excluído",
            leads_redistributed: "Leads redistribuídos"
        };

        logs.forEach((log, index) => {
            const row = document.createElement("tr");

            const actionCell = document.createElement("td");
            actionCell.textContent =
                actionNames[log.action] || log.action || "Não informada";
            actionCell.dataset.label = "Atividade";

            const responsibleCell = document.createElement("td");
            responsibleCell.textContent =
                log.performedBy?.name || "Não identificado";
            responsibleCell.dataset.label = "Responsável";

            const detailsCell = document.createElement("td");
            detailsCell.dataset.label = "Detalhes";

            const details = log.details || {};

            let description =
                details.targetName ||
                details.leadName ||
                details.name ||
                "Atividade registrada";

            switch (log.action) {
                case "user_created":
                    description =
                        `${description} (${details.targetEmail || "Sem e-mail"})`;
                    break;

                case "user_updated": {
                    const changes = [];

                    if (
                        details.previousName &&
                        details.previousName !== details.targetName
                    ) {
                        changes.push(
                            `Nome: ${details.previousName} → ${details.targetName}`
                        );
                    }

                    if (
                        details.previousRole &&
                        details.newRole &&
                        details.previousRole !== details.newRole
                    ) {
                        changes.push(
                            `Perfil: ${formatRole(details.previousRole)} → ${formatRole(details.newRole)}`
                        );
                    }

                    description = changes.length > 0
                        ? changes.join(" | ")
                        : `Dados de ${description} atualizados`;

                    break;
                }

                case "user_disabled":
                    description = `${description} foi desativado`;
                    break;

                case "user_enabled":
                    description = `${description} foi reativado`;
                    break;

                case "user_deleted":
                    description =
                        `${description} (${details.targetEmail || "Sem e-mail"}) foi excluído`;
                    break;

                case "lead_created":
                    description = `Novo lead registrado: ${description}`;
                    break;

                case "lead_updated":
                    description = `Lead atualizado: ${description}`;
                    break;

                case "lead_deleted":
                    description = `Lead excluído: ${description}`;
                    break;

                case "leads_redistributed":
                    description =
                        `${details.transferredCount || 0} lead(s) transferido(s) de ${details.sourceName || "atendente"} para ${details.destinationName || "outro atendente"}`;
                    break;
            }

            detailsCell.textContent = description + " ";

            const detailsButton = document.createElement("button");

            detailsButton.type = "button";
            detailsButton.className = "audit-details-button";
            detailsButton.textContent = "Ver detalhes";

            Object.assign(detailsButton.style, {
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "7px 12px",
                marginTop: "8px",
                border: "1px solid #cbd5e1",
                borderRadius: "7px",
                background: "#ffffff",
                color: "#334155",
                fontSize: "12px",
                fontWeight: "600",
                cursor: "pointer",
                transition: "all 0.2s ease",
                whiteSpace: "nowrap"
            });

            detailsButton.addEventListener("mouseenter", () => {
                detailsButton.style.background = "#f1f5f9";
                detailsButton.style.borderColor = "#94a3b8";
            });

            detailsButton.addEventListener("mouseleave", () => {
                detailsButton.style.background = "#ffffff";
                detailsButton.style.borderColor = "#cbd5e1";
            });

            const detailsRow = createAuditDetailsRow(log);

            detailsButton.addEventListener("click", () => {
                const isOpen = !detailsRow.hidden;

                detailsRow.hidden = isOpen;

                detailsButton.textContent = isOpen
                    ? "Ver detalhes"
                    : "Ocultar detalhes";
            });

            detailsCell.appendChild(detailsButton);

            const dateCell = document.createElement("td");
            dateCell.textContent = formatDate(log.createdAt);
            dateCell.dataset.label = "Data e horário";

            row.append(
                actionCell,
                responsibleCell,
                detailsCell,
                dateCell
            );

            row.dataset.auditIndex = index;
            detailsRow.dataset.auditIndex = index;

            auditTableBody.append(row, detailsRow);
        });

        if (auditExpandButton && logs.length > 5) {
            auditExpandButton.hidden = false;
            updateAuditVisibility();
        }

    } catch (error) {
        console.error("Erro ao carregar auditoria:", error);

        auditError.textContent =
            "Não foi possível carregar o histórico de atividades.";

        auditCount.textContent = "Erro ao carregar histórico.";

    } finally {
        auditLoading.hidden = true;
        refreshAuditButton.disabled = false;
        refreshAuditButton.textContent = "Atualizar histórico";
    }
}

// ========================================
// EXCLUIR USUÁRIO
// ========================================

async function removeUser(user) {
    const confirmed = confirm(
        `ATENÇÃO!\n\nDeseja realmente excluir o usuário ${user.name}?\n\nEssa ação é permanente e não poderá ser desfeita.`
    );

    if (!confirmed) return;

    try {
        await deleteUser({ uid: user.uid });

        alert("Usuário excluído com sucesso!");

        await loadUsers();
        await loadRedistributionUsers();
        await loadAuditLogs();

    } catch (error) {
        console.error("Erro ao excluir usuário:", error);

        const messages = {
            unauthenticated: "Você precisa estar autenticado.",
            "permission-denied": "Você não tem permissão para excluir este usuário.",
            "not-found": "Usuário não encontrado."
        };

        alert(
            messages[getErrorCode(error)] ||
            "Não foi possível excluir o usuário."
        );
    }
}

// ========================================
// ATIVAR / DESATIVAR USUÁRIO
// ========================================

async function changeUserStatus(user) {
    const action = user.disabled ? "reativar" : "desativar";

    const confirmed = confirm(
        `Tem certeza que deseja ${action} o usuário ${user.name}?`
    );

    if (!confirmed) return;

    try {
        await toggleUserStatus({
            uid: user.uid,
            disabled: !user.disabled
        });

        alert(`Usuário ${action}do com sucesso!`);

        await loadUsers();
        await loadRedistributionUsers();
        await loadAuditLogs();

    } catch (error) {
        console.error("Erro ao alterar status:", error);

        const messages = {
            unauthenticated: "Você precisa estar autenticado.",
            "permission-denied": "Você não tem permissão para essa ação.",
            "not-found": "Usuário não encontrado.",
            "invalid-argument": "Dados inválidos."
        };

        alert(
            messages[getErrorCode(error)] ||
            "Não foi possível alterar o status do usuário."
        );
    }
}

// ========================================
// CARREGAR USUÁRIOS
// ========================================

async function loadUsers() {
    usersLoading.hidden = false;
    usersError.textContent = "";
    usersEmpty.hidden = true;
    usersTableBody.innerHTML = "";

    usersCount.textContent = "Carregando...";

    refreshUsersButton.disabled = true;
    refreshUsersButton.textContent = "Carregando...";

    try {
        const result = await listUsers();
        const users = result.data.users || [];

        usersCount.textContent =
            `${result.data.total} usuário(s) cadastrado(s)`;

        if (users.length === 0) {
            usersEmpty.hidden = false;
            return;
        }

        users.forEach((user) => {
            const row = document.createElement("tr");

            const nameCell = document.createElement("td");
            nameCell.textContent = user.name;
            nameCell.dataset.label = "Nome";

            const emailCell = document.createElement("td");
            emailCell.textContent = user.email;
            emailCell.dataset.label = "E-mail";

            const roleCell = document.createElement("td");
            roleCell.dataset.label = "Perfil";

            const roleBadge = document.createElement("span");

            roleBadge.className =
                user.role === "admin"
                    ? "user-role-badge admin"
                    : "user-role-badge attendant";

            roleBadge.textContent = formatRole(user.role);
            roleCell.appendChild(roleBadge);

            const statusCell = document.createElement("td");
            statusCell.dataset.label = "Status";

            const statusBadge = document.createElement("span");

            statusBadge.className = user.disabled
                ? "user-status-badge inactive"
                : "user-status-badge active";

            statusBadge.textContent = user.disabled
                ? "Desativado"
                : "Ativo";

            statusCell.appendChild(statusBadge);

            const createdCell = document.createElement("td");
            createdCell.textContent = formatDate(user.createdAt);
            createdCell.dataset.label = "Cadastrado em";

            const lastAccessCell = document.createElement("td");
            lastAccessCell.textContent = formatDate(user.lastSignInAt);
            lastAccessCell.dataset.label = "Último acesso";

            const actionsCell = document.createElement("td");
            actionsCell.dataset.label = "Ações";

            const editButton = document.createElement("button");

            editButton.type = "button";
            editButton.className = "user-edit-button";
            editButton.textContent = "Editar";

            editButton.addEventListener("click", () => {
                openEditModal(user);
            });

            actionsCell.appendChild(editButton);

            if (user.uid !== "Vd8Wyojs3fp8msBhrVEfTwA71vpt") {
                const statusButton = document.createElement("button");

                statusButton.type = "button";

                statusButton.className = user.disabled
                    ? "user-enable-button"
                    : "user-disable-button";

                statusButton.textContent = user.disabled
                    ? "Reativar"
                    : "Desativar";

                statusButton.addEventListener("click", () => {
                    changeUserStatus(user);
                });

                actionsCell.appendChild(statusButton);

                const deleteButton = document.createElement("button");

                deleteButton.type = "button";
                deleteButton.className = "user-delete-button";
                deleteButton.textContent = "Excluir";

                deleteButton.addEventListener("click", () => {
                    removeUser(user);
                });

                actionsCell.appendChild(deleteButton);
            }

            row.append(
                nameCell,
                emailCell,
                roleCell,
                statusCell,
                createdCell,
                lastAccessCell,
                actionsCell
            );

            usersTableBody.appendChild(row);
        });

    } catch (error) {
        console.error("Erro ao carregar usuários:", error);

        const messages = {
            unauthenticated: "Faça login para visualizar os usuários.",
            "permission-denied": "Você não tem permissão para visualizar os usuários."
        };

        usersError.textContent =
            messages[getErrorCode(error)] ||
            "Não foi possível carregar os usuários.";

        usersCount.textContent = "Erro ao carregar usuários.";

    } finally {
        usersLoading.hidden = true;
        refreshUsersButton.disabled = false;
        refreshUsersButton.textContent = "Atualizar lista";
    }
}

// ========================================
// SALVAR EDIÇÃO
// ========================================

editUserForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const uid = editUserUid.value;
    const name = editUserName.value.trim();
    const role = editUserRole.value;

    editUserMessage.textContent = "";

    saveEditUserButton.disabled = true;
    saveEditUserButton.textContent = "Salvando...";

    try {
        await updateUser({
            uid,
            name,
            role
        });

        editUserMessage.textContent =
            "Usuário atualizado com sucesso!";

        editUserMessage.style.color = "#2e8b57";

        await loadUsers();
        await loadRedistributionUsers();
        await loadAuditLogs();

        setTimeout(() => {
            closeEditModal();
        }, 700);

    } catch (error) {
        console.error("Erro ao editar usuário:", error);

        const messages = {
            unauthenticated: "Você precisa estar autenticado.",
            "permission-denied": "Você não tem permissão para realizar essa alteração.",
            "invalid-argument": "Verifique os dados informados.",
            "not-found": "Usuário não encontrado."
        };

        editUserMessage.textContent =
            messages[getErrorCode(error)] ||
            "Não foi possível atualizar o usuário.";

        editUserMessage.style.color = "#c0392b";

    } finally {
        saveEditUserButton.disabled = false;
        saveEditUserButton.textContent = "Salvar alterações";
    }
});

// ========================================
// CADASTRAR USUÁRIO
// ========================================

userForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("user-name").value.trim();
    const email = document.getElementById("user-email").value.trim();
    const password = document.getElementById("user-password").value;
    const role = document.getElementById("user-role").value;

    userMessage.textContent = "";
    userMessage.style.color = "";

    createUserButton.disabled = true;
    createUserButton.textContent = "Cadastrando...";

    try {
        const result = await createUser({
            name,
            email,
            password,
            role
        });

        console.log("Usuário criado:", result.data);

        userMessage.textContent =
            `Usuário ${result.data.name} cadastrado com sucesso!`;

        userMessage.style.color = "#2e8b57";

        userForm.reset();

        await loadUsers();
        await loadRedistributionUsers();
        await loadAuditLogs();

    } catch (error) {
        console.error("Erro ao cadastrar usuário:", error);

        const messages = {
            unauthenticated: "Você precisa estar autenticado.",
            "permission-denied": "Você não tem permissão para cadastrar usuários.",
            "invalid-argument": "Verifique os dados informados.",
            "already-exists": "Este e-mail já está cadastrado."
        };

        userMessage.textContent =
            messages[getErrorCode(error)] ||
            "Não foi possível cadastrar o usuário.";

        userMessage.style.color = "#c0392b";

    } finally {
        createUserButton.disabled = false;
        createUserButton.textContent = "Cadastrar usuário";
    }
});

// ========================================
// ATUALIZAR LISTAS
// ========================================

refreshUsersButton.addEventListener("click", async () => {
    await loadUsers();
    await loadRedistributionUsers();
});

refreshAuditButton.addEventListener("click", loadAuditLogs);

// ========================================
// INICIALIZAÇÃO
// ========================================

loadUsers();
loadAuditLogs();
loadRedistributionUsers();
