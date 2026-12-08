const roles = {
  client: { name: "Client", level: 0 },
  vip: { name: "VIP", level: 1 },
  technicien: { name: "Technicien", level: 2 },
  admin: { name: "Administrateur", level: 3 },
  dev: { name: "Développeur", level: 4 }
};

const defaultAccountProfiles = [
  { username: "cli", name: "Compte Client", email: "client@example.test", phone: "+33 6 00 00 00 01", created: "2026-09-12", role: "client" },
  { username: "vip", name: "Compte VIP", email: "vip@example.test", phone: "+33 6 00 00 00 02", created: "2026-09-18", role: "vip" },
  { username: "tech", name: "Compte Technicien", email: "technicien@example.test", phone: "+33 6 00 00 00 03", created: "2026-10-02", role: "technicien" },
  { username: "admin", name: "Compte Administrateur", email: "admin@example.test", phone: "+33 6 00 00 00 04", created: "2026-10-05", role: "admin" },
  { username: "dev", name: "Compte Développeur", email: "developpeur@example.test", phone: "+33 6 00 00 00 05", created: "2026-10-06", role: "dev" }
];

const ingredients = [
  { id: "goutte1", name: "Goutte 1", color: "#e21b23" },
  { id: "goutte2", name: "Goutte 2", color: "#e89c30" },
  { id: "goutte3", name: "Goutte 3", color: "#e6ce44" },
  { id: "goutte4", name: "Goutte 4", color: "#6ca85b" },
  { id: "goutte5", name: "Goutte 5", color: "#4d91c7" },
  { id: "goutte6", name: "Goutte 6", color: "#945aa5" },
  { id: "eau", name: "Eau", color: "#54bce8" }
];

const menuItems = [
  { label: "Carte du jour", file: "espace.html", role: "client" },
  { label: "Créer mon verre", file: "creer-verre.html", role: "client" },
  { label: "Verres enregistrés", file: "verres-enregistres.html", role: "vip" },
  { label: "Configuration des boissons", file: "boissons.html", role: "technicien" },
  { label: "Comptes et statistiques", file: "statistiques.html", role: "admin" },
  { label: "Espace équipe", file: "equipe.html", role: "technicien" },
  { label: "Journaux des actions", file: "logs.html", role: "admin" }
];

