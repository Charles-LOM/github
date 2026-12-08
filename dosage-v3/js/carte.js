"use strict";

const recipeKey = "dosageV3Catalogue";
const selectionKey = "dosageV3Selections";
const announcementKey = "dosageV3Announcements";
const favoritesKey = "dosageV3Favorites";
const personalKey = "dosageV3Glasses";
const select = selector => document.querySelector(selector);
const h = escapeHTML;
const recipes = () => getData(recipeKey);
const selections = () => getData(selectionKey);
const news = () => getData(announcementKey);
const canManage = () => hasRole(getUser()?.role, "technicien");

function localDate() {
  const today = new Date();
  return [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, "0")).join("-");
}

function dateLabel(iso) {
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { dateStyle: "medium" });
}

function seedDemo() {
  const tanks = [
    ["Citron", 1000, "yellow"], ["Mangue", 700, "orange"], ["Ananas", 700, "red"],
    ["Menthe", 400, "green"], ["Framboise", 180, "purple"], ["Gingembre", 60, "blue"]
  ];
  // Writing only missing keys preserves edits and the independent V1 namespace.
  const entries = [
    [bottleKey, tanks.map(([name, quantity, color]) => ({ name, quantity, color, capacity: 1000, density: "1.000" }))],
    [waterKey, { quantity: 1000, capacity: 1000, density: "1.000" }],
    [recipeKey, [
      { id: "jardin", name: "Le Jardin frais", notes: "Citron et menthe", amounts: { goutte1: 35, goutte4: 60, eau: 105 }, state: "visible", reason: "" },
      { id: "douceur", name: "Rouge douceur", notes: "Framboise et citron", amounts: { goutte1: 25, goutte5: 90, eau: 85 }, state: "visible", reason: "" },
      { id: "agrumes", name: "Agrumes pétillants", notes: "Citron et gingembre", amounts: { goutte1: 90, goutte6: 25, eau: 85 }, state: "visible", reason: "" },
      { id: "tropical", name: "Tropical doux", notes: "Mangue et ananas", amounts: { goutte2: 90, goutte3: 60, eau: 50 }, state: "visible", reason: "" }
    ]],
    [selectionKey, [{ id: "tropiques", name: "Soirée tropicale", start: localDate(), end: "", items: ["tropical", "jardin"] }]],
    [announcementKey, [{ id: "bienvenue", title: "Soirée tropicale", text: "Découvre la mangue et l’ananas dans la sélection du chef.", date: localDate(), theme: "tropiques" }]]
  ];
  for (const [key, value] of entries) {
    if (localStorage.getItem(key) === null) saveData(key, value);
  }
}

function published(selection) {
  const now = localDate();
  return selection.start <= now && (!selection.end || selection.end >= now);
}

function currentSelection() {
  const requested = new URLSearchParams(location.search).get("theme");
  const active = selections().filter(published);
  return active.find(item => item.id === requested) ||
    active.sort((a, b) => b.start.localeCompare(a.start)).at(0);
}

function availableRecipe(id) {
  const item = recipes().find(recipe => recipe.id === id);
  return item && item.state === "visible" ? item : null;
}

function tankNames() {
  const bottles = getData(bottleKey);
  return Object.fromEntries(ingredients.map((item, index) =>
    [item.id, item.id === "eau" ? "Eau" : bottles[index]?.name || item.name]));
}

function recipeReason(recipe) {
  return recipe.state === "disabled" ? recipe.reason : inspectService(recipe.amounts).reason;
}

