const bottleKey = "dosageV3BottleConfigs";
const waterKey = "dosageV3WaterConfig";
const historyKey = "dosageV3ServedGlasses";
const glassLimit = 1000;

function exactVolume(amounts) {
  return ingredients.reduce((sum, item) => sum + Number(amounts[item.id] || 0), 0);
}

function inspectService(amounts) {
  const volume = exactVolume(amounts);
  if (!volume || volume > glassLimit ||
      Object.values(amounts).some(value => !Number.isInteger(value) || value < 0)) {
    return { reason: "Indique une quantité comprise entre 1 et 1 000 ml." };
  }

  const bottles = getData(bottleKey);
  const water = JSON.parse(localStorage.getItem(waterKey) || "null");
  const used = [];
  const shortages = [];
  for (const [index, item] of ingredients.entries()) {
    const amount = amounts[item.id] || 0;
    if (!amount) continue;
    const tank = item.id === "eau" ? water : bottles[index];
    const name = tank?.name || item.name;
    if (!tank || !Number.isFinite(Number(tank.quantity))) {
      shortages.push("La réserve « " + name + " » doit être configurée.");
      used.push({ name, amount, available: null });
      continue;
    }
    const available = Number(tank.quantity);
    if (available < amount) shortages.push(name + " · " + available + " ml disponibles pour " + amount + " ml demandés.");
    used.push({ tank, name, amount, available });
  }
  return { volume, bottles, water, used, reason: shortages.join(" ") };
}

async function simulateService(recipe, recipeId) {
  return withInventoryLock(() => {
    const user = getUser();
    if (!user) throw Error("Ouvre une session de démonstration.");
    const current = recipeId ? availableRecipe(recipeId) : null;
    if (recipeId && !current) throw Error("Cette recette a été désactivée ou retirée de la carte.");
    const glass = recipe || current;
    if (!glass) throw Error("Recette indisponible.");
    const inspection = inspectService(glass.amounts);
    if (inspection.reason) throw Error(inspection.reason + " Aucun stock débité.");

    const { volume, bottles, water, used } = inspection;
    const history = getData(historyKey);
    const logs = getData("dosageV3Logs");
    const date = new Date().toLocaleString("fr-FR");
    for (const { tank, amount } of used) tank.quantity = Number(tank.quantity) - amount;
    history.unshift({ name: glass.name, amounts: glass.amounts, recipeId, volume, servedBy: user.username, date });
    logs.unshift({ action: "Service simulé · " + glass.name + " · " + volume + " ml", user: user.username, date });
    const changes = [[historyKey, history], ["dosageV3Logs", logs]];
    if (glass.amounts.eau) changes.push([waterKey, water]);
    if (used.some(({ tank }) => tank !== water)) changes.push([bottleKey, bottles]);
    saveInventoryChanges(changes);
    return volume;
  });
}
