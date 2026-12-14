const STORAGE_KEY = "job-application-tracker:v1";
const THEME_KEY = "job-application-tracker:theme";
const STATUSES = ["applied", "interview", "offer", "rejected"];

const STATUS_LABELS = {
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

// Shown when there are no applications at all
const EMPTY_MESSAGES = {
  applied: "No applications yet. Add one above.",
  interview: "Nothing scheduled.",
  offer: "No offers yet.",
  rejected: "Nothing here.",
};

const NO_MATCH_MESSAGE = "No matches for these filters.";

// Single source of truth: the board is always rebuilt from this array.
let applications = [];
let editingId = null;          // id of the card being edited, or null
let confirmingDeleteId = null; // id of the card asking "Delete?", or null
let draggedId = null;          // id of the card currently being dragged, or null

// Current search and filter settings (always read from the controls on the page)
const filters = { search: "", status: "all", date: "all" };

// Page elements
const form = document.getElementById("application-form");
const formHeading = document.getElementById("form-heading");
const companyInput = document.getElementById("company");
const roleInput = document.getElementById("role");
const linkInput = document.getElementById("link");
const dateInput = document.getElementById("date");
const statusInput = document.getElementById("status");
const notesInput = document.getElementById("notes");
const submitBtn = document.getElementById("submit-btn");
const cancelEditBtn = document.getElementById("cancel-edit");
const errorBox = document.getElementById("form-error");
const storageNotice = document.getElementById("storage-notice");
const board = document.getElementById("board");

const searchInput = document.getElementById("search");
const statusFilter = document.getElementById("filter-status");
const dateFilter = document.getElementById("filter-date");
const clearFiltersBtn = document.getElementById("clear-filters");
const resultCount = document.getElementById("result-count");

const statTotal = document.getElementById("stat-total");
const statInterviews = document.getElementById("stat-interviews");
const statResponse = document.getElementById("stat-response");
const statWeek = document.getElementById("stat-week");

const themeToggle = document.getElementById("theme-toggle");

// Hidden live region so screen readers hear when a card moves
const liveRegion = document.createElement("p");
liveRegion.className = "visually-hidden";
liveRegion.setAttribute("role", "status");
liveRegion.setAttribute("aria-live", "polite");
document.body.append(liveRegion);

// Tag each column with its status so drop handlers know where a card landed
STATUSES.forEach((status) => {
  document.getElementById("list-" + status).closest(".column").dataset.status = status;
});

/* ---------- Helpers ---------- */

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Builds YYYY-MM-DD from a Date, using the user's local time zone
function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function todayString() {
  return toDateString(new Date());
}

function daysAgoString(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return toDateString(date);
}

function formatDate(dateString) {
  const date = new Date(dateString + "T00:00:00");
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function announce(message) {
  liveRegion.textContent = message;
}

function scrollBehavior() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/* ---------- Theme (light / dark) ---------- */

function getTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (error) {
    console.error("Could not save theme:", error);
  }
}

function handleThemeToggle() {
  const next = getTheme() === "dark" ? "light" : "dark";
  setTheme(next);
  saveTheme(next);
}

/* ---------- Storage ---------- */

function showStorageNotice(message) {
  storageNotice.textContent = message;
  storageNotice.hidden = false;
}

function clearStorageNotice() {
  storageNotice.hidden = true;
  storageNotice.textContent = "";
}

function normalizeApplication(item) {
  if (!item || typeof item !== "object") return null;
  if (typeof item.id !== "string" || !item.id) return null;
  if (typeof item.company !== "string" || !item.company) return null;
  if (typeof item.role !== "string" || !item.role) return null;
  if (!STATUSES.includes(item.status)) return null;

  return {
    id: item.id,
    company: item.company,
    role: item.role,
    link: typeof item.link === "string" ? item.link : "",
    status: item.status,
    date: typeof item.date === "string" && item.date ? item.date : todayString(),
    notes: typeof item.notes === "string" ? item.notes : "",
  };
}

function loadApplications() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeApplication).filter(Boolean);
  } catch (error) {
    console.error("Could not load saved applications:", error);
    showStorageNotice(
      "Your saved applications couldn't be loaded. You can keep working, but new changes may not be saved."
    );
    return [];
  }
}

