
import { httpsCallable } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth, functions } from "./firebase.js";

// ========================================
// ELEMENTOS
// ========================================

const totalLeads = document.getElementById("total-leads");
const newLeads = document.getElementById("new-leads");
const progressLeads = document.getElementById("progress-leads");
const completedLeads = document.getElementById("completed-leads");
const lostLeads = document.getElementById("lost-leads");
const unassignedLeads = document.getElementById("unassigned-leads");
const completionRate = document.getElementById("completion-rate");

const attendantsList = document.getElementById("attendants-list");
const attendantsEmpty = document.getElementById("attendants-empty");

const evolutionChart = document.getElementById("evolution-chart");

const dashboardUpdated = document.getElementById("dashboard-updated");
const refreshButton = document.getElementById("refresh-dashboard");
const periodFilter = document.getElementById("period-filter");

// ========================================
// CLOUD FUNCTION
// ========================================

const getDashboardData = httpsCallable(
    functions,
    "getDashboardData"
);

// ========================================
// FORMATAR DATA
// ========================================

function formatDate(dateString) {
    const date = new Date(`${dateString}T00:00:00`);

    return date.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit"
    });
}

// ========================================
// FORMATAR PORCENTAGEM
// ========================================

function formatPercentage(value) {
    return `${Number(value ?? 0).toLocaleString("pt-BR", {
        maximumFractionDigits: 2
    })}%`;
}

// ========================================
// ATUALIZAR INDICADORES
// ========================================

function updateSummary(summary) {
    totalLeads.textContent = summary.total ?? 0;
    newLeads.textContent = summary.novo ?? 0;
    progressLeads.textContent = summary.emAtendimento ?? 0;
    completedLeads.textContent = summary.concluido ?? 0;
    lostLeads.textContent = summary.perdido ?? 0;

    unassignedLeads.textContent = summary.semResponsavel ?? 0;

    completionRate.textContent =
        formatPercentage(summary.taxaConclusao);
}

// ========================================
// CRIAR CÉLULA DA TABELA
// ========================================

function createCell(value, label) {
    const cell = document.createElement("td");

    cell.textContent = value;
    cell.setAttribute("data-label", label);

    return cell;
}

// ========================================
// COLUNA DE TAXA DE CONCLUSÃO
// ========================================

function createCompletionCell(attendant) {
    const cell = document.createElement("td");

    cell.setAttribute("data-label", "Taxa de conclusão");

    const percentage = Math.min(
        Math.max(Number(attendant.taxaConclusao) || 0, 0),
        100
    );

    const container = document.createElement("div");

    container.style.display = "flex";
    container.style.alignItems = "center";
    container.style.gap = "10px";
    container.style.minWidth = "150px";

    // Barra de progresso
    const progressBackground = document.createElement("div");

    progressBackground.style.width = "90px";
    progressBackground.style.height = "8px";
    progressBackground.style.background = "#E9EBEF";
    progressBackground.style.borderRadius = "20px";
    progressBackground.style.overflow = "hidden";
    progressBackground.style.flexShrink = "0";

    const progressBar = document.createElement("div");

    progressBar.style.width = `${percentage}%`;
    progressBar.style.height = "100%";
    progressBar.style.background =
        percentage >= 70
            ? "#3D9B75"
            : percentage >= 40
                ? "#C6A66A"
                : "#C66A6A";

    progressBar.style.borderRadius = "20px";
    progressBar.style.transition = "width 0.3s ease";

    progressBackground.appendChild(progressBar);

    // Texto da porcentagem
    const percentageText = document.createElement("strong");

    percentageText.textContent = formatPercentage(percentage);
    percentageText.style.fontSize = "12px";
    percentageText.style.color = "#263247";
    percentageText.style.whiteSpace = "nowrap";

    container.appendChild(progressBackground);
    container.appendChild(percentageText);

    cell.appendChild(container);

    return cell;
}

// ========================================
// TABELA DE ATENDENTES
// ========================================

