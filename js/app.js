import { parseBackup } from "./backup.js";

const STORAGE_KEY = "mi-navidad-data-v1";
const PRIZES = [
  { id: "first", label: "1º premio", short: "El Gordo", amount: 400000 },
  { id: "second", label: "2º premio", short: "Segundo", amount: 125000 },
  { id: "third", label: "3º premio", short: "Tercero", amount: 50000 },
  { id: "fourth", label: "4º premio", short: "Cuarto", amount: 20000 },
  { id: "fifth", label: "5º premio", short: "Quinto", amount: 6000 },
  { id: "pedrea", label: "Pedrea", short: "Pedrea", amount: 100 },
  { id: "firstApproach", label: "Aproximación al Gordo", short: "Anterior/posterior Gordo", amount: 2000 },
  { id: "secondApproach", label: "Aproximación al 2º", short: "Anterior/posterior 2º", amount: 1250 },
  { id: "thirdApproach", label: "Aproximación al 3º", short: "Anterior/posterior 3º", amount: 960 },
  { id: "firstEnding", label: "Terminación Gordo", short: "2, 3 o 4 cifras + reintegro", amount: 120 },
  { id: "otherEnding", label: "Terminación 2º / 3º", short: "Dos últimas cifras", amount: 100 },
  { id: "threeEnding", label: "Tres últimas cifras", short: "2º, 3º o 4º", amount: 100 },
  { id: "refund", label: "Reintegro", short: "Última cifra del Gordo", amount: 20 }
];
let data = {};
let selectedYear = Number(localStorage.getItem("mi-navidad-year") || 2026);
let currentView = "resumen";
let currentNick = null;
let saveTimer = null;
let saveQueue = Promise.resolve();
let hasUnsavedChanges = false;
let destinationExists = false;
let ticketSortKey = null;
let ticketSortDirection = 1;
let editTicketIndex = null;

const euro = value => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 2 }).format(value || 0);
const pad = value => String(value || "").replace(/\D/g, "").slice(0, 5).padStart(5, "0");
const validNumber = value => /^\d{5}$/.test(String(value || ""));
const numberList = value => Array.isArray(value) ? value.filter(validNumber) : validNumber(value) ? [value] : [];
const current = () => {
  if (!data[selectedYear]) data[selectedYear] = emptyYear();
  const year = data[selectedYear];
  year.fourth = Array.isArray(year.fourth) ? year.fourth : [year.fourth || "", ""];
  year.fifth = Array.isArray(year.fifth) ? year.fifth : [year.fifth || "", "", "", "", "", "", "", ""];
  year.pedrea = Array.isArray(year.pedrea) ? year.pedrea : [];
  year.tickets = (year.tickets || []).map(ticket => ({ origin: "", commission: 0, given: 0, received: 0, ...ticket }));
  return year;
};
const tickets = () => current().tickets || [];
const spentAmount = ticket => Math.max(0, Number(ticket.amount || 0) + Number(ticket.given || 0) + Number(ticket.commission || 0) - Number(ticket.received || 0));
const netPrize = gross => gross <= 40000 ? gross : 40000 + (gross - 40000) * 0.8;
const prizeMatches = ticket => {
  const winning = current();
  const number = Number(ticket.number);
  const matches = [];
  const exact = [
    [winning.first, "El Gordo", 400000], [winning.second, "Segundo premio", 125000], [winning.third, "Tercer premio", 50000],
    ...numberList(winning.fourth).map(value => [value, "Cuarto premio", 20000]), ...numberList(winning.fifth).map(value => [value, "Quinto premio", 6000])
  ];
  const exactMatch = exact.find(([value]) => value === ticket.number);
  if (exactMatch) return [{ label: exactMatch[1], gross: exactMatch[2] }];
  const approaches = [[winning.first, "Aproximación al Gordo", 2000], [winning.second, "Aproximación al 2º premio", 1250], [winning.third, "Aproximación al 3º premio", 960]];
  const approach = approaches.find(([value]) => validNumber(value) && (number === Number(value) - 1 || number === Number(value) + 1));
  if (approach) matches.push({ label: approach[1], gross: approach[2] });
  const firstEnding = validNumber(winning.first) && [2, 3, 4].some(size => ticket.number.slice(-size) === winning.first.slice(-size));
  if (firstEnding) matches.push({ label: "Terminación del Gordo (incluye reintegro)", gross: 120 });
  const otherTwo = [winning.second, winning.third].some(value => validNumber(value) && ticket.number.slice(-2) === value.slice(-2));
  if (otherTwo) matches.push({ label: "Dos últimas cifras del 2º/3º", gross: 100 });
  const threeEnding = [winning.second, winning.third, ...numberList(winning.fourth)].some(value => validNumber(value) && ticket.number.slice(-3) === value.slice(-3));
  if (threeEnding) matches.push({ label: "Tres últimas cifras", gross: 100 });
  if (ticket.pedrea) matches.push({ label: "Pedrea", gross: 100 });
  if (!firstEnding && validNumber(winning.first) && ticket.number.slice(-1) === winning.first.slice(-1)) matches.push({ label: "Reintegro", gross: 20 });
  return matches;
};
const earnedFor = (ticket, amount = Number(ticket.amount || 0)) => prizeMatches(ticket).reduce((sum, prize) => sum + netPrize(prize.gross * (amount / 20)), 0);
const grossPrizeFor = (ticket, amount = Number(ticket.amount || 0)) => prizeMatches(ticket).reduce((sum, prize) => sum + prize.gross * (amount / 20), 0);
const earnedOnSpent = ticket => earnedFor(ticket, spentAmount(ticket));
const grossOnSpent = ticket => grossPrizeFor(ticket, spentAmount(ticket));
const prizeLabel = ticket => prizeMatches(ticket).map(prize => prize.label).join(" + ");
const totalPlayed = () => tickets().reduce((sum, ticket) => sum + Number(ticket.amount || 0), 0);
const totalSpent = () => tickets().reduce((sum, ticket) => sum + spentAmount(ticket), 0);
const totalEarned = () => tickets().reduce((sum, ticket) => sum + earnedFor(ticket), 0);
const totalEarnedOnSpent = () => tickets().reduce((sum, ticket) => sum + earnedOnSpent(ticket), 0);
const el = id => document.getElementById(id);
const escapeText = text => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const emptyYear = () => ({ first: "", second: "", third: "", fourth: ["", ""], fifth: ["", "", "", "", "", "", "", ""], pedrea: [], tickets: [] });