function openSummary(recipe, recipeId, trigger) {
  const dialog = select("#recapitulatif");
  if (dialog.open) return;
  let pending = false;
  const { reason, used = [] } = inspectService(recipe.amounts);
  const rows = used.map(({ name, amount, available }) => `<tr>
    <th scope="row">${h(name)}</th><td>${amount}</td>
    <td>${available ?? "—"}</td><td>${!reason && available !== null ? available - amount : "—"}</td></tr>`).join("");
  dialog.innerHTML = `<h2 id="recap-title">Récapitulatif</h2>
    <p><strong>${h(recipe.name)}</strong> · ${exactVolume(recipe.amounts)} ml</p>
    <table class="stock-table"><caption>Quantités par liquide, en ml</caption>
      <thead><tr><th scope="col">Liquide</th><th scope="col">Dose</th><th scope="col">Stock</th><th scope="col">Après</th></tr></thead>
      <tbody>${rows}</tbody></table>
    <p role="status">${reason ? h(reason) + " Aucun stock débité." : "Seule la confirmation déduit les doses du stock de démonstration."}</p>
    <div class="v2-actions"><button type="button" data-confirm ${reason ? "disabled" : ""}>Confirmer le service simulé</button>
    <button type="button" class="button secondary" data-close>${select("#composer") ? "Revenir au dosage" : "Fermer"}</button></div>`;
  const close = dialog.querySelector("[data-close]");
  close.onclick = () => { if (!pending) dialog.close(); };
  dialog.oncancel = event => { if (pending) event.preventDefault(); };
  dialog.onclose = () => {
    if (trigger?.isConnected) trigger.focus();
    else if (trigger?.matches("[data-choice]")) {
      const replacement = [...document.querySelectorAll("[data-choice]")].find(button =>
        button.dataset.choice === trigger.dataset.choice && button.dataset.kind === trigger.dataset.kind && !button.disabled);
      (replacement || select(".carte-raccourcis a"))?.focus();
    }
  };
  dialog.querySelector("[data-confirm]").onclick = async event => {
    const button = event.currentTarget;
    if (pending || button.disabled) return;
    const status = dialog.querySelector('[role="status"]');
    pending = true;
    button.disabled = true;
    close.disabled = true;
    let served = false;
    try {
      const volume = await simulateService(recipe, recipeId);
      served = true;
      status.textContent = "Service simulé terminé · " + volume + " ml. Le stock a été mis à jour.";
      button.textContent = "Service terminé";
      close.textContent = "Fermer";
      refreshRecipePage();
      select("#composer")?.dispatchEvent(new Event("refreshstock"));
    } catch (error) {
      status.textContent = served ? "Service terminé. Recharge la page pour actualiser l’affichage."
        : error.message || "Impossible d’enregistrer le service.";
    } finally {
      pending = false;
      close.disabled = false;
      button.disabled = served;
      close.focus();
    }
  };
  dialog.showModal();
  close.focus();
}

function favoriteIds() {
  return getData(favoritesKey).filter(item => item.user === getUser()?.username).map(item => item.id);
}

function renderCard(recipe, favorites, use = "catalogue") {
  const reason = recipeReason(recipe);
  const id = encodeURIComponent(recipe.id || "");
  const favorite = favorites.includes(recipe.id);
  const links = use === "catalogue" ? `
    <a class="button secondary" href="creer-verre.html?recette=${id}">Personnaliser</a>
    <button class="button secondary" type="button" data-favorite="${id}" aria-pressed="${favorite}">${favorite ? "Retirer des favoris" : "Ajouter aux favoris"}</button>`
    : use === "own" ? `<a class="button secondary" href="creer-verre.html?verre=${id}">Modifier</a>
      <button class="button secondary" type="button" data-delete="${id}">Supprimer</button>` : "";
  return `<article class="chef-suggestion v2-card">
    <h3>${h(recipe.name)}</h3><p class="muted">${h(recipe.notes || "")}</p>
    <p class="v2-volume">${exactVolume(recipe.amounts)} ml</p>
    ${reason ? `<p class="v2-warning">${h(reason)}</p>` : ""}
    <div class="v2-actions">
      <button type="button" data-choice="${id}" data-kind="${use}" ${reason ? "disabled" : ""}>${use === "last" ? "Reprendre ce verre" : "Choisir ce verre"}</button>
      ${links}
    </div></article>`;
}

function lastGlass() {
  return getData(historyKey).find(item => item.servedBy === getUser()?.username);
}

function ownGlasses() {
  return getData(personalKey).filter(item => item.createdBy === getUser()?.username);
}

