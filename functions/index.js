const { setGlobalOptions } = require("firebase-functions");

const {
    onDocumentCreated,
    onDocumentUpdated,
    onDocumentDeleted
} = require("firebase-functions/v2/firestore");

const { onCall, HttpsError } = require("firebase-functions/v2/https");

const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const {
    getFirestore,
    FieldValue
} = require("firebase-admin/firestore");

// ========================================
// INICIALIZAÇÃO
// ========================================

initializeApp();

const adminAuth = getAuth();
const db = getFirestore();

setGlobalOptions({ maxInstances: 10 });

// ========================================
// ADMINISTRADORES PRINCIPAIS
// ========================================

const ROOT_ADMIN_UIDS = new Set([
    "Vd8Wyojs3fp8msBhrVEfTwA71vpt", // Administrador local
    "LkpNHdWiiPSSW3Hl8TBiiMCu2jK2"  // Administrador de produção
]);

function isRootAdmin(uid) {
    return ROOT_ADMIN_UIDS.has(uid);
}

const VALID_STATUSES = [
    "Novo",
    "Em atendimento",
    "Concluído",
    "Perdido"
];

// ========================================
// FUNÇÕES AUXILIARES DE PERMISSÃO
// ========================================

async function getAuthenticatedUser(request) {
    if (!request.auth) {
        throw new HttpsError(
            "unauthenticated",
            "Você precisa estar autenticado."
        );
    }

    try {
        const user = await adminAuth.getUser(request.auth.uid);

        if (user.disabled) {
            throw new HttpsError(
                "permission-denied",
                "Esta conta está desativada."
            );
        }

        const role = isRootAdmin(user.uid)
            ? "admin"
            : user.customClaims?.role;

        if (!["admin", "attendant"].includes(role)) {
            throw new HttpsError(
                "permission-denied",
                "Você não tem permissão para realizar esta operação."
            );
        }

        return {
            uid: user.uid,
            name: user.displayName || "Usuário sem nome",
            email: user.email || "Sem e-mail",
            role
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao validar usuário:", error);

        throw new HttpsError(
            "unauthenticated",
            "Não foi possível validar sua conta."
        );
    }
}

async function verifyAdmin(request) {
    const actor = await getAuthenticatedUser(request);

    if (actor.role !== "admin") {
        throw new HttpsError(
            "permission-denied",
            "Apenas administradores podem realizar esta operação."
        );
    }

    return actor;
}

function verifyRootAdmin(actor) {
    if (!isRootAdmin(actor.uid)) {
        throw new HttpsError(
            "permission-denied",
            "Somente o administrador principal pode realizar esta operação."
        );
    }
}

// ========================================
// AUDITORIA AUTOMÁTICA DO FORMULÁRIO PÚBLICO
// ========================================

exports.auditLeadCreated = onDocumentCreated(
    "leads/{leadId}",
    async (event) => {
        const lead = event.data.data();

        if (lead.auditHandledByFunction === true) return;

        await db.collection("auditLogs").add({
            action: "lead_created",
            performedBy: {
                uid: null,
                name: "Visitante",
                email: "Formulário público"
            },
            details: {
                leadId: event.params.leadId,
                leadName: lead.name || "Sem nome",
                leadEmail: lead.email || "Sem e-mail",
                status: lead.status || "Novo"
            },
            createdAt: FieldValue.serverTimestamp()
        });

        console.log("Auditoria: lead público recebido", event.params.leadId);
    }
);

// ========================================
// AUDITORIA DE ALTERAÇÕES EXTERNAS
// ========================================

exports.auditLeadUpdated = onDocumentUpdated(
    "leads/{leadId}",
    async (event) => {
        const before = event.data.before.data();
        const after = event.data.after.data();

        if (
            before.auditHandledByFunction === true ||
            after.auditHandledByFunction === true
        ) return;

        const changes = {};

        for (const key of Object.keys(after)) {
            if (key === "auditHandledByFunction") continue;

            if (
                JSON.stringify(before[key]) !==
                JSON.stringify(after[key])
            ) {
                changes[key] = {
                    anterior: before[key] ?? null,
                    novo: after[key] ?? null
                };
            }
        }

        if (Object.keys(changes).length === 0) return;

        await db.collection("auditLogs").add({
            action: "lead_updated",
            performedBy: {
                uid: null,
                name: "Sistema",
                email: "Alteração externa"
            },
            details: {
                leadId: event.params.leadId,
                leadName: after.name || before.name || "Sem nome",
                changes
            },
            createdAt: FieldValue.serverTimestamp()
        });
    }
);

// ========================================
// AUDITORIA DE EXCLUSÕES EXTERNAS
// ========================================

exports.auditLeadDeleted = onDocumentDeleted(
    "leads/{leadId}",
    async (event) => {
        const lead = event.data.data();

        if (lead.auditHandledByFunction === true) return;

        await db.collection("auditLogs").add({
            action: "lead_deleted",
            performedBy: {
                uid: null,
                name: "Sistema",
                email: "Exclusão externa"
            },
            details: {
                leadId: event.params.leadId,
                leadName: lead.name || "Sem nome",
                leadEmail: lead.email || "Sem e-mail",
                previousStatus: lead.status || "Não informado"
            },
            createdAt: FieldValue.serverTimestamp()
        });
    }
);

// ========================================
// REGISTRAR AUDITORIA DE USUÁRIOS
// ========================================

async function registerAudit(request, action, details = {}) {
    try {
        const actor = await adminAuth.getUser(request.auth.uid);

        await db.collection("auditLogs").add({
            action,
            performedBy: {
                uid: actor.uid,
                name: actor.displayName || "Usuário sem nome",
                email: actor.email || "Sem e-mail"
            },
            details,
            createdAt: FieldValue.serverTimestamp()
        });

        return true;

    } catch (error) {
        console.error("Erro ao registrar auditoria:", error);
        return false;
    }
}

// ========================================
// LISTAR HISTÓRICO DE AUDITORIA
// ========================================

exports.listAuditLogs = onCall(async (request) => {
    await verifyAdmin(request);

    try {
        const result = await db
            .collection("auditLogs")
            .orderBy("createdAt", "desc")
            .limit(100)
            .get();

        const logs = result.docs.map((document) => {
            const data = document.data();

            return {
                id: document.id,
                action: data.action,
                performedBy: data.performedBy,
                details: data.details,
                createdAt: data.createdAt
                    ? data.createdAt.toDate().toISOString()
                    : null
            };
        });

        return { logs, total: logs.length };

    } catch (error) {
        console.error("Erro ao listar auditoria:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível carregar o histórico."
        );
    }
});

// ========================================
// CRIAR USUÁRIO
// ========================================

exports.createUser = onCall(async (request) => {
    const actor = await verifyAdmin(request);

    const { name, email, password, role } = request.data || {};

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100
    ) {
        throw new HttpsError("invalid-argument", "Informe um nome válido.");
    }

    if (
        typeof email !== "string" ||
        !email.trim() ||
        email.trim().length > 254
    ) {
        throw new HttpsError("invalid-argument", "Informe um e-mail válido.");
    }

    if (typeof password !== "string" || password.length < 8) {
        throw new HttpsError(
            "invalid-argument",
            "A senha precisa ter pelo menos 8 caracteres."
        );
    }

    if (!["admin", "attendant"].includes(role)) {
        throw new HttpsError("invalid-argument", "Perfil inválido.");
    }

    if (role === "admin") {
        verifyRootAdmin(actor);
    }

    let newUser = null;

    try {
        newUser = await adminAuth.createUser({
            displayName: name.trim(),
            email: email.trim().toLowerCase(),
            password
        });

        await adminAuth.setCustomUserClaims(newUser.uid, { role });

        await registerAudit(request, "user_created", {
            targetUid: newUser.uid,
            targetName: newUser.displayName,
            targetEmail: newUser.email,
            role
        });

        return {
            uid: newUser.uid,
            name: newUser.displayName,
            email: newUser.email,
            role
        };

    } catch (error) {
        if (newUser) {
            try {
                await adminAuth.deleteUser(newUser.uid);
            } catch (cleanupError) {
                console.error("Erro ao remover usuário após falha:", cleanupError);
            }
        }

        if (error instanceof HttpsError) throw error;

        if (error.code === "auth/email-already-exists") {
            throw new HttpsError(
                "already-exists",
                "Este e-mail já está cadastrado."
            );
        }

        console.error("Erro ao criar usuário:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível criar o usuário."
        );
    }
});