function cacheKey() { return `${STORAGE_KEY}-${currentNick}`; }
function pendingKey() { return `${cacheKey()}-pending`; }
function save() {
  if (!currentNick) return;
  localStorage.setItem(cacheKey(), JSON.stringify(data));
  localStorage.setItem(pendingKey(), "1");
  localStorage.setItem("mi-navidad-year", String(selectedYear));
  hasUnsavedChanges = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    flushSave().catch(error => {
      console.error("Error guardando en Firestore", error);
      alert(`No se pudieron guardar los cambios en la nube. Permanecen en este navegador.\n${error.message || "Comprueba la conexión e inténtalo de nuevo."}`);
    });
  }, 600);
}
async function flushSave() {
  clearTimeout(saveTimer);
  if (!hasUnsavedChanges) return saveQueue;
  const uid = currentNick;
  const snapshot = structuredClone(data);
  hasUnsavedChanges = false;
  const write = saveQueue.catch(() => {}).then(async () => {
    await window.LoteriaAuth.saveData(uid, snapshot, !destinationExists);
    destinationExists = true;
  });
  saveQueue = write;
  try {
    await write;
    if (!hasUnsavedChanges && localStorage.getItem(cacheKey()) === JSON.stringify(snapshot)) {
      localStorage.removeItem(pendingKey());
    }
  } catch (error) {
    hasUnsavedChanges = true;
    throw error;
  }
}
function renderYearOptions() {
  const years = [...new Set([...Object.keys(data).filter(key => /^\d{4}$/.test(key)).map(Number), 2026, 2025])].sort((a, b) => b - a);
  el("yearSelect").innerHTML = years.map(year => `<option value="${year}" ${year === selectedYear ? "selected" : ""}>${year}</option>`).join("");
}
function prizeSummary() {
  const winning = current();
  return PRIZES.map(prize => {
    const numbers = prize.id === "first" ? [winning.first] : prize.id === "second" ? [winning.second] : prize.id === "third" ? [winning.third] : prize.id === "fourth" ? numberList(winning.fourth) : prize.id === "fifth" ? numberList(winning.fifth) : [];
    const matches = tickets().filter(ticket => numbers.includes(ticket.number));
    return { ...prize, number: numbers, matches, earned: matches.reduce((sum, ticket) => sum + earnedFor(ticket), 0), earnedOnSpent: matches.reduce((sum, ticket) => sum + earnedOnSpent(ticket), 0) };
  });
}
function empty(text) { return `<div class="empty-state">${text}</div>`; }
function renderSummary() {
  const played = totalPlayed(); const spent = totalSpent(); const earned = totalEarned(); const count = tickets().length;
  const progress = spent ? Math.min(100, Math.round((earned / spent) * 100)) : 0;
  const recent = tickets().slice(-4).reverse();
  return `<div class="dashboard-grid">
    <div class="stat-card featured"><div><div class="stat-label">Tu premio neto estimado · importe jugado</div><div class="stat-value">${euro(earned)}</div><div class="stat-sub">Premio neto según lo gastado: <strong>${euro(totalEarnedOnSpent())}</strong><br>Después de impuestos · ${selectedYear}</div></div><div class="stat-accent">✦</div></div>
    <div class="stat-card"><div><div class="stat-label">Total gastado</div><div class="stat-value">${euro(spent)}</div><div class="stat-sub">${euro(played)} de importe jugado · ${count} registros</div></div><div class="progress-track"><div class="progress-bar" style="width:${progress}%"></div></div><div class="split-row"><span>Retorno sobre gasto</span><strong>${progress}%</strong></div></div>
    <div class="metrics"><div class="stat-card"><div class="stat-label">Décimos y participaciones</div><div class="stat-value">${count}</div><div class="stat-sub">Registrados este año</div></div><div class="stat-card"><div class="stat-label">Con intercambio</div><div class="stat-value">${tickets().filter(ticket => Number(ticket.given || 0) > 0).length}</div><div class="stat-sub">Filas con importe dado</div></div><div class="stat-card"><div class="stat-label">Premios detectados</div><div class="stat-value">${tickets().filter(ticket => earnedFor(ticket) > 0).length}</div><div class="stat-sub">Según resultados introducidos</div></div></div>
    <section class="panel"><div class="panel-heading"><div><h2>Últimos décimos</h2><p>Lo añadido más recientemente</p></div><button class="link-button" data-view="decimos">Ver todos →</button></div><div class="activity-list">${recent.length ? recent.map(ticket => `<div class="activity-item"><div class="activity-icon">◌</div><div><p class="item-title">${escapeText(ticket.number)} <span class="badge">${escapeText(ticket.person || "Sin asignar")}</span></p><p class="item-meta">${escapeText(ticket.note || "Sin notas")}</p></div><div class="item-amount">${euro(ticket.amount)}</div></div>`).join("") : empty("Aún no hay décimos en este año.")}</div></section>
    <section class="panel"><div class="panel-heading"><div><h2>Resultados introducidos</h2><p>Premios netos según importe jugado y gastado</p></div><button class="link-button" data-view="premios">Gestionar →</button></div><div class="activity-list">${prizeSummary().slice(0, 5).map(prize => `<div class="activity-item"><div class="activity-icon">${prize.id === "first" ? "★" : "·"}</div><div><p class="item-title">${prize.label}</p><p class="item-meta">${prize.number.join(", ") || "Pendiente de introducir"}</p></div><div class="item-amount ${prize.earned || prize.earnedOnSpent ? "positive" : ""}"><div>Tu premio: ${prize.earned ? euro(prize.earned) : "—"}</div><div>Según gastado: ${prize.earnedOnSpent ? euro(prize.earnedOnSpent) : "—"}</div></div></div>`).join("")}</div></section>
  </div>`;
}
function renderTickets() {
  const listedTickets = tickets().map((ticket, index) => ({ ticket, index }));
  const sortTicketsByNumber = ticketSortKey === "number" && ticketSortDirection === 1;
  if (ticketSortKey) {
    const sortValue = ticket => {
      switch (ticketSortKey) {
        case "number": return Number(ticket.number);
        case "origin": return ticket.origin || "";
        case "person": return ticket.person || "";
        case "amount": return Number(ticket.amount || 0);
        case "spent": return spentAmount(ticket);
        case "commission": return Number(ticket.commission || 0);
        case "given": return Number(ticket.given || 0);
        case "received": return Number(ticket.received || 0);
        case "pedrea": return ticket.pedrea ? 1 : 0;
        case "gross": return grossPrizeFor(ticket);
        case "grossSpent": return grossOnSpent(ticket);
        case "net": return earnedFor(ticket);
        default: return "";
      }
    };
    listedTickets.sort((a, b) => {
      const left = sortValue(a.ticket);
      const right = sortValue(b.ticket);
      const comparison = typeof left === "string" ? left.localeCompare(right, "es", { numeric: true, sensitivity: "base" }) : left - right;
      return comparison * ticketSortDirection || a.index - b.index;
    });
  }
  return `<div class="view-grid"><section class="panel"><div class="panel-heading"><div><h2>Mis décimos y participaciones</h2><p>${tickets().length} registros · ${euro(totalSpent())} gastados · ${euro(totalPlayed())} jugados</p></div></div><div class="table-wrap"><table class="ticket-table"><thead><tr><th aria-sort="${sortTicketsByNumber ? "ascending" : "none"}"><button class="table-sort-button" type="button" data-sort-tickets>Número ${sortTicketsByNumber ? "↑" : "↕"}</button></th><th>Origen</th><th>Importe jugado</th><th>Tu premio</th><th>Gastado</th><th>Premio total</th><th>Comisión</th><th>Dado</th><th>Recibido</th><th>Pedrea</th><th>Premio sin impuestos</th><th>Acciones</th></tr></thead><tbody>${listedTickets.length ? listedTickets.map(({ ticket, index }) => { const gross = grossPrizeFor(ticket); const grossSpent = grossOnSpent(ticket); const net = earnedFor(ticket); return `<tr class="${Number(ticket.given || 0) > 0 ? "shared-row" : ""}"><td class="number-cell">${escapeText(ticket.number)}</td><td>${escapeText(ticket.origin || "—")}</td><td class="money-cell">${euro(ticket.amount)}</td><td class="money-cell ${gross ? "positive" : ""}">${gross ? euro(gross) : "—"}</td><td class="money-cell strong-cell">${euro(spentAmount(ticket))}</td><td class="money-cell ${grossSpent ? "positive" : ""}">${grossSpent ? euro(grossSpent) : "—"}</td><td class="money-cell">${euro(ticket.commission)}</td><td class="money-cell">${euro(ticket.given)}</td><td class="money-cell">${euro(ticket.received)}</td><td><label class="pedrea-check"><input type="checkbox" data-ticket-pedrea="${index}" ${ticket.pedrea ? "checked" : ""}> <span>Cantado</span></label></td><td class="money-cell ${net ? "positive" : ""}">${net ? `<strong>${euro(net)}</strong><small class="prize-detail">${prizeLabel(ticket)}</small>` : "—"}</td><td class="ticket-actions"><button class="action-button" type="button" data-edit-ticket="${index}" title="Editar décimo" aria-label="Editar décimo">&#9998;</button><button class="action-button danger" type="button" data-delete-ticket="${index}" title="Eliminar décimo" aria-label="Eliminar décimo">&#128465;</button></td></tr>`; }).join("") : `<tr><td colspan="13">${empty("Añade tu primer décimo para empezar.")}</td></tr>`}</tbody></table></div></section></div>`;
}
function renderEndings() {
  const endings = Array.from({ length: 10 }, (_, ending) => {
    const matching = tickets().filter(ticket => ticket.number.slice(-1) === String(ending));
    const numbers = new Map();
    matching.forEach(ticket => numbers.set(ticket.number, (numbers.get(ticket.number) || 0) + Number(ticket.amount || 0)));
    return { ending, count: matching.length, played: matching.reduce((sum, ticket) => sum + Number(ticket.amount || 0), 0), numbers };
  });
  const covered = endings.filter(item => item.count > 0).length;
  return `<div class="view-grid"><section class="panel"><div class="panel-heading"><div><h2>Importe jugado por terminación</h2><p>${covered} de 10 terminaciones cubiertas · ${euro(totalPlayed())} jugados en total</p></div></div><div class="ending-grid">${endings.map(item => `<div class="ending-card ${item.count ? "ending-covered" : ""}" tabindex="0" aria-describedby="ending-tooltip-${item.ending}"><div class="ending-digit">${item.ending}</div><div><strong>${euro(item.played)}</strong><span>${item.count} ${item.count === 1 ? "registro" : "registros"}</span></div><div class="ending-tooltip" id="ending-tooltip-${item.ending}" role="tooltip" ${item.numbers.size > 8 ? 'tabindex="0"' : ""}>${item.count ? `<strong>Números e importe jugado</strong><ul>${[...item.numbers].map(([number, amount]) => `<li><b>${escapeText(number)}</b> ${euro(amount)}</li>`).join("")}</ul>` : "Sin números en esta terminación."}</div></div>`).join("")}</div></section></div>`;
}
function renderPrizes() {
  const winning = current();
  const single = [["first", "El Gordo", 400000, "1º premio"], ["second", "Segundo premio", 125000, "2º premio"], ["third", "Tercer premio", 50000, "3º premio"]];
  const field = (label, key, value, amount, tier, tag, index = "") => `<label class="prize-card prize-card--${tier}">${tag ? `<span class="prize-tag">${tag}</span>` : ""}<span class="stat-label">${label}</span><input class="prize-input" data-prize="${key}" data-index="${index}" value="${value || ""}" inputmode="numeric" maxlength="5" placeholder="00000"><p>${euro(amount)} por décimo</p></label>`;
  return `<div class="view-grid">
    <section class="prize-overview" aria-label="Balance de premios de ${selectedYear}">
      <div class="prize-overview-heading"><span class="eyebrow">Balance de campaña · ${selectedYear}</span><h2>Tu lotería, en cifras</h2></div>
      <div class="prize-overview-totals">
        <div><span>Total jugado</span><strong>${euro(totalPlayed())}</strong><small>Importe jugado en tus décimos</small></div>
        <div class="prize-overview-earned"><span>Tu premio neto · jugado</span><strong id="prizeEarnedTotal">${euro(totalEarned())}</strong><small>Estimación según resultados introducidos</small></div>
        <div class="prize-overview-earned"><span>Premio neto · gastado</span><strong id="prizeEarnedOnSpentTotal">${euro(totalEarnedOnSpent())}</strong><small>Estimación según importe gastado</small></div>
      </div>
    </section>
    <section class="panel"><div class="panel-heading"><div><h2>Premios principales de ${selectedYear}</h2><p>Introduce todos los números premiados y el cálculo se actualiza solo.</p></div></div>
      <div class="prize-grid-main">${single.map(([key, label, amount, tag]) => field(label, key, winning[key], amount, key, tag)).join("")}</div>
      <div class="prize-subgroups">
        <div class="prize-group"><h3>Cuartos premios <span class="badge neutral">${winning.fourth.length}</span></h3><div class="prize-grid-minor">${winning.fourth.map((value, index) => field(`Cuarto premio ${index + 1}`, "fourth", value, 20000, "fourth", "", index)).join("")}</div></div>
        <div class="prize-group"><h3>Quintos premios <span class="badge neutral">${winning.fifth.length}</span></h3><div class="prize-grid-minor">${winning.fifth.map((value, index) => field(`Quinto premio ${index + 1}`, "fifth", value, 6000, "fifth", "", index)).join("")}</div></div>
      </div>
    </section>
    <section class="panel"><div class="panel-heading"><div><h2>Premios automáticos</h2><p>La app los calcula a partir de los números anteriores.</p></div></div><div class="auto-prize-grid"><div><strong>Aproximaciones</strong><span>Anterior y posterior del 1º, 2º y 3º premio</span></div><div><strong>Terminaciones</strong><span>2, 3 y 4 cifras del Gordo; 2 cifras del 2º y 3º; 3 cifras del 2º, 3º y 4º</span></div><div><strong>Reintegro</strong><span>Última cifra del Gordo</span></div><div><strong>Pedrea</strong><span>Se marca en cada décimo cuando se canta: 5 € por cada euro jugado</span></div></div></section>
  </div>`;
}
function render() {
  renderYearOptions(); el("headingYear").textContent = selectedYear;
  const labels = { resumen: "Resumen de tu lotería", decimos: "Tus décimos", terminaciones: "Terminaciones", premios: "Premios y resultados" };
  el("viewTitle").textContent = labels[currentView];
  el("appContent").innerHTML = currentView === "resumen" ? renderSummary() : currentView === "decimos" ? renderTickets() : currentView === "terminaciones" ? renderEndings() : renderPrizes();
  const ticketTable = el("appContent").querySelector(".ticket-table");
  if (ticketTable) {
    const headerRow = ticketTable.tHead.rows[0];
    const personHeader = document.createElement("th");
    personHeader.textContent = "Compartido con";
    headerRow.insertBefore(personHeader, headerRow.cells[2]);
    if (tickets().length) {
      const totals = tickets().reduce((sum, ticket) => ({
        amount: sum.amount + Number(ticket.amount || 0),
        spent: sum.spent + spentAmount(ticket),
        commission: sum.commission + Number(ticket.commission || 0),
        given: sum.given + Number(ticket.given || 0),
        received: sum.received + Number(ticket.received || 0),
        gross: sum.gross + grossPrizeFor(ticket),
        grossSpent: sum.grossSpent + grossOnSpent(ticket),
        net: sum.net + earnedFor(ticket)
      }), { amount: 0, spent: 0, commission: 0, given: 0, received: 0, gross: 0, grossSpent: 0, net: 0 });
      const totalRow = document.createElement("tr");
      totalRow.className = "ticket-total-row";
      totalRow.innerHTML = `<td class="number-cell">Totales</td><td></td><td class="money-cell">${euro(totals.amount)}</td><td class="money-cell">${euro(totals.gross)}</td><td class="money-cell">${euro(totals.spent)}</td><td class="money-cell">${euro(totals.grossSpent)}</td><td class="money-cell">${euro(totals.commission)}</td><td class="money-cell">${euro(totals.given)}</td><td class="money-cell">${euro(totals.received)}</td><td></td><td class="money-cell">${euro(totals.net)}</td><td></td>`;
      ticketTable.tHead.append(totalRow);
      totalRow.insertCell(2);
    }
    ticketTable.tBodies[0].querySelectorAll("tr").forEach(row => {
      const editButton = row.querySelector("[data-edit-ticket]");
      if (!editButton) return;
      const personCell = row.insertCell(2);
      const ticket = editButton && tickets()[Number(editButton.dataset.editTicket)];
      personCell.textContent = ticket ? ticket.person || "—" : "";
    });
    const sortColumns = [
      ["Número", "number"], ["Origen", "origin"], ["Compartido con", "person"], ["Jugado", "amount"],
      ["Tu premio", "gross"], ["Gastado", "spent"], ["Premio total", "grossSpent"], ["Comisión", "commission"], ["Dado", "given"], ["Recibido", "received"],
      ["Pedrea", "pedrea"], ["Sin impuestos", "net"], ["Acciones", null]
    ];
    sortColumns.forEach(([label, key], index) => {
      const header = headerRow.cells[index];
      if (!key) return;
      const active = ticketSortKey === key;
      const button = document.createElement("button");
      button.className = "table-sort-button";
      button.type = "button";
      button.dataset.sortTickets = key;
      button.textContent = `${label} ${active ? ticketSortDirection === 1 ? "↑" : "↓" : "↕"}`;
      header.setAttribute("aria-sort", active ? ticketSortDirection === 1 ? "ascending" : "descending" : "none");
      header.replaceChildren(button);
    });
  }
  document.querySelectorAll("#appContent .ticket-actions").forEach(actions => {
    const row = actions.closest("tr");
    const number = row?.querySelector(".number-cell")?.textContent.trim();
    if (!number) return;
    const editButton = row.querySelector("[data-edit-ticket]");
    const ticket = editButton && tickets()[Number(editButton.dataset.editTicket)];
    const params = new URLSearchParams({ numero: number });
    if (ticket?.person) params.set("compartidoCon", ticket.person);
    const link = document.createElement("a");
    link.className = "action-button";
    link.href = `montaje.html?${params.toString()}`;
    link.target = "_blank";
    link.rel = "noopener";
    link.title = "Montar imagen para compartir";
    link.setAttribute("aria-label", `Montar imagen del décimo ${number}`);
    link.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.6 13.5 6.8 4m0-11-6.8 4"></path></svg>';
    actions.prepend(link);
  });
  document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.view === currentView));
  document.querySelectorAll("#appContent [data-view]").forEach(button => button.addEventListener("click", () => { currentView = button.dataset.view; render(); }));
  document.querySelectorAll("[data-add-ticket]").forEach(button => button.addEventListener("click", openDialog));
  document.querySelectorAll("[data-sort-tickets]").forEach(button => button.addEventListener("click", () => {
    if (ticketSortKey === button.dataset.sortTickets) ticketSortDirection *= -1;
    else { ticketSortKey = button.dataset.sortTickets; ticketSortDirection = 1; }
    render();
  }));
  document.querySelectorAll("[data-edit-ticket]").forEach(button => button.addEventListener("click", () => openEditDialog(Number(button.dataset.editTicket))));
  document.querySelectorAll("[data-delete-ticket]").forEach(button => button.addEventListener("click", () => { tickets().splice(Number(button.dataset.deleteTicket), 1); save(); render(); }));
  document.querySelectorAll("[data-ticket-pedrea]").forEach(input => input.addEventListener("change", event => {
    tickets()[Number(event.target.dataset.ticketPedrea)].pedrea = event.target.checked;
    save();
    render();
  }));
  document.querySelectorAll("[data-prize]").forEach(input => input.addEventListener("input", event => {
    const key = event.target.dataset.prize;
    if (key === "pedrea") current().pedrea = event.target.value.split(/[\s,;]+/).map(pad).filter(validNumber);
    else if (event.target.dataset.index !== "") current()[key][Number(event.target.dataset.index)] = event.target.value.replace(/\D/g, "").slice(0, 5);
    else current()[key] = event.target.value.replace(/\D/g, "").slice(0, 5);
    el("prizeEarnedTotal").textContent = euro(totalEarned());
    el("prizeEarnedOnSpentTotal").textContent = euro(totalEarnedOnSpent());
    save();
  }));
}
function openDialog() {
  editTicketIndex = null;
  el("ticketForm").reset();
  el("ticketDialogTitle").textContent = "Añadir décimo";
  el("ticketSubmitButton").textContent = "Guardar décimo";
  el("ticketDialog").showModal();
}
function openEditDialog(index) {
  const ticket = tickets()[index];
  if (!ticket) return;
  editTicketIndex = index;
  const form = el("ticketForm");
  form.elements.number.value = ticket.number || "";
  form.elements.origin.value = ticket.origin || "";
  form.elements.amount.value = ticket.amount ?? "";
  form.elements.commission.value = ticket.commission ?? 0;
  form.elements.given.value = ticket.given ?? 0;
  form.elements.received.value = ticket.received ?? 0;
  form.elements.person.value = ticket.person || "";
  form.elements.note.value = ticket.note || "";
  el("ticketDialogTitle").textContent = "Editar décimo";
  el("ticketSubmitButton").textContent = "Guardar cambios";
  el("ticketDialog").showModal();
}
function closeDialog() { el("ticketDialog").close(); }
function openYearDialog() {
  el("yearForm").reset();
  el("yearFormError").hidden = true;
  el("yearDialog").showModal();
}
function closeYearDialog() { el("yearDialog").close(); }
el("yearSelect").addEventListener("change", event => { selectedYear = Number(event.target.value); save(); render(); });
document.querySelectorAll(".nav-link").forEach(button => button.addEventListener("click", () => { currentView = button.dataset.view; render(); }));
el("addTicketButton").addEventListener("click", openDialog); el("cancelDialog").addEventListener("click", closeDialog); el("closeDialog").addEventListener("click", closeDialog);
el("addYearButton").addEventListener("click", openYearDialog); el("cancelYearDialog").addEventListener("click", closeYearDialog); el("closeYearDialog").addEventListener("click", closeYearDialog);
el("ticketForm").addEventListener("submit", event => {
  event.preventDefault();
  const form = new FormData(event.target);
  const isAdding = editTicketIndex === null;
  const personInput = String(form.get("person") || "").trim();
  const ticket = {
    number: pad(form.get("number")),
    origin: String(form.get("origin") || ""),
    amount: Number(form.get("amount")),
    commission: Number(form.get("commission") || 0),
    given: Number(form.get("given") || 0),
    received: Number(form.get("received") || 0),
    person: isAdding ? "" : personInput,
    note: String(form.get("note") || "")
  };
  if (ticket.amount === 0) alert("Has indicado 0 € jugados para ti. El décimo se guardará con ese importe.");
  const ticketList = current().tickets;
  if (isAdding) {
    const people = personInput.split(/[,;]+/).map(person => person.trim()).filter(Boolean);
    ticketList.push(...(people.length ? people : [""]).map(person => ({ ...ticket, person, pedrea: false })));
  } else {
    ticketList[editTicketIndex] = { ...ticketList[editTicketIndex], ...ticket };
  }
  editTicketIndex = null;
  save();
  closeDialog();
  currentView = "decimos";
  render();
});
el("yearForm").addEventListener("submit", event => { event.preventDefault(); const year = Number(new FormData(event.target).get("year")); const error = el("yearFormError"); if (!Number.isInteger(year) || year < 1900 || year > 2100) { error.textContent = "Introduce un año entre 1900 y 2100."; error.hidden = false; return; } if (data[year]) { error.textContent = "Ese año ya existe."; error.hidden = false; return; } data[year] = emptyYear(); selectedYear = year; save(); closeYearDialog(); render(); });
el("exportButton").addEventListener("click", () => { const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `mi-navidad-${selectedYear}.json`; link.click(); URL.revokeObjectURL(link.href); });
el("importButton").addEventListener("click", () => el("importFile").click());
el("importFile").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  el("appRoot").inert = true;
  try {
    const years = parseBackup(await file.text());
    const names = Object.keys(years).sort().join(", ");
    if (!confirm(`Se importarán los años ${names}. Los datos existentes de esos años se reemplazarán por completo; los demás años se conservarán. ¿Continuar?`)) return;
    await flushSave();
    const imported = await window.LoteriaAuth.importYears(currentNick, years);
    data = imported;
    destinationExists = true;
    render();
    alert("Datos importados y guardados correctamente.");
  } catch (error) {
    console.error("No se pudieron importar los datos", error);
    alert(`No se pudieron importar los datos. ${error.message || "Comprueba la conexión e inténtalo de nuevo."}`);
  } finally {
    event.target.value = "";
    el("appRoot").inert = false;
  }
});

