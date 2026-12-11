const STORAGE_KEY = "job-application-tracker:v1";
const STATUSES = ["applied", "interview", "offer", "rejected"];

const EMPTY_MESSAGES = {
  applied: "No applications yet. Add one above.",
  interview: "Nothing scheduled.",
  offer: "No offers yet.",
  rejected: "Nothing here.",
};

// Single source of truth: the board is always rebuilt from this array.
let applications = [];
let editingId = null;          // id of the card being edited, or null
let confirmingDeleteId = null; // id of the card asking "Delete?", or null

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

/* ---------- Helpers ---------- */

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayString() {
  // YYYY-MM-DD in the user's local time zone
  return new Date().toLocaleDateString("en-CA");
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

function createCard(app) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.id = app.id;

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

// Rebuilds the whole board from the `applications` array.
// Call this after every change to the data.
function render() {
  STATUSES.forEach((status) => {
    const list = document.getElementById("list-" + status);
    const items = applications.filter((app) => app.status === status);

    list.replaceChildren();

    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = EMPTY_MESSAGES[status];
      list.append(empty);
    } else {
      items.forEach((app) => list.append(createCard(app)));
    }

    list.closest(".column").querySelector(".count").textContent = items.length;
  });
}

function focusInCard(id, action) {
  const button = board.querySelector(
    '.card[data-id="' + id + '"] [data-action="' + action + '"]'
  );
  if (button) button.focus();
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
  form.scrollIntoView({ behavior: "smooth", block: "start" });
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
    focusInCard(id, "cancel-delete");
  } else if (action === "cancel-delete") {
    confirmingDeleteId = null;
    render();
    focusInCard(id, "delete");
  } else if (action === "confirm-delete") {
    applications = applications.filter((item) => item.id !== id);
    confirmingDeleteId = null;
    if (editingId === id) resetFormToAddMode();
    saveApplications();
    render();
  }
}

function handleCancelEdit() {
  resetFormToAddMode();
  render();
}

form.addEventListener("submit", handleSubmit);
form.addEventListener("input", clearError);
board.addEventListener("click", handleBoardClick);
cancelEditBtn.addEventListener("click", handleCancelEdit);

/* ---------- Start ---------- */

applications = loadApplications();
dateInput.value = todayString();
render();