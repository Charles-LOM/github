(function () {
  const bottleStorageKey = "dosageV3BottleConfigs";
  const waterStorageKey = "dosageV3WaterConfig";

  const defaults = [
    { name: "Goutte 1", quantity: 0, capacity: 1000, density: "", color: "red" },
    { name: "Goutte 2", quantity: 0, capacity: 1000, density: "", color: "yellow" },
    { name: "Goutte 3", quantity: 0, capacity: 1000, density: "", color: "orange" },
    { name: "Goutte 4", quantity: 0, capacity: 1000, density: "", color: "green" },
    { name: "Goutte 5", quantity: 0, capacity: 1000, density: "", color: "blue" },
    { name: "Goutte 6", quantity: 0, capacity: 1000, density: "", color: "purple" }
  ];

  function readStorage(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value === null ? fallback : value;
    } catch {
      return fallback;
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

  function renderBottle(bottle, index) {
    const capacity = Math.max(1, Number(bottle.capacity) || 1000);
    const quantity = Math.max(0, Number(bottle.quantity) || 0);
    const fill = Math.max(0, Math.min(100, quantity / capacity * 100));
    const title = bottle.name || `Goutte ${index + 1}`;

    return `
      <article class="bottle-card"
               id="reserve-goutte${index + 1}" data-index="${index}"
               data-color="${escapeHTML(bottle.color)}">
        <div class="bottle-card-title">
          <h2>${escapeHTML(title)}</h2>
          <span class="bottle-number">POMPE ${index + 1}</span>
        </div>

        <div class="bottle-illustration"
             role="img"
             aria-label="${escapeHTML(title)}, ${quantity} ml sur ${capacity} ml">
          <div class="bottle-neck"></div>
          <div class="bottle-body">
            <div class="bottle-liquid" style="height:${fill}%"></div>
          </div>
          <span class="bottle-level">${Math.round(fill)} %</span>
        </div>

        <div class="bottle-fields">
          <label>
            Nom du liquide
            <input data-field="name" type="text" maxlength="40"
                   value="${escapeHTML(bottle.name)}" required>
          </label>

          <label>
            Quantité restante (ml)
            <input data-field="quantity" type="number" min="0" max="10000"
                   step="1" value="${quantity}" required>
          </label>

          <label>
            Capacité du réservoir (ml)
            <input data-field="capacity" type="number" min="1" max="10000"
                   step="1" value="${capacity}" required>
          </label>

          <label>
            Densité (g/ml)
            <input data-field="density" type="number" min="0.001" max="20"
                   step="0.001" placeholder="Ex. : 1,000"
                   value="${escapeHTML(bottle.density)}" ${quantity > 0 ? "required" : ""}>
          </label>
        </div>
        <button type="button" class="button secondary" data-refill>Remplir ce réservoir</button>
      </article>
    `;
  }

  function init() {
    const form = document.querySelector("#bottle-configuration-form");
    const grid = document.querySelector("#bottle-grid");
    const message = document.querySelector("#bottle-config-message");

    if (!form || !grid || !hasRole(getUser()?.role, "technicien")) return;

    const inventoryVersion = () => JSON.stringify([localStorage.getItem(bottleStorageKey), localStorage.getItem(waterStorageKey)]);
    let version = inventoryVersion();
    const savedBottles = readStorage(bottleStorageKey, []);
    const bottles = defaults.map((item, index) => ({
      ...item,
      ...(savedBottles?.[index] || {})
    }));

    const savedWater = readStorage(waterStorageKey, {
      quantity: 0,
      capacity: 1000,
      density: "1.000"
    });

    document.querySelector("#water-quantity").value =
      Number(savedWater.quantity) || 0;
    document.querySelector("#water-capacity").value =
      Number(savedWater.capacity) || 1000;
    document.querySelector("#water-density").value =
      savedWater.density || "1.000";

    grid.innerHTML = bottles.map(renderBottle).join("");
    const reserve = document.getElementById(location.hash.slice(1));
    if (reserve?.id.startsWith("reserve-")) {
      reserve.scrollIntoView();
    }

    form.addEventListener("input", () => {
      message.textContent = "Modifications en cours — pense à enregistrer.";
    });

    form.addEventListener("click", event => {
      const trigger = event.target.closest("[data-refill]");
      if (!trigger) return;
      const card = trigger.closest(".bottle-card");
      const capacity = card ? card.querySelector('[data-field="capacity"]') : form.querySelector("#water-capacity");
      const quantity = card ? card.querySelector('[data-field="quantity"]') : form.querySelector("#water-quantity");
      if (!capacity.reportValidity()) return;
      quantity.value = capacity.value;
      quantity.dispatchEvent(new Event("input", { bubbles: true }));
      quantity.focus();
    });

    grid.addEventListener("input", function (event) {
      const field = event.target.dataset.field;
      if (!field) return;

      const card = event.target.closest(".bottle-card");
      const index = Number(card.dataset.index);
      const bottle = bottles[index];

      if (field === "name") {
        bottle.name = event.target.value;
        card.querySelector(".bottle-card-title h2").textContent =
          bottle.name || `Goutte ${index + 1}`;
      } else if (field === "quantity") {
        bottle.quantity = Number(event.target.value) || 0;
      } else if (field === "capacity") {
        bottle.capacity = Number(event.target.value) || 1;
      } else if (field === "density") {
        bottle.density = event.target.value;
      }

      const capacity = Math.max(1, Number(bottle.capacity) || 1);
      const quantity = Math.max(0, Number(bottle.quantity) || 0);
      const fill = Math.max(0, Math.min(100, quantity / capacity * 100));

      card.querySelector('[data-field="density"]').required = quantity > 0;
      card.querySelector(".bottle-liquid").style.height = `${fill}%`;
      card.querySelector(".bottle-level").textContent =
        `${Math.round(fill)} %`;

      card.querySelector(".bottle-illustration").setAttribute("aria-label",
        (bottle.name || `Goutte ${index + 1}`) + `, ${quantity} ml sur ${capacity} ml`);
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!hasRole(getUser()?.role, "technicien")) return;

      const cards = grid.querySelectorAll(".bottle-card");

      for (const card of cards) {
        const index = Number(card.dataset.index);
        const quantity = Number(
          card.querySelector('[data-field="quantity"]').value
        );
        const capacity = Number(
          card.querySelector('[data-field="capacity"]').value
        );

        if (quantity > capacity) {
          const input = card.querySelector('[data-field="quantity"]');
          input.setCustomValidity(
            "La quantité ne peut pas dépasser la capacité du réservoir."
          );
          input.reportValidity();
          input.setCustomValidity("");
          return;
        }

        bottles[index].name =
          card.querySelector('[data-field="name"]').value.trim();
        if (!bottles[index].name) {
          const input = card.querySelector('[data-field="name"]');
          input.setCustomValidity("Indique le nom du liquide.");
          input.reportValidity();
          input.setCustomValidity("");
          return;
        }
        bottles[index].quantity = quantity;
        bottles[index].capacity = capacity;
        bottles[index].density =
          card.querySelector('[data-field="density"]').value;
      }

      const waterQuantity = Number(
        document.querySelector("#water-quantity").value
      );
      const waterCapacity = Number(
        document.querySelector("#water-capacity").value
      );
      const waterDensity =
        document.querySelector("#water-density").value;

      if (waterQuantity > waterCapacity) {
        const input = document.querySelector("#water-quantity");
        input.setCustomValidity(
          "La quantité d’eau ne peut pas dépasser la capacité indiquée."
        );
        input.reportValidity();
        input.setCustomValidity("");
        return;
      }

      try {
        await withInventoryLock(() => {
          if (version !== inventoryVersion()) {
            message.textContent = "Le stock a changé dans un autre onglet. Recharge la page avant d’enregistrer.";
            return;
          }
          saveInventoryChanges([
            [bottleStorageKey, bottles],
            [waterStorageKey, { quantity: waterQuantity, capacity: waterCapacity, density: waterDensity }]
          ]);
          version = inventoryVersion();
          addLog("Configuration des réserves mise à jour");
          message.textContent = "Configuration enregistrée dans ce navigateur.";
        });
      } catch {
        message.textContent = "Enregistrement impossible. Vérifie le stockage du navigateur.";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();