function renderNews(container) {
  const announcements = news().filter(item => item.date <= localDate())
    .sort((a, b) => b.date.localeCompare(a.date));
  container.innerHTML = announcements.map(item => {
    const theme = selections().find(entry => entry.id === item.theme);
    const themeLink = theme && published(theme) && getUser()
      ? `<a href="espace.html?theme=${encodeURIComponent(theme.id)}#suggestions-chef">Voir la sélection ${h(theme.name)}</a>`
      : theme ? `<p class="muted">${h(theme.name)} · à partir du ${dateLabel(theme.start)}</p>` : "";
    return `<article class="v2-news"><time datetime="${h(item.date)}">${dateLabel(item.date)}</time>
      <h3>${h(item.title)}</h3><p>${h(item.text)}</p>${themeLink}</article>`;
  }).join("") || "<p class='muted'>Aucune annonce pour le moment.</p>";
}

function refreshRecipePage() {
  const catalog = select("#suggestions-chef");
  if (catalog) {
    const theme = currentSelection();
    const favorites = favoriteIds();
    const visible = recipes().filter(recipe => recipe.state !== "hidden");
    const suggestions = theme ? theme.items.map(id => visible.find(item => item.id === id)).filter(Boolean) : visible;
    catalog.innerHTML = `<h2>Suggestions du chef</h2>${theme ? `<p class="eyebrow">${h(theme.name)}</p>` : ""}
      <div class="chef-suggestions">${suggestions.map(item => renderCard(item, favorites)).join("") || "<p>Aucune suggestion affichée.</p>"}</div>`;
    const liked = visible.filter(item => favorites.includes(item.id));
    select("#favoris-raccourci").textContent = "Mes favoris (" + liked.length + ")";
    select("#favoris").innerHTML = `<h2>Mes favoris</h2><div class="chef-suggestions">${liked.map(item => renderCard(item, favorites)).join("") || "<p>Aucun favori pour le moment.</p>"}</div>`;
    const last = lastGlass();
    const lastCard = !last ? "<p>Aucun service simulé pour ce compte.</p>"
      : last.recipeId && !availableRecipe(last.recipeId) ? "<p>Le dernier verre a été retiré de la carte.</p>"
      : renderCard(last, [], "last");
    select("#dernier-verre").innerHTML = "<h2>Mon dernier verre</h2>" + lastCard;
    const canRepeat = last && (!last.recipeId || availableRecipe(last.recipeId));
    const reason = canRepeat && recipeReason(last);
    select("#reprise-rapide").innerHTML = canRepeat ? `<div class="panel reprise-rapide">
      <div><strong>${h(last.name)}</strong> · ${exactVolume(last.amounts)} ml
      ${reason ? `<p class="v2-warning">${h(reason)}</p>` : ""}</div>
      <button type="button" data-choice="" data-kind="last" ${reason ? "disabled" : ""}>Reprendre le dernier verre</button></div>` : "";
  }
  if (select("#mes-recettes")) {
    select("#mes-recettes").innerHTML = `<div class="chef-suggestions">${ownGlasses()
      .map(item => renderCard(item, [], "own")).join("") || "<p>Aucune recette enregistrée.</p>"}</div>`;
  }
  const newsPanel = select("#carte-annonces") || select("#annonces-accueil");
  if (newsPanel) renderNews(newsPanel);
}

function initRecipeActions() {
  document.addEventListener("click", event => {
    const choice = event.target.closest("[data-choice]");
    const favorite = event.target.closest("[data-favorite]");
    const removal = event.target.closest("[data-delete]");
    const user = getUser();
    if (!user) return;
    if (favorite) {
      const id = decodeURIComponent(favorite.dataset.favorite);
      const all = getData(favoritesKey);
      const exists = favoriteIds().includes(id);
      saveData(favoritesKey, exists ? all.filter(item => item.user !== user.username || item.id !== id)
        : [...all, { user: user.username, id }]);
      const scope = favorite.closest("section");
      refreshRecipePage();
      (scope.querySelector('[data-favorite="' + encodeURIComponent(id) + '"]') ||
        select('a[href="#favoris"]'))?.focus();
    }
    if (choice) {
      const id = decodeURIComponent(choice.dataset.choice);
      const kind = choice.dataset.kind;
      const recipe = kind === "last" ? lastGlass() : kind === "own"
        ? ownGlasses().find(item => item.id === id) : availableRecipe(id);
      if (recipe) openSummary(recipe, kind === "catalogue" ? id : recipe.recipeId, choice);
    }
    if (removal && confirm("Supprimer cette recette de tes créations ?")) {
      const id = decodeURIComponent(removal.dataset.delete);
      saveData(personalKey, getData(personalKey).filter(item => item.createdBy !== user.username || item.id !== id));
      addLog("Suppression d’une recette personnelle");
      refreshRecipePage();
    }
  });
}