// ========================================
// LISTAR USUÁRIOS
// ========================================

exports.listUsers = onCall(async (request) => {
    await verifyAdmin(request);

    try {
        const users = [];
        let pageToken;

        do {
            const result = await adminAuth.listUsers(1000, pageToken);

            result.users.forEach((user) => {
                const role = isRootAdmin(user.uid)
                    ? "admin"
                    : user.customClaims?.role || "sem_perfil";

                users.push({
                    uid: user.uid,
                    name: user.displayName || "Sem nome",
                    email: user.email || "Sem e-mail",
                    role,
                    createdAt: user.metadata.creationTime || null,
                    lastSignInAt: user.metadata.lastSignInTime || null,
                    disabled: user.disabled
                });
            });

            pageToken = result.pageToken;

        } while (pageToken);

        users.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

        return { users, total: users.length };

    } catch (error) {
        console.error("Erro ao listar usuários:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível carregar os usuários."
        );
    }
});

// ========================================
// LISTAR ATENDENTES DISPONÍVEIS PARA LEADS
// ========================================

exports.listAssignableUsers = onCall(async (request) => {
    await verifyAdmin(request);

    try {
        const users = [];
        let pageToken;

        do {
            const result = await adminAuth.listUsers(1000, pageToken);

            result.users.forEach((user) => {
                const role = isRootAdmin(user.uid)
                    ? "admin"
                    : user.customClaims?.role;

                if (role === "attendant" && !user.disabled) {
                    users.push({
                        uid: user.uid,
                        name: user.displayName || "Atendente sem nome",
                        email: user.email || "Sem e-mail"
                    });
                }
            });

            pageToken = result.pageToken;

        } while (pageToken);

        users.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

        return { users, total: users.length };

    } catch (error) {
        console.error("Erro ao listar atendentes:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível carregar os atendentes."
        );
    }
});

