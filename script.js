const STATUSES = ["applied", "interview", "offer", "rejected"];

const EMPTY_MESSAGES = {
  applied: "No applications yet. Add one above.",
  interview: "Nothing scheduled.",
  offer: "No offers yet.",
  rejected: "Nothing here.",
};

// Single source of truth: the board is always rebuilt from this array.
let applications = [];

const form = document.getElementById("application-form");
const errorBox = document.getElementById("form-error");
const dateInput = document.getElementById("date");

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayString() {
  // YYYY-MM-DD in the user's local time zone
  return new Date().toLocaleDateString("en-CA");
}

function formatDate(dateString) {
  const date = new Date(dateString + "T00:00:00");
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function createCard(app) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.id = app.id;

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

function handleSubmit(event) {
  event.preventDefault();
  clearError();

  const company = form.company.value.trim();
  const role = form.role.value.trim();
  const link = form.link.value.trim();
  const date = form.date.value || todayString();
  const notes = form.notes.value.trim();

  if (!company) {
    showError("Enter a company name.", form.company);
    return;
  }
  if (!role) {
    showError("Enter the role you applied for.", form.role);
    return;
  }
  if (link && !/^https?:\/\//i.test(link)) {
    showError("The link must start with http:// or https://", form.link);
    return;
  }

  applications.push({
    id: createId(),
    company,
    role,
    link,
    status: "applied",
    date,
    notes,
  });

  render();
  form.reset();
  dateInput.value = todayString();
  form.company.focus();
}

form.addEventListener("submit", handleSubmit);
form.addEventListener("input", clearError);

dateInput.value = todayString();
render();