function setupComposer() {
  const form = select("#composer");
  if (!form) return;
  const params = new URLSearchParams(location.search);
  const sourceId = params.get("recette");
  const editing = ownGlasses().find(item => item.id === params.get("verre"));
  const source = (sourceId && availableRecipe(sourceId)) || editing;
  const amounts = { ...source?.amounts };
  let previousAmounts = null;
  const waterButton = select("#complete-water");
  const undoButton = select("#undo-dose");
  const names = tankNames();
  const status = select("#compose-status");
  if (sourceId && !source) status.textContent = "Cette recette est indisponible. Tu peux composer un nouveau verre.";
  if (source) {
    form.elements.namedItem("name").value = source.name;
    form.elements.volume.value = exactVolume(amounts);
  }

  const rows = select("#composer-liquids");
  rows.innerHTML = ingredients.map(({ id }) => `<div class="dose-row" data-dose="${id}">
    <label for="range-${id}">${h(names[id])}</label>
    <small id="available-${id}" class="dose-available"></small>
    <input type="range" id="range-${id}" aria-describedby="available-${id}" min="0" max="1000" step="1" value="0">
    <div class="dose-controls">
      <button type="button" class="button secondary" data-step="-5" aria-label="Retirer 5 ml de ${h(names[id])}">−</button>
      <input type="number" min="0" max="1000" step="1" value="0" aria-label="${h(names[id])} en ml" aria-describedby="available-${id}">
      <button type="button" class="button secondary" data-step="5" aria-label="Ajouter 5 ml de ${h(names[id])}">+</button>
    </div>
  </div>`).join("");

  const target = () => Math.max(1, Math.min(glassLimit, Math.round(Number(form.elements.volume.value) || 1)));
  function sync(active) {
    const volume = exactVolume(amounts);
    const remaining = target() - volume;
    const bottles = getData(bottleKey);
    const water = JSON.parse(localStorage.getItem(waterKey) || "null");
    for (const [index, row] of [...rows.children].entries()) {
      const tank = row.dataset.dose === "eau" ? water : bottles[index];
      const available = Number(tank?.quantity || 0);
      const value = amounts[row.dataset.dose] || 0;
      const [range, input] = row.querySelectorAll("input");
      range.max = Math.max(value, value + remaining);
      range.value = value;
      range.setAttribute("aria-valuetext", value + " ml");
      const stock = row.querySelector(".dose-available");
      stock.textContent = available + " ml en stock" + (value > available ? " · manque " + (value - available) + " ml" : "");
      stock.classList.toggle("v2-warning", value > available);
      row.querySelector('[data-step="5"]').disabled = remaining <= 0;
      row.querySelector('[data-step="-5"]').disabled = value <= 0;
      if (input !== active) input.value = value;
    }
    select("#mix-total").textContent = volume + " ml sur " + target() + " ml · " +
      (remaining >= 0 ? remaining + " ml à répartir" : -remaining + " ml à retirer");
    select("#composer-stock").textContent = volume ? (inspectService(amounts).reason || "Stock disponible.") : "Répartis les quantités pour vérifier le stock.";
    const progress = select("#dose-progress");
    progress.max = target();
    progress.value = Math.min(volume, target());
    waterButton.disabled = remaining <= 0 || Number(water?.quantity || 0) <= (amounts.eau || 0);
    undoButton.disabled = !previousAmounts;
    const glass = select("#glass-preview");
    glass.setAttribute("aria-label", "Verre à " + volume + " ml");
    glass.innerHTML = ingredients.filter(item => amounts[item.id]).map(item => `<div class="glass-segment"
      style="height:${Math.min(100, amounts[item.id] / Math.max(target(), volume) * 100)}%;background:${item.color}"></div>`).join("");
  }
  function changeDose(row, request, active) {
    const id = row.dataset.dose;
    const current = amounts[id] || 0;
    const ceiling = Math.max(current, target() - exactVolume(amounts) + current);
    const next = Math.max(0, Math.min(ceiling, Math.round(request || 0)));
    if (next !== current) {
      previousAmounts = { ...amounts };
      amounts[id] = next;
    }
    status.textContent = request > ceiling ? "Volume cible atteint. Augmente le volume ou réduis une autre quantité." : "";
    sync(active);
  }
  rows.addEventListener("input", event => {
    changeDose(event.target.closest("[data-dose]"), Number(event.target.value), event.target.type === "number" ? event.target : null);
  });
  rows.addEventListener("change", () => sync());
  rows.addEventListener("click", event => {
    const step = event.target.closest("[data-step]");
    if (!step) return;
    const row = step.closest("[data-dose]");
    changeDose(row, (amounts[row.dataset.dose] || 0) + Number(step.dataset.step));
  });
  form.elements.volume.addEventListener("input", () => sync());
  form.addEventListener("refreshstock", () => sync());
  window.addEventListener("storage", event => {
    if (event.key === bottleKey || event.key === waterKey) sync();
  });
  waterButton.onclick = () => {
    const current = amounts.eau || 0;
    const water = JSON.parse(localStorage.getItem(waterKey) || "null");
    const remaining = target() - exactVolume(amounts);
    const extra = Math.min(remaining, Math.max(0, Number(water?.quantity || 0) - current));
    if (extra <= 0) { sync(); return; }
    changeDose(rows.querySelector('[data-dose="eau"]'), current + extra);
    status.textContent = extra + " ml d’eau ajoutés" + (extra < remaining ? " · réserve insuffisante pour atteindre la cible." : ".");
    if (waterButton.disabled) undoButton.focus();
  };
  undoButton.onclick = () => {
    if (!previousAmounts) return;
    for (const { id } of ingredients) amounts[id] = previousAmounts[id] || 0;
    previousAmounts = null;
    sync();
    status.textContent = "Dernière modification de dose annulée.";
    form.elements.volume.focus();
  };

  function readRecipe() {
    const name = form.elements.namedItem("name").value.trim();
    const volume = exactVolume(amounts);
    if (!form.reportValidity() || !name || volume < 1 || volume > target()) {
      status.textContent = "Indique un nom et une composition comprise entre 1 ml et le volume cible.";
      return;
    }
    return { name, amounts: { ...amounts }, volume };
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    const recipe = readRecipe();
    if (recipe) openSummary(recipe, undefined, event.submitter);
  });
  let editingId = editing?.id;
  select("#save-recipe").onclick = () => {
    const recipe = readRecipe();
    const user = getUser();
    if (!recipe || !user) return;
    editingId ||= crypto.randomUUID();
    const existing = ownGlasses().find(item => item.id === editingId);
    if (existing && existing.name === recipe.name &&
        ingredients.every(({ id }) => (existing.amounts[id] || 0) === (recipe.amounts[id] || 0))) {
      status.textContent = "Cette recette est déjà enregistrée.";
      return;
    }
    const glasses = getData(personalKey).filter(item => item.id !== editingId || item.createdBy !== user.username);
    glasses.unshift({ ...recipe, id: editingId, createdBy: user.username, saved: hasRole(user.role, "vip") });
    saveData(personalKey, glasses);
    addLog("Enregistrement d’une recette personnelle");
    status.textContent = "Recette enregistrée. Les quantités en stock restent identiques.";
    refreshRecipePage();
  };
  sync();
}