// ========================================
// VALIDAR ATENDENTE PARA REDISTRIBUIÇÃO
// ========================================

async function getAttendantForRedistribution(uid) {
    let user;

    try {
        user = await adminAuth.getUser(uid);
    } catch (error) {
        if (error.code === "auth/user-not-found") {
            throw new HttpsError(
                "not-found",
                "Um dos atendentes selecionados não foi encontrado."
            );
        }

        throw error;
    }

    const role = isRootAdmin(user.uid)
        ? "admin"
        : user.customClaims?.role;

    if (role !== "attendant") {
        throw new HttpsError(
            "failed-precondition",
            "O usuário selecionado não possui perfil válido de atendente."
        );
    }

    return user;
}

// ========================================
// CONTAR LEADS PARA REDISTRIBUIÇÃO
// ========================================

exports.countAssignedLeads = onCall(async (request) => {
    await verifyAdmin(request);

    const { sourceUid } = request.data || {};

    if (
        typeof sourceUid !== "string" ||
        !sourceUid.trim()
    ) {
        throw new HttpsError(
            "invalid-argument",
            "Selecione o atendente de origem."
        );
    }

    try {
        await getAttendantForRedistribution(sourceUid);

        const result = await db
            .collection("leads")
            .where("assignedTo.uid", "==", sourceUid)
            .count()
            .get();

        return {
            total: result.data().count
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao consultar leads do atendente:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível consultar os leads do atendente."
        );
    }
});

// ========================================
// REDISTRIBUIÇÃO DE LEADS
// ========================================