function showAuthScreen() { el("authScreen").hidden = false; el("appRoot").hidden = true; }
function hideAuthScreen() { el("authScreen").hidden = true; el("appRoot").hidden = false; }
function setAuthError(message) { const box = el("authError"); box.textContent = message || ""; box.hidden = !message; }
async function enterApp(user) {
  const remote = await window.LoteriaAuth.loadData(user.uid);
  currentNick = user.uid;
  data = remote || {};
  destinationExists = Boolean(remote);
  hasUnsavedChanges = false;
  saveQueue = Promise.resolve();
  const cached = localStorage.getItem(cacheKey());
  if (localStorage.getItem(pendingKey()) && cached &&
      confirm("Hay cambios de esta cuenta pendientes de guardar en este navegador. ¿Quieres recuperarlos? Al guardarlos reemplazarán la versión de la nube. Si cancelas, se mostrará la versión de la nube y la copia local se conservará hasta el próximo cambio.")) {
    data = JSON.parse(cached);
    hasUnsavedChanges = true;
  }
  el("userLabel").textContent = user.email || user.displayName || "Google";
  localStorage.removeItem("mi-navidad-user");
  render();
  hideAuthScreen();
}

el("googleSignInButton").addEventListener("click", async () => {
  setAuthError("");
  el("googleSignInButton").disabled = true;
  try {
    await enterApp(await window.LoteriaAuth.signIn());
  } catch (error) {
    console.error("No se pudo iniciar sesión", error);
    setAuthError("No se pudo iniciar sesión o cargar los datos. Comprueba la conexión y la configuración de Google en Firebase.");
  } finally {
    el("googleSignInButton").disabled = false;
  }
});

el("signOutButton").addEventListener("click", async () => {
  el("appRoot").inert = true;
  try {
    await flushSave();
    await window.LoteriaAuth.signOut();
    currentNick = null;
    data = {};
    showAuthScreen();
  } catch (error) {
    console.error("No se pudo cerrar sesión", error);
    alert("No se pudo guardar o cerrar sesión. Comprueba la conexión y vuelve a intentarlo.");
  } finally {
    el("appRoot").inert = false;
  }
});

(async function bootstrapAuth() {
  try {
    const user = await window.LoteriaAuth.ready();
    if (user) await enterApp(user);
    else showAuthScreen();
  } catch (error) {
    console.error("No se pudo iniciar sesión o cargar los datos", error);
    showAuthScreen();
    setAuthError("No se pudo iniciar sesión o cargar los datos. Comprueba la conexión e inténtalo de nuevo.");
  }
})();