function optionsForTheme(selected) {
  return '<option value="">Sans sélection</option>' + selections().map(item =>
    `<option value="${h(item.id)}" ${item.id === selected ? "selected" : ""}>${h(item.name)}</option>`).join("");
}

function renderAttention() {
  const tanks = [...getData(bottleKey), { ...JSON.parse(localStorage.getItem(waterKey)), name: "Eau" }];
  const low = tanks.map((tank, index) => ({ ...tank, id: ingredients[index].id }))
    .filter(tank => tank.quantity <= tank.capacity * 0.2)
    .sort((left, right) => left.quantity / left.capacity - right.quantity / right.capacity);
  const unavailable = recipes().filter(item => item.state !== "visible" || recipeReason(item));
  const upcoming = news().filter(item => item.date > localDate());
  select("#attention").innerHTML = `<h2>À surveiller</h2><div class="chef-suggestions attention-lists">
    <article class="chef-suggestion"><h3>Réserves basses</h3>
    ${low.length ? "<ul>" + low.map(item => `<li><a href="boissons.html#reserve-${item.id}">${h(item.name)}</a>
      · ${item.quantity} / ${item.capacity} ml (${Math.round(item.quantity / item.capacity * 100)} %)</li>`).join("") + "</ul>" : "<p>Toutes les réserves dépassent 20 %.</p>"}
    <a href="boissons.html">Réapprovisionner</a></article>
    <article class="chef-suggestion"><h3>Recettes à vérifier</h3>
    ${unavailable.length ? "<ul>" + unavailable.map(item => `<li><button class="button secondary" type="button" data-edit-kind="recipe" data-edit-id="${h(item.id)}">${h(item.name)}</button>
      <span class="muted">${h(item.state === "hidden" ? "Masquée" : recipeReason(item))}</span></li>`).join("") + "</ul>" : "<p>Toutes les recettes sont disponibles.</p>"}
    <a href="#catalogue-equipe">Gérer le catalogue</a></article>
    <article class="chef-suggestion"><h3>Actualités</h3><p>${news().length - upcoming.length} en ligne · ${upcoming.length} programmée(s)</p>
    ${upcoming.length ? "<ul>" + upcoming.map(item => `<li>${h(item.title)} · ${dateLabel(item.date)}</li>`).join("") + "</ul>" : ""}
    <a href="#annonces-equipe">Gérer les annonces</a></article>
  </div>`;
}