exports.redistributeLeads = onCall(async (request) => {
    const actor = await verifyAdmin(request);

    const { sourceUid, destinationUid } = request.data || {};

    if (
        typeof sourceUid !== "string" ||
        !sourceUid.trim() ||
        typeof destinationUid !== "string" ||
        !destinationUid.trim()
    ) {
        throw new HttpsError(
            "invalid-argument",
            "Selecione os dois atendentes."
        );
    }

    if (sourceUid === destinationUid) {
        throw new HttpsError(
            "invalid-argument",
            "O atendente de origem e o de destino precisam ser diferentes."
        );
    }

    try {
        const [sourceUser, destinationUser] = await Promise.all([
            getAttendantForRedistribution(sourceUid),
            getAttendantForRedistribution(destinationUid)
        ]);

        if (destinationUser.disabled) {
            throw new HttpsError(
                "failed-precondition",
                "O atendente de destino está desativado."
            );
        }

        const destination = {
            uid: destinationUser.uid,
            name: destinationUser.displayName || "Atendente sem nome",
            email: destinationUser.email || "Sem e-mail"
        };

        const source = {
            uid: sourceUser.uid,
            name: sourceUser.displayName || "Atendente sem nome",
            email: sourceUser.email || "Sem e-mail"
        };

        const leadsSnapshot = await db
            .collection("leads")
            .where("assignedTo.uid", "==", sourceUid)
            .get();

        if (leadsSnapshot.empty) {
            return {
                success: true,
                transferred: 0,
                message: "O atendente não possui leads para transferir."
            };
        }

        const documents = leadsSnapshot.docs;
        const batchSize = 450;

        for (let i = 0; i < documents.length; i += batchSize) {
            const batch = db.batch();
            const chunk = documents.slice(i, i + batchSize);

            chunk.forEach((document) => {
                batch.update(document.ref, {
                    assignedTo: destination,
                    auditHandledByFunction: true
                });
            });

            await batch.commit();
        }

        for (let i = 0; i < documents.length; i += batchSize) {
            const batch = db.batch();
            const chunk = documents.slice(i, i + batchSize);

            chunk.forEach((document) => {
                batch.update(document.ref, {
                    auditHandledByFunction: false
                });
            });

            await batch.commit();
        }

        await db.collection("auditLogs").add({
            action: "leads_redistributed",
            performedBy: actor,
            details: {
                sourceUid: source.uid,
                sourceName: source.name,
                sourceEmail: source.email,
                destinationUid: destination.uid,
                destinationName: destination.name,
                destinationEmail: destination.email,
                transferredCount: documents.length
            },
            createdAt: FieldValue.serverTimestamp()
        });

        console.log(
            `${documents.length} lead(s) transferido(s) de ${source.name} para ${destination.name}.`
        );

        return {
            success: true,
            transferred: documents.length,
            source,
            destination,
            message: `${documents.length} lead(s) transferido(s) com sucesso.`
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao redistribuir leads:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível redistribuir os leads."
        );
    }
});

// ========================================
// EDITAR USUÁRIO
// ========================================

exports.updateUser = onCall(async (request) => {
    const actor = await verifyAdmin(request);

    const { uid, name, role } = request.data || {};

    if (typeof uid !== "string" || !uid.trim()) {
        throw new HttpsError("invalid-argument", "Usuário inválido.");
    }

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100
    ) {
        throw new HttpsError("invalid-argument", "Informe um nome válido.");
    }

    if (!["admin", "attendant"].includes(role)) {
        throw new HttpsError("invalid-argument", "Perfil inválido.");
    }

    try {
        const targetUser = await adminAuth.getUser(uid);

        const targetIsAdmin = isRootAdmin(uid) ||
            targetUser.customClaims?.role === "admin";

        // Administradores comuns não podem alterar contas administrativas.
        if (targetIsAdmin) {
            verifyRootAdmin(actor);
        }

        // Somente o administrador principal pode conceder perfil admin.
        if (role === "admin") {
            verifyRootAdmin(actor);
        }

        // Administradores principais nunca podem perder seu perfil.
        if (isRootAdmin(uid) && role !== "admin") {
            throw new HttpsError(
                "permission-denied",
                "Não é permitido remover as permissões do administrador principal."
            );
        }

        // Nenhum administrador pode alterar o próprio perfil,
        // exceto o nome da conta principal.
        if (request.auth.uid === uid && !isRootAdmin(uid)) {
            throw new HttpsError(
                "permission-denied",
                "Você não pode alterar o perfil da própria conta."
            );
        }

        await adminAuth.updateUser(uid, {
            displayName: name.trim()
        });

        const existingClaims = targetUser.customClaims || {};

        await adminAuth.setCustomUserClaims(uid, {
            ...existingClaims,
            role
        });

        await registerAudit(request, "user_updated", {
            targetUid: uid,
            targetName: name.trim(),
            previousName: targetUser.displayName || "Sem nome",
            previousRole: targetIsAdmin
                ? "admin"
                : existingClaims.role || "sem_perfil",
            newRole: role
        });

        return {
            success: true,
            uid,
            name: name.trim(),
            role
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao atualizar usuário:", error);

        if (error.code === "auth/user-not-found") {
            throw new HttpsError("not-found", "Usuário não encontrado.");
        }

        throw new HttpsError(
            "internal",
            "Não foi possível atualizar o usuário."
        );
    }
});