function getData(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveData(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

// Les onglets de cette origine partagent le même inventaire de démonstration.
async function withInventoryLock(update) {
  if (navigator.locks) return navigator.locks.request("dosageV3Inventory", update);
  return update();
}

function saveInventoryChanges(entries) {
  const previous = entries.map(([key]) => localStorage.getItem(key));
  let written = 0;
  try {
    for (const [key, value] of entries) {
      saveData(key, value);
      written++;
    }
  } catch (error) {
    for (let index = written - 1; index >= 0; index--) {
      const key = entries[index][0];
      if (previous[index] === null) localStorage.removeItem(key);
      else localStorage.setItem(key, previous[index]);
    }
    throw error;
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function getUser() {
  try {
    const user = JSON.parse(sessionStorage.getItem("dosageV3User") || "null");
    const current = loadAccountProfiles().find(profile => profile.username === user?.username);
    return current ? { username: current.username, role: current.role } : null;
  } catch {
    return null;
  }
}

function hasRole(userRole, requiredRole) {
  return Boolean(
    roles[userRole] &&
    roles[requiredRole] &&
    roles[userRole].level >= roles[requiredRole].level
  );
}

function addLog(action) {
  const user = getUser();
  const logs = getData("dosageV3Logs");

  logs.unshift({
    action,
    user: user ? user.username : "visiteur",
    date: new Date().toLocaleString("fr-FR")
  });

  saveData("dosageV3Logs", logs);
}

function showList(element, items, emptyText, getContent) {
  if (!element) return;

  element.innerHTML = "";

  if (!items.length) {
    element.innerHTML = `<p class="empty-message">${escapeHTML(emptyText)}</p>`;
    return;
  }

  items.forEach(function (item) {
    const row = document.createElement("article");
    row.className = "list-item";
    row.innerHTML = getContent(item);
    element.appendChild(row);
  });
}

function loadAccountProfiles() {
  const saved = getData("dosageV3Accounts");

  return defaultAccountProfiles.map(function (profile) {
    const updated = saved.find(item => item.username === profile.username);

    return updated && roles[updated.role]
      ? { ...profile, role: updated.role }
      : { ...profile };
  });
}

let accountProfiles = loadAccountProfiles();

function setupLogin() {
  const selector = document.querySelector("#demo-account");
  if (!selector) return;

  for (const { username, role, name } of accountProfiles) {
    selector.add(new Option(name + " · " + roles[role].name, username));
  }
  selector.form.addEventListener("submit", event => {
    event.preventDefault();
    const profile = loadAccountProfiles().find(item => item.username === selector.value);
    if (!profile) return;
    sessionStorage.setItem("dosageV3User", JSON.stringify({
      username: profile.username, role: profile.role
    }));
    addLog("Ouverture d’une session fictive");
    location.href = "espace.html";
  });
}

function setupProtectedPage() {
  const requiredRole = document.body.dataset.role;
  if (!requiredRole) return;

  const user = getUser();

  if (!user) {
    window.location.href = "connexion.html";
    return;
  }

  if (!hasRole(user.role, requiredRole)) {
    alert("Tu n’as pas le grade nécessaire pour accéder à cette page.");
    window.location.href = "espace.html";
    return;
  }

  const label = document.querySelector("#user-label");
  if (label) label.textContent = `${user.username} · ${roles[user.role].name}`;

  const sidebar = document.querySelector("#sidebar-nav");
  if (sidebar) {
    sidebar.setAttribute("aria-label", "Navigation de l’espace projet");
    const currentPage = window.location.pathname.split("/").pop();

    menuItems
      .filter(item => hasRole(user.role, item.role))
      .forEach(function (item) {
        const link = document.createElement("a");
        link.href = item.file;
        link.textContent = item.label;

        if (item.file === currentPage) {
          link.classList.add("active");
          link.setAttribute("aria-current", "page");
        }
        sidebar.appendChild(link);
      });
  }

  const logout = document.querySelector("#logout-link");
  if (logout) {
    logout.addEventListener("click", function (event) {
      event.preventDefault();
      addLog("Déconnexion");
      sessionStorage.removeItem("dosageV3User");
      window.location.href = "index.html";
    });
  }

  const gradeInfo = document.querySelector("#grade-info");
  if (gradeInfo) gradeInfo.textContent = roles[user.role].name;
}

function setupAccountDashboard() {
  const list = document.querySelector("#account-list");
  if (!list) return;

  const search = document.querySelector("#account-search");
  const roleFilter = document.querySelector("#account-role-filter");
  const sortButton = document.querySelector("#account-sort");
  let selectedUsername = accountProfiles[0]?.username || null;
  let reverseSort = false;

  function renderMetrics() {
    const counts = { client: 0, vip: 0, technicien: 0, admin: 0, dev: 0 };

    accountProfiles.forEach(account => {
      if (counts[account.role] !== undefined) counts[account.role]++;
    });

    document.querySelector("#metric-total").textContent = accountProfiles.length;
    Object.keys(counts).forEach(role => {
      document.querySelector(`#metric-${role}`).textContent = counts[role];
    });

    const breakdown = document.querySelector("#role-breakdown");
    breakdown.innerHTML = Object.entries(roles).map(([key, role]) => {
      const count = counts[key] || 0;
      const percent = accountProfiles.length
        ? Math.round(count / accountProfiles.length * 100)
        : 0;

      return `<div class="role-bar-row">
        <span>${escapeHTML(role.name)}</span>
        <div class="role-bar"><span style="width:${percent}%"></span></div>
        <strong>${count}</strong>
      </div>`;
    }).join("");
  }

  function renderAccountList() {
    const query = search.value.trim().toLowerCase();
    const selectedRole = roleFilter.value;

    let visible = accountProfiles.filter(function (account) {
      const matchesText = [
        account.name,
        account.username,
        account.email,
        account.phone
      ].some(value => value.toLowerCase().includes(query));

      return matchesText &&
        (selectedRole === "tous" || account.role === selectedRole);
    });

    visible.sort((a, b) => a.name.localeCompare(b.name, "fr"));
    if (reverseSort) visible.reverse();

    document.querySelector("#account-count").textContent =
      `${visible.length} compte${visible.length > 1 ? "s" : ""} affiché${visible.length > 1 ? "s" : ""}`;

    list.innerHTML = "";

    if (!visible.length) {
      list.innerHTML = '<p class="empty-message">Aucun compte trouvé.</p>';
      return;
    }

    visible.forEach(function (account) {
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "account-card" +
        (account.username === selectedUsername ? " selected" : "");
      button.dataset.accountUsername = account.username;

      const initials = account.name
        .split(/\s+/)
        .map(part => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

      button.innerHTML = `
        <span class="account-initials">${escapeHTML(initials)}</span>
        <span>
          <span class="account-card-name">${escapeHTML(account.name)}</span>
          <span class="account-card-meta">Identifiant : ${escapeHTML(account.username)}</span>
          <span class="grade-chip">${escapeHTML(roles[account.role].name)}</span>
        </span>
      `;

      list.appendChild(button);
    });
  }

  function renderAccountDetail() {
    const panel = document.querySelector("#account-detail");
    const account = accountProfiles.find(item => item.username === selectedUsername);

    if (!account) {
      panel.innerHTML = '<p class="empty-message">Sélectionne un compte dans la liste.</p>';
      return;
    }

    panel.innerHTML = `
      <h3 class="detail-name">${escapeHTML(account.name)}</h3>
      <div class="detail-row">
        <span>Identifiant</span><strong>${escapeHTML(account.username)}</strong>
      </div>
      <div class="detail-row">
        <span>Création</span>
        <strong>${new Date(account.created + "T12:00:00").toLocaleDateString("fr-FR")}</strong>
      </div>
      <div class="detail-row">
        <span>E-mail</span>
        <a href="mailto:${escapeHTML(account.email)}">${escapeHTML(account.email)}</a>
      </div>
      <div class="detail-row">
        <span>Téléphone</span><strong>${escapeHTML(account.phone)}</strong>
      </div>
      <div class="role-editor">
        <label for="selected-account-role">Modifier le grade</label>
        <select id="selected-account-role">
          ${Object.entries(roles).map(([key, role]) =>
            `<option value="${key}"${account.role === key ? " selected" : ""}>` +
            `${escapeHTML(role.name)}</option>`
          ).join("")}
        </select>
      </div>
    `;

    const editor = document.querySelector("#selected-account-role");
    const operator = getUser();
    const mayEdit = operator && operator.username !== account.username &&
      roles[operator.role].level > roles[account.role].level;
    editor.disabled = !mayEdit;
    for (const option of editor.options) {
      option.disabled = roles[option.value].level >= roles[operator?.role]?.level;
    }
    editor.addEventListener("change", function (event) {
        if (!mayEdit || !roles[event.target.value] ||
            roles[event.target.value].level >= roles[getUser()?.role]?.level) return;
        account.role = event.target.value;

        saveData("dosageV3Accounts", accountProfiles.map(item => ({
          username: item.username,
          role: item.role
        })));

        addLog(`Modification du grade de ${account.username}`);
        renderMetrics();
        renderAccountList();
        renderAccountDetail();
      });
  }

  list.addEventListener("click", function (event) {
    const card = event.target.closest("[data-account-username]");
    if (!card) return;

    selectedUsername = card.dataset.accountUsername;
    renderAccountList();
    renderAccountDetail();
  });

  search.addEventListener("input", renderAccountList);
  roleFilter.addEventListener("change", renderAccountList);

  sortButton.addEventListener("click", function () {
    reverseSort = !reverseSort;
    renderAccountList();
  });

  renderMetrics();
  renderAccountList();
  renderAccountDetail();
}

function setupSavedGlasses() {
  const list = document.querySelector("#saved-glass-list");
  if (!list) return;

  const glasses = getData("dosageV3Glasses").filter(glass => glass.saved && glass.createdBy === getUser()?.username);

  showList(
    list,
    glasses,
    "Aucun verre enregistré.",
    glass =>
      `<div><strong>${escapeHTML(glass.name)}</strong>` +
      `<p>${Number(glass.volume)} ml</p></div><a href="creer-verre.html?verre=${encodeURIComponent(glass.id)}">Ouvrir la recette</a>`
  );
}

function setupStatistics() {
  const total = document.querySelector("#stat-glasses");
  if (!total) return;

  const glasses = getData("dosageV3Glasses");
  const drinks = getData("dosageV3BottleConfigs").filter(tank => tank.name);
  const announcements = getData("dosageV3Announcements");

  total.textContent = glasses.length;
  document.querySelector("#stat-saved").textContent =
    glasses.filter(glass => glass.saved).length;
  document.querySelector("#stat-drinks").textContent = drinks.length;
  document.querySelector("#stat-announcements").textContent = announcements.length;
}

function setupLogs() {
  const list = document.querySelector("#log-list");
  if (!list) return;

  const filters = document.querySelector("#log-filters");
  const search = document.querySelector("#log-search");
  const user = document.querySelector("#log-user");
  const count = document.querySelector("#log-count");
  const logs = getData("dosageV3Logs");
  for (const name of [...new Set(logs.map(log => log.user))].sort()) {
    user.add(new Option(name, name));
  }
  function render() {
    const query = search.value.trim().toLocaleLowerCase("fr-FR");
    const results = logs.filter(log =>
      (!user.value || user.value === log.user) &&
      (!query || log.action.toLocaleLowerCase("fr-FR").includes(query))
    );
    count.textContent = results.length + " action(s) affichée(s) sur " + logs.length;
    showList(list, results, logs.length ? "Aucune action ne correspond aux filtres." : "Aucune action enregistrée.",
      log => '<div><strong>' + escapeHTML(log.action) + '</strong><p>' +
        escapeHTML(log.user) + ' · ' + escapeHTML(log.date) + '</p></div>');
  }
  filters.addEventListener("input", render);
  filters.addEventListener("submit", event => event.preventDefault());
  filters.addEventListener("reset", () => setTimeout(render, 0));
  render();
}

/* Animation interactive de la page d’accueil */

function setupHeroCanvas() {
  const canvas = document.querySelector("#hero-canvas");
  if (!canvas) return;

  const context = canvas.getContext("2d");
  const hero = canvas.closest(".hero");
  const modeButtons = document.querySelectorAll(".mode-button");
  const modeDescription = document.querySelector("#mode-description");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const descriptions = {
    constellation: "Déplace la souris pour attirer les points et relier les particules.",
    atelier: "Survole la grille : les points proches du curseur s’illuminent.",
    flux: "Le curseur dévie le flux de particules.",
    vie: "Les particules pulsent et réagissent à la position de la souris.",
    onde: "Déplace la souris pour modifier les ondes."
  };

  let width = 0;
  let height = 0;
  let mode = "constellation";
  let pointer = { x: -1000, y: -1000 };
  let animationId = null;
  let particles = [];

  function resize() {
    const rect = hero.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const count = Math.max(35, Math.min(100, Math.round(width * height / 8500)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      phase: Math.random() * Math.PI * 2,
      size: 1 + Math.random() * 1.6
    }));
  }

  function moveParticles() {
    particles.forEach(function (particle) {
      let dx = particle.x - pointer.x;
      let dy = particle.y - pointer.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < 140 && distance > 0) {
        const force = (140 - distance) / 140;
        particle.vx += (dx / distance) * force * 0.025;
        particle.vy += (dy / distance) * force * 0.025;
      }

      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vx *= 0.995;
      particle.vy *= 0.995;

      if (particle.x < 0 || particle.x > width) particle.vx *= -1;
      if (particle.y < 0 || particle.y > height) particle.vy *= -1;

      particle.x = Math.max(0, Math.min(width, particle.x));
      particle.y = Math.max(0, Math.min(height, particle.y));
      particle.phase += 0.025;
    });
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    moveParticles();

    if (mode === "onde") {
      for (let row = 0; row < 7; row++) {
        context.beginPath();

        for (let x = 0; x <= width; x += 8) {
          const distance = Math.abs(x - pointer.x);
          const influence = Math.max(0, 1 - distance / 260);
          const y = height * (0.16 + row * 0.12) +
            Math.sin(x * 0.012 + row * 0.8 + performance.now() * 0.001) *
            (10 + influence * 32);

          if (x === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }

        context.strokeStyle = row % 2 ? "rgba(226,27,35,.14)" : "rgba(255,255,255,.11)";
        context.lineWidth = 1;
        context.stroke();
      }
    } else {
      particles.forEach(function (particle, index) {
        const dx = particle.x - pointer.x;
        const dy = particle.y - pointer.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const nearMouse = distance < 145;

        if (mode === "constellation") {
          particles.slice(index + 1).forEach(function (other) {
            const x = particle.x - other.x;
            const y = particle.y - other.y;
            const gap = Math.sqrt(x * x + y * y);

            if (gap < 115) {
              context.beginPath();
              context.moveTo(particle.x, particle.y);
              context.lineTo(other.x, other.y);
              context.strokeStyle = `rgba(226,27,35,${(1 - gap / 115) * 0.3})`;
              context.stroke();
            }
          });
        }

        if (mode === "atelier") {
          context.fillStyle = nearMouse ? "#e21b23" : "rgba(220,220,220,.38)";
          context.fillRect(particle.x - 3, particle.y - 3, 6, 6);
        } else if (mode === "flux") {
          context.beginPath();
          context.moveTo(particle.x, particle.y);
          context.lineTo(particle.x - particle.vx * 16, particle.y - particle.vy * 16);
          context.strokeStyle = nearMouse ? "rgba(226,27,35,.8)" : "rgba(210,210,210,.3)";
          context.stroke();
        } else if (mode === "vie") {
          const radius = particle.size + (Math.sin(particle.phase) + 1) * 1.7;
          context.beginPath();
          context.arc(particle.x, particle.y, nearMouse ? radius + 2 : radius, 0, Math.PI * 2);
          context.strokeStyle = nearMouse ? "rgba(226,27,35,.8)" : "rgba(235,235,235,.45)";
          context.stroke();
        } else {
          context.beginPath();
          context.arc(particle.x, particle.y, nearMouse ? 3.5 : particle.size, 0, Math.PI * 2);
          context.fillStyle = nearMouse ? "#ff5259" : "rgba(235,235,235,.58)";
          context.fill();
        }

        if (nearMouse && mode !== "vie" && mode !== "onde") {
          context.beginPath();
          context.arc(particle.x, particle.y, 4 + (145 - distance) * 0.035, 0, Math.PI * 2);
          context.strokeStyle = `rgba(226,27,35,${(1 - distance / 145) * 0.5})`;
          context.stroke();
        }
      });
    }

    if (!reducedMotion) animationId = requestAnimationFrame(draw);
  }

  hero.addEventListener("pointermove", function (event) {
    const rect = hero.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });

  hero.addEventListener("pointerleave", function () {
    pointer = { x: -1000, y: -1000 };
  });

  modeButtons.forEach(function (button) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    button.addEventListener("click", function () {
      mode = button.dataset.mode;
      modeButtons.forEach(item => {
        item.classList.toggle("active", item === button);
        item.setAttribute("aria-pressed", String(item === button));
      });
      if (reducedMotion) draw();
      modeDescription.textContent = descriptions[mode];
    });
  });

  resize();
  window.addEventListener("resize", resize);
  draw();

  if (reducedMotion && animationId) cancelAnimationFrame(animationId);
}

document.addEventListener("DOMContentLoaded", function () {
  accountProfiles = loadAccountProfiles();

  setupLogin();
  setupProtectedPage();
  if (document.body.dataset.role && !hasRole(getUser()?.role, document.body.dataset.role)) return;
  setupAccountDashboard();
  setupSavedGlasses();

  setupStatistics();
  setupLogs();
  setupHeroCanvas();
});