const editors = {
  recipe: {
    panel: "#catalogue-equipe", title: "Recettes de la carte", key: recipeKey, collection: recipes,
    describe: item => exactVolume(item.amounts) + " ml · " +
      ({ visible: "Affichée", hidden: "Masquée", disabled: "Désactivée" }[item.state]),
    fields: item => `
      <label>Nom de la recette<input name="name" value="${h(item.name || "")}" required maxlength="60"></label>
      <label>Description<input name="notes" value="${h(item.notes || "")}" maxlength="100"></label>
      <fieldset><legend>Composition en ml</legend><div class="v2-field-grid">${ingredients.map(({ id }) =>
        `<label>${h(tankNames()[id])}<input type="number" name="${id}" min="0" max="${glassLimit}" value="${item.amounts?.[id] || 0}" required></label>`).join("")}</div></fieldset>
      <label>Affichage<select name="state">${Object.entries({ visible: "Afficher", hidden: "Masquer", disabled: "Désactiver" })
        .map(([key, name]) => `<option value="${key}" ${item.state === key ? "selected" : ""}>${name}</option>`).join("")}</select></label>
      <label>Motif de désactivation<input name="reason" value="${h(item.reason || "")}" maxlength="120"></label>`,
    read(data) {
      const name = data.get("name").trim();
      const state = data.get("state");
      const reason = data.get("reason").trim();
      const amounts = Object.fromEntries(ingredients.map(({ id }) => [id, Number(data.get(id))]));
      if (!name || exactVolume(amounts) < 1 || exactVolume(amounts) > glassLimit)
        throw Error("Indique un nom et un total compris entre 1 et 1 000 ml.");
      if (state === "disabled" && !reason) throw Error("Indique le motif de désactivation.");
      return { name, notes: data.get("notes").trim(), state, reason, amounts };
    }
  },
  theme: {
    panel: "#themes-equipe", title: "Sélections à thème", key: selectionKey, collection: selections,
    describe: item => dateLabel(item.start) + (item.end ? " au " + dateLabel(item.end) : " · sans date de fin"),
    fields: item => `
      <label>Nom du thème<input name="name" value="${h(item.name || "")}" required maxlength="60"></label>
      <div class="v2-field-grid">
        <label>Début<input type="date" name="start" value="${h(item.start || localDate())}" required></label>
        <label>Fin (facultative)<input type="date" name="end" value="${h(item.end || "")}"></label>
      </div>
      <fieldset><legend>Recettes de la sélection</legend><div class="theme-recipes">${recipes().map(recipe =>
        `<label><input type="checkbox" name="items" value="${h(recipe.id)}" ${item.items?.includes(recipe.id) ? "checked" : ""}> ${h(recipe.name)}</label>`).join("")}</div></fieldset>`,
    read(data) {
      const name = data.get("name").trim();
      const start = data.get("start");
      const end = data.get("end");
      const items = data.getAll("items");
      if (!name || !start || !items.length) throw Error("Indique un nom, une date de début et au moins une recette.");
      if (end && end < start) throw Error("La fin doit être le jour du début ou après.");
      return { name, start, end, items };
    }
  },
  news: {
    panel: "#annonces-equipe", title: "Annonces de la carte", key: announcementKey, collection: news,
    describe: item => dateLabel(item.date) + (item.date > localDate() ? " · programmée" : " · en ligne"),
    fields: item => `
      <label>Titre<input name="title" value="${h(item.title || "")}" required maxlength="70"></label>
      <label>Texte<textarea name="text" required maxlength="500">${h(item.text || "")}</textarea></label>
      <label>Date de publication<input type="date" name="date" value="${h(item.date || localDate())}" required></label>
      <label>Sélection associée<select name="theme">${optionsForTheme(item.theme)}</select></label>`,
    read(data) {
      const title = data.get("title").trim();
      const text = data.get("text").trim();
      if (!title || !text) throw Error("Indique un titre et un texte.");
      return { title, text, date: data.get("date"), theme: data.get("theme") };
    }
  }
};