// ========================================
// ATIVAR / DESATIVAR USUÁRIO
// ========================================

exports.toggleUserStatus = onCall(async (request) => {
    const actor = await verifyAdmin(request);

    const { uid, disabled } = request.data || {};

    if (typeof uid !== "string" || !uid.trim()) {
        throw new HttpsError("invalid-argument", "Usuário inválido.");
    }

    if (typeof disabled !== "boolean") {
        throw new HttpsError("invalid-argument", "Status inválido.");
    }

    if (isRootAdmin(uid)) {
        throw new HttpsError(
            "permission-denied",
            "O administrador principal não pode ser desativado."
        );
    }

    if (request.auth.uid === uid && disabled) {
        throw new HttpsError(
            "permission-denied",
            "Você não pode desativar sua própria conta."
        );
    }

    try {
        const user = await adminAuth.getUser(uid);

        // Somente o administrador principal pode gerenciar outros admins.
        if (user.customClaims?.role === "admin") {
            verifyRootAdmin(actor);
        }

        await adminAuth.updateUser(uid, { disabled });

        await registerAudit(
            request,
            disabled ? "user_disabled" : "user_enabled",
            {
                targetUid: uid,
                targetName: user.displayName || user.email || uid,
                disabled
            }
        );

        return { success: true, uid, disabled };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao alterar status:", error);

        if (error.code === "auth/user-not-found") {
            throw new HttpsError("not-found", "Usuário não encontrado.");
        }

        throw new HttpsError(
            "internal",
            "Não foi possível alterar o status do usuário."
        );
    }
});

// ========================================
// EXCLUIR USUÁRIO
// ========================================

exports.deleteUser = onCall(async (request) => {
    const actor = await verifyAdmin(request);

    const { uid } = request.data || {};

    if (typeof uid !== "string" || !uid.trim()) {
        throw new HttpsError(
            "invalid-argument",
            "Identificador do usuário inválido."
        );
    }

    if (isRootAdmin(uid)) {
        throw new HttpsError(
            "permission-denied",
            "O administrador principal não pode ser excluído."
        );
    }

    if (request.auth.uid === uid) {
        throw new HttpsError(
            "permission-denied",
            "Você não pode excluir sua própria conta."
        );
    }

    try {
        const targetUser = await adminAuth.getUser(uid);

        // Somente o administrador principal pode excluir outros admins.
        if (targetUser.customClaims?.role === "admin") {
            verifyRootAdmin(actor);
        }

        // Impede exclusão de contas que ainda possuem leads.
        const assignedLeads = await db
            .collection("leads")
            .where("assignedTo.uid", "==", uid)
            .count()
            .get();

        const assignedCount = assignedLeads.data().count;

        if (assignedCount > 0) {
            throw new HttpsError(
                "failed-precondition",
                `Este usuário ainda possui ${assignedCount} lead(s) atribuído(s). Redistribua os leads antes de excluir a conta.`
            );
        }

        await adminAuth.deleteUser(uid);

        await registerAudit(request, "user_deleted", {
            targetUid: uid,
            targetName: targetUser.displayName || "Sem nome",
            targetEmail: targetUser.email || "Sem e-mail"
        });

        return {
            success: true,
            uid,
            message: "Usuário excluído com sucesso."
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao excluir usuário:", error);

        if (error.code === "auth/user-not-found") {
            throw new HttpsError("not-found", "Usuário não encontrado.");
        }

        throw new HttpsError(
            "internal",
            "Não foi possível excluir o usuário."
        );
    }
});

// ========================================
// LISTAR LEADS CONFORME O PERFIL
// ========================================

exports.listLeads = onCall(async (request) => {
    const actor = await getAuthenticatedUser(request);

    try {
        let query = db.collection("leads");

        if (actor.role === "attendant") {
            query = query.where("assignedTo.uid", "==", actor.uid);
        }

        const result = await query.get();

        const leads = result.docs.map((document) => ({
            id: document.id,
            ...document.data()
        }));

        return {
            leads,
            total: leads.length
        };

    } catch (error) {
        console.error("Erro ao listar leads:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível carregar os leads."
        );
    }
});

// ========================================
// CADASTRAR LEAD PELO CRM
// ========================================

exports.createLead = onCall(async (request) => {
    const actor = await getAuthenticatedUser(request);

    const { name, email, subject, status } = request.data || {};

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100
    ) {
        throw new HttpsError("invalid-argument", "Informe um nome válido.");
    }

    if (
        typeof email !== "string" ||
        !email.trim() ||
        email.trim().length > 254
    ) {
        throw new HttpsError("invalid-argument", "Informe um e-mail válido.");
    }

    if (
        typeof subject !== "string" ||
        subject.trim().length > 100
    ) {
        throw new HttpsError("invalid-argument", "Informe um assunto válido.");
    }

    if (!VALID_STATUSES.includes(status)) {
        throw new HttpsError("invalid-argument", "Status inválido.");
    }

    try {
        const assignedTo = actor.role === "attendant"
            ? {
                uid: actor.uid,
                name: actor.name,
                email: actor.email
            }
            : null;

        const lead = {
            name: name.trim(),
            email: email.trim(),
            subject: subject.trim(),
            date: new Date().toLocaleDateString("pt-BR"),
            status,
            assignedTo,
            auditHandledByFunction: true
        };

        const leadReference = await db.collection("leads").add(lead);

        await db.collection("auditLogs").add({
            action: "lead_created",
            performedBy: actor,
            details: {
                leadId: leadReference.id,
                leadName: lead.name,
                leadEmail: lead.email,
                status: lead.status,
                assignedTo
            },
            createdAt: FieldValue.serverTimestamp()
        });

        return {
            success: true,
            id: leadReference.id,
            lead
        };

    } catch (error) {
        console.error("Erro ao cadastrar lead:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível cadastrar o lead."
        );
    }
});