function saveApplications() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
    clearStorageNotice();
    return true;
  } catch (error) {
    console.error("Could not save applications:", error);
    showStorageNotice(
      "Your changes couldn't be saved in this browser. They will be lost when you close or refresh the page."
    );
    return false;
  }
}

/* ---------- Search and filters ---------- */

function readFilters() {
  filters.search = searchInput.value;
  filters.status = statusFilter.value;
  filters.date = dateFilter.value;
}

function filtersActive() {
  return (
    filters.search.trim() !== "" ||
    filters.status !== "all" ||
    filters.date !== "all"
  );
}

function matchesFilters(app) {
  const query = filters.search.trim().toLowerCase();
  if (
    query &&
    !app.company.toLowerCase().includes(query) &&
    !app.role.toLowerCase().includes(query)
  ) {
    return false;
  }

  if (filters.status !== "all" && app.status !== filters.status) {
    return false;
  }

  if (filters.date !== "all") {
    const days = Number(filters.date);
    // "Last 7 days" means today and the 6 days before it
    if (app.date < daysAgoString(days - 1) || app.date > todayString()) {
      return false;
    }
  }

  return true;
}

function handleFilterChange() {
  readFilters();
  render();
}

function handleClearFilters() {
  searchInput.value = "";
  statusFilter.value = "all";
  dateFilter.value = "all";
  readFilters();
  render();
  searchInput.focus();
}

function renderResultCount(visibleCount) {
  const total = applications.length;
  const noun = total === 1 ? "application" : "applications";

  if (total === 0) {
    resultCount.textContent = "";
  } else if (filtersActive()) {
    resultCount.textContent = "Showing " + visibleCount + " of " + total + " " + noun;
  } else {
    resultCount.textContent = total + " " + noun;
  }

  clearFiltersBtn.hidden = !filtersActive();
}

/* ---------- Stats ---------- */

// Stats always cover ALL applications, not just the ones passing the filters.
function renderStats() {
  const total = applications.length;
  const interviews = applications.filter((app) => app.status === "interview").length;
  const responded = applications.filter((app) => app.status !== "applied").length;

  const weekStart = daysAgoString(6); // today and the 6 days before it
  const today = todayString();
  const thisWeek = applications.filter(
    (app) => app.date >= weekStart && app.date <= today
  ).length;

  statTotal.textContent = total;
  statInterviews.textContent = interviews;
  statResponse.textContent = total ? Math.round((responded / total) * 100) + "%" : "—";
  statWeek.textContent = thisWeek;
}

/* ---------- Rendering ---------- */

function createButton(label, action, className, ariaLabel) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.dataset.action = action;
  button.className = className;
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
  return button;
}

function createMoveControl(app) {
  const wrapper = document.createElement("div");
  wrapper.className = "card-move";

  const selectId = "move-" + app.id;

  const label = document.createElement("label");
  label.htmlFor = selectId;
  label.textContent = "Move to";

  const select = document.createElement("select");
  select.id = selectId;
  select.dataset.action = "move";
  select.setAttribute("aria-label", "Move " + app.company + " to another stage");

  STATUSES.forEach((status) => {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = STATUS_LABELS[status];
    option.selected = status === app.status;
    select.append(option);
  });

  wrapper.append(label, select);
  return wrapper;
}

function createCard(app) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.id = app.id;

  // Cards can be dragged unless they're asking "Delete this application?"
  card.draggable = app.id !== confirmingDeleteId;

  if (app.id === editingId) card.classList.add("is-editing");
  if (app.id === confirmingDeleteId) card.classList.add("is-confirming");

  const company = document.createElement("h3");
  company.textContent = app.company;

  const role = document.createElement("p");
  role.className = "card-role";
  role.textContent = app.role;

  const date = document.createElement("p");
  date.className = "card-meta";
  date.textContent = "Applied " + formatDate(app.date);

  card.append(company, role, date);

  if (app.link) {
    const link = document.createElement("a");
    link.href = app.link;
    link.textContent = "View posting";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "card-link";
    link.draggable = false;
    card.append(link);
  }

  if (app.notes) {
    const notes = document.createElement("p");
    notes.className = "card-notes";
    notes.textContent = app.notes;
    card.append(notes);
  }

  if (app.id === confirmingDeleteId) {
    // Confirmation step built into the card
    const question = document.createElement("p");
    question.className = "confirm-text";
    question.textContent = "Delete this application?";

    const actions = document.createElement("div");
    actions.className = "card-actions";
    actions.append(
      createButton("Delete", "confirm-delete", "btn btn-danger btn-small"),
      createButton("Cancel", "cancel-delete", "btn btn-secondary btn-small")
    );

    card.append(question, actions);
  } else {
    card.append(createMoveControl(app));

    const actions = document.createElement("div");
    actions.className = "card-actions";
    actions.append(
      createButton("Edit", "edit", "btn btn-secondary btn-small", "Edit " + app.company),
      createButton("Delete", "delete", "btn btn-secondary btn-small", "Delete " + app.company)
    );
    card.append(actions);
  }

  return card;
}