function renderEditor(kind, item = {}) {
  const editor = editors[kind];
  select(editor.panel).innerHTML = `<h2>${editor.title}</h2>
    <div class="team-layout">
      <div class="team-records">
        <button type="button" class="button secondary" data-edit-kind="${kind}" data-edit-id="">Nouveau</button>
        ${editor.collection().map(entry => `<article class="list-item">
          <div><strong>${h(entry.name || entry.title)}</strong><p>${h(editor.describe(entry))}</p></div>
          <button class="button secondary" type="button" data-edit-kind="${kind}" data-edit-id="${h(entry.id)}">Modifier</button>
        </article>`).join("")}
      </div>
      <form class="panel team-editor" data-editor="${kind}" data-id="${h(item.id || "")}">
        <h3>${item.id ? "Modifier · " + h(item.name || item.title) : "Nouvelle entrée"}</h3>
        ${editor.fields(item)}
        <div class="v2-actions"><button type="submit">Enregistrer</button>
        ${kind === "theme" || kind === "news" ? '<button type="button" class="button secondary" data-preview-team>Prévisualiser</button>' : ""}
        ${item.id && kind === "news" ? '<button type="button" class="button secondary" data-remove-news>Retirer l’annonce</button>' : ""}</div>
        <p role="status" class="v2-warning"></p>
      </form>
    </div>`;
}