// ========================================
// EDITAR LEAD PELO CRM
// ========================================

exports.updateLead = onCall(async (request) => {
    const actor = await getAuthenticatedUser(request);

    const data = request.data || {};
    const { id, status } = data;

    if (typeof id !== "string" || !id.trim()) {
        throw new HttpsError("invalid-argument", "Lead inválido.");
    }

    if (!VALID_STATUSES.includes(status)) {
        throw new HttpsError("invalid-argument", "Status inválido.");
    }

    if (
        actor.role !== "admin" &&
        Object.prototype.hasOwnProperty.call(data, "assignedTo")
    ) {
        throw new HttpsError(
            "permission-denied",
            "Somente administradores podem alterar o responsável."
        );
    }

    const updateData = { status };

    if (Object.prototype.hasOwnProperty.call(data, "name")) {
        if (
            typeof data.name !== "string" ||
            !data.name.trim() ||
            data.name.trim().length > 100
        ) {
            throw new HttpsError("invalid-argument", "Informe um nome válido.");
        }

        updateData.name = data.name.trim();
    }

    if (Object.prototype.hasOwnProperty.call(data, "email")) {
        if (
            typeof data.email !== "string" ||
            !data.email.trim() ||
            data.email.trim().length > 254
        ) {
            throw new HttpsError("invalid-argument", "Informe um e-mail válido.");
        }

        updateData.email = data.email.trim();
    }

    if (Object.prototype.hasOwnProperty.call(data, "phone")) {
        if (
            typeof data.phone !== "string" ||
            data.phone.trim().length > 30
        ) {
            throw new HttpsError("invalid-argument", "Informe um telefone válido.");
        }

        updateData.phone = data.phone.trim();
    }

    if (Object.prototype.hasOwnProperty.call(data, "subject")) {
        if (
            typeof data.subject !== "string" ||
            data.subject.trim().length > 100
        ) {
            throw new HttpsError("invalid-argument", "Informe um assunto válido.");
        }

        updateData.subject = data.subject.trim();
    }

    if (Object.prototype.hasOwnProperty.call(data, "message")) {
        if (
            typeof data.message !== "string" ||
            data.message.length > 2000
        ) {
            throw new HttpsError(
                "invalid-argument",
                "A mensagem deve ter no máximo 2000 caracteres."
            );
        }

        updateData.message = data.message.trim();
    }

    if (Object.prototype.hasOwnProperty.call(data, "assignedTo")) {
        const assignedUid = data.assignedTo;

        if (assignedUid === null || assignedUid === "") {
            updateData.assignedTo = null;

        } else {
            if (
                typeof assignedUid !== "string" ||
                !assignedUid.trim()
            ) {
                throw new HttpsError(
                    "invalid-argument",
                    "Responsável inválido."
                );
            }

            let assignedUser;

            try {
                assignedUser = await adminAuth.getUser(assignedUid);
            } catch (error) {
                if (error.code === "auth/user-not-found") {
                    throw new HttpsError(
                        "not-found",
                        "O atendente selecionado não foi encontrado."
                    );
                }

                throw error;
            }

            const assignedRole = isRootAdmin(assignedUser.uid)
                ? "admin"
                : assignedUser.customClaims?.role;

            if (assignedUser.disabled) {
                throw new HttpsError(
                    "failed-precondition",
                    "Não é possível atribuir um lead a um usuário desativado."
                );
            }

            if (assignedRole !== "attendant") {
                throw new HttpsError(
                    "failed-precondition",
                    "O usuário selecionado não possui perfil válido de atendente."
                );
            }

            updateData.assignedTo = {
                uid: assignedUser.uid,
                name: assignedUser.displayName || "Atendente sem nome",
                email: assignedUser.email || "Sem e-mail"
            };
        }
    }

    try {
        const leadReference = db.collection("leads").doc(id);
        const leadSnapshot = await leadReference.get();

        if (!leadSnapshot.exists) {
            throw new HttpsError("not-found", "Lead não encontrado.");
        }

        const before = leadSnapshot.data();

        if (
            actor.role === "attendant" &&
            before.assignedTo?.uid !== actor.uid
        ) {
            throw new HttpsError(
                "permission-denied",
                "Você só pode editar leads atribuídos à sua conta."
            );
        }

        const changes = {};

        for (const [key, newValue] of Object.entries(updateData)) {
            const oldValue = before[key] ?? null;

            if (
                JSON.stringify(oldValue) !==
                JSON.stringify(newValue)
            ) {
                changes[key] = {
                    anterior: oldValue,
                    novo: newValue
                };
            }
        }

        if (Object.keys(changes).length > 0) {
            await leadReference.update({
                ...updateData,
                auditHandledByFunction: true
            });

            await db.collection("auditLogs").add({
                action: "lead_updated",
                performedBy: actor,
                details: {
                    leadId: id,
                    leadName: updateData.name || before.name || "Sem nome",
                    changes
                },
                createdAt: FieldValue.serverTimestamp()
            });
        }

        return {
            success: true,
            id,
            ...updateData
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao atualizar lead:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível atualizar o lead."
        );
    }
});