// Picks the right empty-state text for a column
function emptyMessage(status) {
  const hiddenByFilters =
    filtersActive() && applications.some((app) => app.status === status);

  if (hiddenByFilters) return NO_MATCH_MESSAGE;
  if (applications.length === 0) return EMPTY_MESSAGES[status];
  return "Nothing in " + STATUS_LABELS[status] + " yet. Drag a card here or use Move to.";
}

// Rebuilds the whole page from the `applications` array and the current filters.
// Call this after every change to the data or the filters.
function render() {
  const visible = applications.filter(matchesFilters);

  STATUSES.forEach((status) => {
    const list = document.getElementById("list-" + status);
    const items = visible.filter((app) => app.status === status);

    list.replaceChildren();

    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = emptyMessage(status);
      list.append(empty);
    } else {
      items.forEach((app) => list.append(createCard(app)));
    }

    list.closest(".column").querySelector(".count").textContent = items.length;
  });

  renderResultCount(visible.length);
  renderStats();
}

function focusInCard(id, selector) {
  const element = board.querySelector('.card[data-id="' + id + '"] ' + selector);
  if (element) element.focus();
}

/* ---------- Moving cards (used by drag and drop AND the dropdown) ---------- */

function moveApplication(id, newStatus) {
  const app = applications.find((item) => item.id === id);
  if (!app || !STATUSES.includes(newStatus) || app.status === newStatus) {
    return false;
  }

  app.status = newStatus;

  // Put the card at the end of the array so it lands at the bottom of its new column
  applications = applications.filter((item) => item.id !== id);
  applications.push(app);

  // If this card is open in the edit form, keep the form's status in sync
  if (editingId === id) statusInput.value = newStatus;

  saveApplications();
  render();
  announce("Moved " + app.company + " to " + STATUS_LABELS[newStatus] + ".");
  return true;
}

/* ---------- Form helpers ---------- */

function showError(message, field) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  field.classList.add("invalid");
  field.focus();
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = "";
  form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
}

function resetFormToAddMode() {
  editingId = null;
  form.reset();
  dateInput.value = todayString();
  statusInput.value = "applied";
  formHeading.textContent = "Add an application";
  submitBtn.textContent = "Add application";
  cancelEditBtn.hidden = true;
  clearError();
}

function startEditing(id) {
  const app = applications.find((item) => item.id === id);
  if (!app) return;

  editingId = id;
  confirmingDeleteId = null;

  companyInput.value = app.company;
  roleInput.value = app.role;
  linkInput.value = app.link;
  dateInput.value = app.date;
  statusInput.value = app.status;
  notesInput.value = app.notes;

  formHeading.textContent = "Edit application";
  submitBtn.textContent = "Save changes";
  cancelEditBtn.hidden = false;
  clearError();

  render();
  form.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  companyInput.focus();
}

/* ---------- Event handlers ---------- */

function handleSubmit(event) {
  event.preventDefault();
  clearError();

  const company = companyInput.value.trim();
  const role = roleInput.value.trim();
  const link = linkInput.value.trim();
  const date = dateInput.value || todayString();
  const status = statusInput.value;
  const notes = notesInput.value.trim();

  if (!company) {
    showError("Enter a company name.", companyInput);
    return;
  }
  if (!role) {
    showError("Enter the role you applied for.", roleInput);
    return;
  }
  if (link && !/^https?:\/\//i.test(link)) {
    showError("The link must start with http:// or https://", linkInput);
    return;
  }

  const existing = editingId
    ? applications.find((item) => item.id === editingId)
    : null;

  if (existing) {
    existing.company = company;
    existing.role = role;
    existing.link = link;
    existing.date = date;
    existing.status = status;
    existing.notes = notes;
  } else {
    applications.push({
      id: createId(),
      company,
      role,
      link,
      status,
      date,
      notes,
    });
  }

  resetFormToAddMode();
  saveApplications();
  render();
  companyInput.focus();
}

function handleBoardClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const card = button.closest(".card");
  if (!card) return;

  const id = card.dataset.id;
  const action = button.dataset.action;

  if (action === "edit") {
    startEditing(id);
  } else if (action === "delete") {
    confirmingDeleteId = id;
    render();
    focusInCard(id, '[data-action="cancel-delete"]');
  } else if (action === "cancel-delete") {
    confirmingDeleteId = null;
    render();
    focusInCard(id, '[data-action="delete"]');
  } else if (action === "confirm-delete") {
    applications = applications.filter((item) => item.id !== id);
    confirmingDeleteId = null;
    if (editingId === id) resetFormToAddMode();
    saveApplications();
    render();
  }
}

// "Move to" dropdown (fallback for phones and keyboard users)
function handleBoardChange(event) {
  const select = event.target.closest('select[data-action="move"]');
  if (!select) return;

  const card = select.closest(".card");
  if (!card) return;

  const id = card.dataset.id;
  if (moveApplication(id, select.value)) {
    // render() rebuilt the card, so put focus back on its dropdown
    // (if the filters now hide the card, there is nothing to focus)
    focusInCard(id, 'select[data-action="move"]');
  }
}

function handleCancelEdit() {
  resetFormToAddMode();
  render();
}

// Esc cancels an edit in progress
function handleFormKeydown(event) {
  if (event.key === "Escape" && editingId) {
    handleCancelEdit();
  }
}

/* ---------- Drag and drop ---------- */

function clearDragState() {
  draggedId = null;
  board.querySelectorAll(".is-dragging").forEach((el) => el.classList.remove("is-dragging"));
  board.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
}

function handleDragStart(event) {
  const card = event.target.closest && event.target.closest(".card");
  if (!card) return;

  draggedId = card.dataset.id;
  event.dataTransfer.effectAllowed = "move";
  // Firefox needs data to be set or the drag won't start
  event.dataTransfer.setData("text/plain", draggedId);

  // Only add a class here. Re-rendering now would remove the card and cancel the drag.
  card.classList.add("is-dragging");
}

function handleDragOver(event) {
  if (!draggedId) return; // ignore drags that didn't start from a card

  const column = event.target.closest(".column");
  if (!column) return;

  event.preventDefault(); // this is what allows a drop here
  event.dataTransfer.dropEffect = "move";
  column.classList.add("drag-over");
}

function handleDragLeave(event) {
  const column = event.target.closest(".column");
  if (column && !column.contains(event.relatedTarget)) {
    column.classList.remove("drag-over");
  }
}

function handleDrop(event) {
  if (!draggedId) return;

  const column = event.target.closest(".column");
  if (!column) return;

  event.preventDefault();

  const id = draggedId;
  clearDragState(); // do this first: render() will remove the dragged card from the page
  moveApplication(id, column.dataset.status);
}

board.addEventListener("click", handleBoardClick);
board.addEventListener("change", handleBoardChange);
board.addEventListener("dragstart", handleDragStart);
board.addEventListener("dragover", handleDragOver);
board.addEventListener("dragleave", handleDragLeave);
board.addEventListener("drop", handleDrop);
board.addEventListener("dragend", clearDragState); // drag cancelled or dropped outside a column

form.addEventListener("submit", handleSubmit);
form.addEventListener("input", clearError);
form.addEventListener("keydown", handleFormKeydown);
cancelEditBtn.addEventListener("click", handleCancelEdit);

searchInput.addEventListener("input", handleFilterChange);
statusFilter.addEventListener("change", handleFilterChange);
dateFilter.addEventListener("change", handleFilterChange);
clearFiltersBtn.addEventListener("click", handleClearFilters);

themeToggle.addEventListener("click", handleThemeToggle);

/* ---------- Start ---------- */

setTheme(getTheme()); // the <head> script already chose the theme; this syncs the toggle button
applications = loadApplications();
resetFormToAddMode(); // also clears values some browsers restore after a refresh
readFilters();
render();