function previewTeamForm(form, trigger) {
  const editor = editors[form.dataset.editor];
  const status = form.querySelector('[role="status"]');
  if (!form.reportValidity()) return;
  try {
    const entry = editor.read(new FormData(form));
    const content = form.dataset.editor === "theme"
      ? `<article class="v2-news"><h3>${h(entry.name)}</h3>
      <p>${dateLabel(entry.start)}${entry.end ? " au " + dateLabel(entry.end) : " · sans date de fin"}</p>
      <ul>${entry.items.map(id => recipes().find(item => item.id === id)).filter(Boolean).map(item => {
        const info = item.state === "hidden" ? "Masquée aux clients" : recipeReason(item) || "Disponible";
        return `<li><strong>${h(item.name)}</strong> · ${h(info)}</li>`;
      }).join("")}</ul></article>`
      : `<article class="v2-news"><time datetime="${h(entry.date)}">${dateLabel(entry.date)}</time>
      <h3>${h(entry.title)}</h3><p>${h(entry.text)}</p>${entry.theme
        ? `<p>Sélection · ${h(selections().find(item => item.id === entry.theme)?.name || "")}</p>` : ""}</article>`;
    const dialog = select("#apercu-equipe");
    dialog.innerHTML = `<h2 id="team-preview-title">Aperçu du brouillon</h2>
      <p class="muted">Cet aperçu n’enregistre aucune modification.</p>${content}<button type="button">Fermer l’aperçu</button>`;
    dialog.querySelector("button").onclick = () => dialog.close();
    dialog.onclose = () => trigger.focus();
    status.textContent = "";
    dialog.showModal();
  } catch (error) {
    status.textContent = error.message;
  }
}

function initTeam() {
  if (!select("#attention") || !canManage()) return;
  const dialog = document.createElement("dialog");
  dialog.id = "apercu-equipe";
  dialog.setAttribute("aria-labelledby", "team-preview-title");
  document.body.append(dialog);
  renderAttention();
  Object.keys(editors).forEach(kind => renderEditor(kind));
  document.addEventListener("click", event => {
    if (!canManage()) return;
    const preview = event.target.closest("[data-preview-team]");
    if (preview) previewTeamForm(preview.closest("form"), preview);
    const trigger = event.target.closest("[data-edit-kind]");
    if (trigger) {
      const kind = trigger.dataset.editKind;
      const editor = editors[kind];
      renderEditor(kind, editor.collection().find(item => item.id === trigger.dataset.editId));
      select(editor.panel + " form input").focus();
    }
    if (event.target.closest("[data-remove-news]") && confirm("Retirer cette annonce de la carte ?")) {
      const id = event.target.closest("form").dataset.id;
      saveData(announcementKey, news().filter(item => item.id !== id));
      addLog("Retrait d’une annonce");
      renderEditor("news");
      renderAttention();
    }
  });
  document.addEventListener("submit", event => {
    const form = event.target.closest("[data-editor]");
    if (!form) return;
    event.preventDefault();
    if (!canManage()) return;
    const kind = form.dataset.editor;
    const editor = editors[kind];
    try {
      const entry = { ...editor.read(new FormData(form)), id: form.dataset.id || crypto.randomUUID() };
      const remaining = editor.collection().filter(item => item.id !== entry.id);
      saveData(editor.key, [...remaining, entry]);
      addLog(editor.title + " · " + (entry.name || entry.title));
      // Refresh dependent choices without losing unsaved drafts in other editors.
      if (kind === "recipe") {
        const checkboxes = select("#themes-equipe .theme-recipes");
        if (!checkboxes.querySelector('[value="' + entry.id + '"]')) {
          checkboxes.insertAdjacentHTML("beforeend", `<label><input type="checkbox" name="items" value="${h(entry.id)}"> ${h(entry.name)}</label>`);
        } else {
          checkboxes.querySelector('[value="' + entry.id + '"]').nextSibling.textContent = " " + entry.name;
        }
      }
      if (kind === "theme") {
        const picker = select("#annonces-equipe select[name=theme]");
        picker.innerHTML = optionsForTheme(picker.value);
      }
      renderEditor(kind, entry);
      const status = select(editor.panel + ' form [role="status"]');
      status.textContent = "Enregistré.";
      status.tabIndex = -1;
      status.focus();
      renderAttention();
    } catch (error) {
      form.querySelector('[role="status"]').textContent = error.message;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const required = document.body.dataset.role;
  if (required && !hasRole(getUser()?.role, required)) return;
  seedDemo();
  if (select("#suggestions-chef") || select("#composer")) {
    const dialog = document.createElement("dialog");
    dialog.id = "recapitulatif";
    dialog.setAttribute("aria-labelledby", "recap-title");
    document.body.append(dialog);
    initRecipeActions();
  }
  setupComposer();
  refreshRecipePage();
  initTeam();
});