// ========================================
// EXCLUIR LEAD PELO CRM
// ========================================

exports.deleteLead = onCall(async (request) => {
    const actor = await verifyAdmin(request);

    const { id } = request.data || {};

    if (typeof id !== "string" || !id.trim()) {
        throw new HttpsError("invalid-argument", "Lead inválido.");
    }

    try {
        const leadReference = db.collection("leads").doc(id);
        const leadSnapshot = await leadReference.get();

        if (!leadSnapshot.exists) {
            throw new HttpsError("not-found", "Lead não encontrado.");
        }

        const lead = leadSnapshot.data();

        await leadReference.update({
            auditHandledByFunction: true
        });

        await leadReference.delete();

        await db.collection("auditLogs").add({
            action: "lead_deleted",
            performedBy: actor,
            details: {
                leadId: id,
                leadName: lead.name || "Sem nome",
                leadEmail: lead.email || "Sem e-mail",
                previousStatus: lead.status || "Não informado"
            },
            createdAt: FieldValue.serverTimestamp()
        });

        return {
            success: true,
            id
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao excluir lead:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível excluir o lead."
        );
    }
});

// ========================================
// DASHBOARD GERENCIAL
// ========================================

exports.getDashboardData = onCall(async (request) => {
    await verifyAdmin(request);

    try {
        const { periodDays = "all" } = request.data || {};

        const validPeriods = ["all", 7, 30, 90];

        if (!validPeriods.includes(periodDays)) {
            throw new HttpsError(
                "invalid-argument",
                "Período inválido."
            );
        }

        const leadsSnapshot = await db
            .collection("leads")
            .get();

        // ========================================
        // FILTRAR LEADS PELO PERÍODO
        // ========================================

        const startDate = periodDays === "all"
            ? null
            : new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);

        const filteredDocs = leadsSnapshot.docs.filter((document) => {
            if (!startDate) return true;

            const createdAt = document.createTime;

            return createdAt &&
                createdAt.toDate() >= startDate;
        });

        // ========================================
        // LISTAR ATENDENTES
        // ========================================

        const users = [];
        let pageToken;

        do {
            const result = await adminAuth.listUsers(1000, pageToken);

            result.users.forEach((user) => {
                const role = isRootAdmin(user.uid)
                    ? "admin"
                    : user.customClaims?.role;

                if (role === "attendant") {
                    users.push({
                        uid: user.uid,
                        name: user.displayName || "Atendente sem nome",
                        email: user.email || "Sem e-mail",
                        disabled: user.disabled
                    });
                }
            });

            pageToken = result.pageToken;

        } while (pageToken);

        // ========================================
        // RESUMO GERAL
        // ========================================

        const summary = {
            total: filteredDocs.length,
            novo: 0,
            emAtendimento: 0,
            concluido: 0,
            perdido: 0,
            semResponsavel: 0,
            taxaConclusao: 0
        };

        // ========================================
        // INICIALIZAR ATENDENTES
        // ========================================

        const attendantsMap = new Map();

        users.forEach((user) => {
            attendantsMap.set(user.uid, {
                uid: user.uid,
                name: user.name,
                email: user.email,
                disabled: user.disabled,
                total: 0,
                novo: 0,
                emAtendimento: 0,
                concluido: 0,
                perdido: 0,
                taxaConclusao: 0
            });
        });

        const evolutionMap = new Map();

        // ========================================
        // PROCESSAR LEADS
        // ========================================

        filteredDocs.forEach((document) => {
            const lead = document.data();

            switch (lead.status) {
                case "Novo":
                    summary.novo++;
                    break;

                case "Em atendimento":
                    summary.emAtendimento++;
                    break;

                case "Concluído":
                    summary.concluido++;
                    break;

                case "Perdido":
                    summary.perdido++;
                    break;
            }

            const assignedUid = lead.assignedTo?.uid;

            if (!assignedUid) {
                summary.semResponsavel++;

            } else {
                if (!attendantsMap.has(assignedUid)) {
                    attendantsMap.set(assignedUid, {
                        uid: assignedUid,
                        name: lead.assignedTo?.name || "Usuário não encontrado",
                        email: lead.assignedTo?.email || "Sem e-mail",
                        disabled: null,
                        total: 0,
                        novo: 0,
                        emAtendimento: 0,
                        concluido: 0,
                        perdido: 0,
                        taxaConclusao: 0
                    });
                }

                const attendant = attendantsMap.get(assignedUid);

                attendant.total++;

                switch (lead.status) {
                    case "Novo":
                        attendant.novo++;
                        break;

                    case "Em atendimento":
                        attendant.emAtendimento++;
                        break;

                    case "Concluído":
                        attendant.concluido++;
                        break;

                    case "Perdido":
                        attendant.perdido++;
                        break;
                }
            }

            // ========================================
            // EVOLUÇÃO DE LEADS
            // ========================================

            const createdAt = document.createTime;

            if (createdAt) {
                const dateKey = createdAt.toDate()
                    .toISOString()
                    .slice(0, 10);

                evolutionMap.set(
                    dateKey,
                    (evolutionMap.get(dateKey) || 0) + 1
                );
            }
        });

        // ========================================
        // TAXA DE CONCLUSÃO GERAL
        // ========================================

        summary.taxaConclusao = summary.total > 0
            ? Number(
                ((summary.concluido / summary.total) * 100).toFixed(2)
            )
            : 0;

        // ========================================
        // TAXA DE CONCLUSÃO POR ATENDENTE
        // ========================================

        const attendants = Array.from(attendantsMap.values())
            .map((attendant) => {
                attendant.taxaConclusao = attendant.total > 0
                    ? Number(
                        (
                            (attendant.concluido / attendant.total) * 100
                        ).toFixed(2)
                    )
                    : 0;

                return attendant;
            })
            .sort((a, b) => b.total - a.total);

        // ========================================
        // EVOLUÇÃO
        // ========================================

        const evolution = Array.from(evolutionMap.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([date, total]) => ({
                date,
                total
            }));

        // ========================================
        // RETORNO
        // ========================================

        return {
            summary,
            attendants,
            evolution,
            periodDays,
            updatedAt: new Date().toISOString()
        };

    } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Erro ao gerar Dashboard:", error);

        throw new HttpsError(
            "internal",
            "Não foi possível carregar os indicadores gerenciais."
        );
    }
});