function renderAttendants(attendants) {
    attendantsList.replaceChildren();

    if (!attendants || attendants.length === 0) {
        attendantsEmpty.hidden = false;
        return;
    }

    attendantsEmpty.hidden = true;

    // Maior quantidade de leads
    const highestTotal = Math.max(
        ...attendants.map(attendant => Number(attendant.total) || 0),
        0
    );

    attendants.forEach((attendant) => {
        const row = document.createElement("tr");

        row.className = "attendant-row";

        const nameCell = createCell(
            attendant.name || "Atendente sem nome",
            "Atendente"
        );

        nameCell.style.fontWeight = "600";

        // Identificação de conta desativada
        if (attendant.disabled === true) {
            const status = document.createElement("span");

            status.textContent = "Desativado";
            status.style.display = "inline-block";
            status.style.marginLeft = "8px";
            status.style.padding = "3px 7px";
            status.style.borderRadius = "5px";
            status.style.background = "#F1E7E7";
            status.style.color = "#A45B5B";
            status.style.fontSize = "10px";
            status.style.fontWeight = "600";

            nameCell.appendChild(status);

        } else if (attendant.disabled === null) {
            const status = document.createElement("span");

            status.textContent = "Conta não localizada";
            status.style.display = "inline-block";
            status.style.marginLeft = "8px";
            status.style.fontSize = "10px";
            status.style.color = "#8992A1";

            nameCell.appendChild(status);
        }

        row.appendChild(nameCell);

        // Total de leads
        const totalCell = createCell(
            attendant.total ?? 0,
            "Total"
        );

        totalCell.style.fontWeight = "700";

        // Destaque para quem possui mais leads
        if (
            highestTotal > 0 &&
            Number(attendant.total) === highestTotal
        ) {
            const highlight = document.createElement("span");

            highlight.textContent = " ★";
            highlight.style.color = "#C6A66A";
            highlight.title = "Maior quantidade de leads";

            totalCell.appendChild(highlight);
        }

        row.appendChild(totalCell);

        // Demais indicadores
        row.appendChild(createCell(attendant.novo ?? 0, "Novos"));
        row.appendChild(createCell(attendant.emAtendimento ?? 0, "Em atendimento"));
        row.appendChild(createCell(attendant.concluido ?? 0, "Concluídos"));
        row.appendChild(createCell(attendant.perdido ?? 0, "Perdidos"));

        // Taxa de conclusão
        row.appendChild(createCompletionCell(attendant));

        attendantsList.appendChild(row);
    });
}

// ========================================
// GRÁFICO DE EVOLUÇÃO
// ========================================

function renderEvolution(evolution) {
    evolutionChart.replaceChildren();

    if (!evolution || evolution.length === 0) {
        const message = document.createElement("p");

        message.className = "dashboard-loading";
        message.textContent = "Ainda não existem dados neste período.";

        evolutionChart.appendChild(message);
        return;
    }

    const maxTotal = Math.max(
        ...evolution.map(item => Number(item.total) || 0),
        1
    );

    const chart = document.createElement("div");
    chart.className = "evolution-bars";

    evolution.forEach((item) => {
        const total = Number(item.total) || 0;

        const column = document.createElement("div");
        column.className = "evolution-column";

        // Valor acima da barra
        const value = document.createElement("span");
        value.className = "evolution-value";
        value.textContent = total;

        // Área da barra
        const barContainer = document.createElement("div");
        barContainer.className = "evolution-bar-container";

        // Barra proporcional
        const bar = document.createElement("div");
        bar.className = "evolution-bar";

        const height = total > 0
            ? Math.max((total / maxTotal) * 160, 5)
            : 0;

        bar.style.height = `${height}px`;
        bar.title = `${total} lead(s) em ${formatDate(item.date)}`;

        barContainer.appendChild(bar);

        // Data abaixo da barra
        const label = document.createElement("span");
        label.className = "evolution-label";
        label.textContent = formatDate(item.date);

        column.appendChild(value);
        column.appendChild(barContainer);
        column.appendChild(label);

        chart.appendChild(column);
    });

    evolutionChart.appendChild(chart);
}

// ========================================
// CARREGAR DASHBOARD
// ========================================

let loading = false;

async function loadDashboard() {
    if (loading) return;

    loading = true;

    refreshButton.disabled = true;
    refreshButton.textContent = "Atualizando...";

    dashboardUpdated.textContent = "Carregando indicadores...";

    try {
        const selectedPeriod = periodFilter.value;

        const periodDays = selectedPeriod === "all"
            ? "all"
            : Number(selectedPeriod);

        const response = await getDashboardData({
            periodDays
        });

        const data = response.data;

        updateSummary(data.summary);
        renderAttendants(data.attendants);
        renderEvolution(data.evolution);

        const updatedAt = data.updatedAt
            ? new Date(data.updatedAt).toLocaleString("pt-BR")
            : "Horário indisponível";

        dashboardUpdated.textContent =
            `Última atualização: ${updatedAt}`;

        console.log("Dashboard carregado:", data);

    } catch (error) {
        console.error("Erro ao carregar Dashboard:", error);

        dashboardUpdated.textContent =
            "Não foi possível atualizar os indicadores.";

        evolutionChart.textContent =
            "Erro ao carregar os dados do Dashboard.";

        if (error.code === "functions/permission-denied") {
            alert("Apenas administradores podem acessar os indicadores.");
        } else if (error.code === "functions/unauthenticated") {
            dashboardUpdated.textContent =
                "Faça login para carregar os indicadores.";
        } else {
            alert("Ocorreu um erro ao carregar o Dashboard. Verifique os emuladores.");
        }

    } finally {
        loading = false;

        refreshButton.disabled = false;
        refreshButton.textContent = "Atualizar indicadores";
    }
}

// ========================================
// ATUALIZAÇÃO MANUAL
// ========================================

refreshButton.addEventListener("click", loadDashboard);

// ========================================
// FILTRO DE PERÍODO
// ========================================

periodFilter.addEventListener("change", () => {
    loadDashboard();
});

// ========================================
// AUTENTICAÇÃO
// ========================================

onAuthStateChanged(auth, (user) => {
    if (user) {
        loadDashboard();
    }
});
