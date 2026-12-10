import {
  addBlankLab,
  addBlankStatic,
  addCrate,
  addDoor,
  addLootRow,
  addTier,
  applyCoordLines,
  applyPointScript,
  blankLootItem,
  cloneLab,
  filesToText,
  loadPack,
  repairPack,
  summarize,
  validatePack,
  zipFiles,
} from "../src/index.mjs";
import { renderApp } from "./view.js";

const SAMPLE = [
  "Locations/0_Agro.json",
  "Locations/0_X16.json",
  "LootTables/Agro_1.json",
  "LootTables/Base_Consumables_Agro_1.json",
  "LootTables/X16_1.json",
  "LootTables/X16_1_consumable.json",
  "LootTables/0_DefaultLootTable.json",
  "Static_Locations/0_Yard.json",
  "itemsRename.json",
];

const state = {
  pack: null,
  sourceLabel: "",
  selected: null,
  lastCreated: [],
  message: "",
  error: "",
  lootFilter: "",
  keepFocus: "",
};

const app = document.querySelector("#app");
const helpers = {
  summary: () => (state.pack ? summarize(state.pack) : null),
  file: (filePath) => state.pack?.files.find((file) => file.path === filePath) || null,
  lab: (id) => helpers.summary()?.labs.find((lab) => lab.id === id) || null,
  location: (id) => helpers.file(helpers.lab(id)?.path),
};

function render() {
  const report = state.pack ? validatePack(state.pack) : null;
  app.innerHTML = renderApp(state, report, helpers);
  if (!state.keepFocus) return;
  const node = document.getElementById(state.keepFocus);
  if (node) {
    node.focus();
    const end = node.value?.length ?? 0;
    node.setSelectionRange?.(end, end);
  }
  state.keepFocus = "";
}

function note(text, isError = false) {
  state.message = isError ? "" : text;
  state.error = isError ? text : "";
}

function asNumber(raw) {
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function asList(raw) {
  return String(raw)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function lootNode(file, pointer) {
  const parts = String(pointer).split("/").filter(Boolean);
  let node = file.data.LootTable[Number(parts[0])];
  for (let index = 1; index < parts.length; index += 2) node = node[parts[index]][Number(parts[index + 1])];
  return node;
}

async function loadEntries(entries, label) {
  state.pack = loadPack(entries);
  state.sourceLabel = label;
  state.selected = null;
  state.lastCreated = [];
  const report = validatePack(state.pack);
  note(`Файлов: ${state.pack.files.length}. Ошибок: ${report.errors.length}. Замечаний: ${report.warnings.length}.`);
  render();
}

async function loadSample() {
  const entries = [];
  for (const rel of SAMPLE) {
    const response = await fetch(`./fixtures/demo/${rel}`);
    if (!response.ok) throw new Error(`Не читается пример ${rel}`);
    entries.push({ path: rel, text: await response.text() });
  }
  await loadEntries(entries, "Встроенный пример Agro и X16");
}

function filesOf(onlyCreated) {
  const files = filesToText(state.pack, onlyCreated ? state.lastCreated : null);
  if (!files.length) {
    note("Нет файлов для записи", true);
    render();
    return null;
  }
  return files;
}

function downloadZip(files, name) {
  const blob = new Blob([zipFiles(files)], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

async function writeDirectory(files) {
  if (!window.showDirectoryPicker) {
    note("Этот браузер не пишет в папку. Скачайте zip.", true);
    render();
    return;
  }
  const root = await window.showDirectoryPicker();
  for (const file of files) {
    const parts = file.path.split("/");
    let dir = root;
    for (let index = 0; index < parts.length - 1; index += 1) dir = await dir.getDirectoryHandle(parts[index], { create: true });
    const handle = await dir.getFileHandle(parts.at(-1), { create: true });
    const writable = await handle.createWritable();
    await writable.write(file.text);
    await writable.close();
  }
  note(`Записано файлов: ${files.length}`);
  render();
}

function doClone() {
  const id = document.querySelector("#clone-id").value.trim();
  const created = cloneLab(state.pack, {
    fromId: document.querySelector("#clone-from").value,
    newId: id,
    locationName: document.querySelector("#clone-name").value.trim() || id,
    keycardClass: document.querySelector("#clone-key").value.trim(),
    offset: ["#clone-x", "#clone-y", "#clone-z"].map((selector) => Number(document.querySelector(selector).value || 0)),
    shiftAlarms: document.querySelector("#clone-alarms").checked,
    lootMode: document.querySelector("#clone-loot").value,
    addRename: document.querySelector("#clone-rename").checked,
    renameTitle: `Карта ${id}`,
    renameDescription: `Открывает локацию ${document.querySelector("#clone-name").value.trim() || id}`,
  });
  state.lastCreated = created.created;
  state.selected = { kind: "lab", id };
  const rename = state.pack.files.find((file) => file.kind === "rename" && file.data);
  const renameNote = document.querySelector("#clone-rename").checked && Number(rename?.data.Enabled) !== 1 ? " Карта записана, но itemsRename выключен: Enabled всё ещё 0." : "";
  note(`Лаба ${id}: файлов ${created.created.length}. Ошибок ${validatePack(state.pack).errors.length}.${renameNote}`);
  render();
}

function applyPoints(id) {
  const file = helpers.location(id);
  const mode = document.querySelector("#point-mode").value;
  const text = document.querySelector("#point-script").value;
  const result =
    mode === "crates" || mode === "doors" ? applyCoordLines(file.data, text, mode) : applyPointScript(file.data, text, mode === "script-append" ? "append" : "replace");
  if (!result.ok) {
    note(result.errors.join(" "), true);
    render();
    return;
  }
  if (!state.lastCreated.includes(file.path)) state.lastCreated = [...state.lastCreated, file.path];
  note(`Точки записаны в ${file.path}`);
  render();
}

document.body.addEventListener("click", async (event) => {
  const node = event.target.closest("[data-action]");
  if (!node) return;
  const action = node.dataset.action;
  if (!state.pack && action !== "sample") return;
  try {
    if (action === "sample") await loadSample();
    else if (action === "select") {
      state.selected = { kind: node.dataset.kind, id: node.dataset.id, door: Number(node.dataset.door), path: node.dataset.path };
      render();
    } else if (action === "clone") doClone();
    else if (action === "blank-lab") {
      const id = document.querySelector("#clone-id").value.trim();
      const created = addBlankLab(state.pack, {
        id,
        locationName: document.querySelector("#clone-name").value.trim() || id,
        keycardClass: document.querySelector("#clone-key").value.trim(),
      });
      state.lastCreated = created.created;
      state.selected = { kind: "lab", id };
      note(`Пустая лаба ${id} создана. Поставьте точки.`);
      render();
    } else if (action === "blank-static") {
      const id = document.querySelector("#clone-id").value.trim() || "YardNew";
      const created = addBlankStatic(state.pack, id, document.querySelector("#clone-name").value.trim() || id);
      state.lastCreated = [created];
      state.selected = { kind: "static", path: created };
      note(`Создан ${created}`);
      render();
    } else if (action === "add-door") {
      state.selected = { kind: "door", id: node.dataset.id, door: addDoor(state.pack, node.dataset.id) };
      render();
    } else if (action === "add-crate") {
      addCrate(state.pack, node.dataset.id, Number(node.dataset.door));
      render();
    } else if (action === "add-tier") {
      const created = addTier(state.pack, node.dataset.id, node.dataset.style);
      state.lastCreated = [...state.lastCreated, created];
      state.selected = { kind: "loot", path: created };
      render();
    } else if (action === "add-row") {
      addLootRow(state.pack, node.dataset.path);
      render();
    } else if (action === "add-child") {
      const file = helpers.file(node.dataset.path);
      const item = lootNode(file, node.dataset.pointer);
      if (!Array.isArray(item[node.dataset.slot])) item[node.dataset.slot] = [];
      item[node.dataset.slot].push(blankLootItem());
      render();
    } else if (action === "delete-loot") {
      const file = helpers.file(node.dataset.path);
      const parts = node.dataset.pointer.split("/");
      const list = parts.length === 1 ? file.data.LootTable : lootNode(file, parts.slice(0, -2).join("/"))[parts.at(-2)];
      list.splice(Number(parts.at(-1)), 1);
      render();
    } else if (action === "delete-crate") {
      helpers.location(node.dataset.id).data.KeycardDoors[Number(node.dataset.door)].LootCrates.splice(Number(node.dataset.crate), 1);
      render();
    } else if (action === "apply-points") applyPoints(node.dataset.id);
    else if (action === "apply-raw") {
      const file = helpers.file(node.dataset.path);
      const data = JSON.parse(document.querySelector("#raw-json").value);
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Корень JSON должен быть объектом");
      file.data = data;
      file.parseError = null;
      note(`Обновлён ${file.path}`);
      render();
    } else if (action === "add-rename") {
      helpers.summary().renames[0].data.ItemRenames.push({
        ItemClassName: "evg_keycards_Red",
        ItemNewName: "Красная карта",
        ItemNewDescription: "Открывает дверь",
      });
      render();
    } else if (action === "repair") {
      const fixed = repairPack(state.pack);
      state.lastCreated = fixed.paths;
      note(fixed.notes.length ? `Исправлено: ${fixed.notes.length}` : "Чинить нечего");
      render();
    } else if (action === "export-new" || action === "export-all") {
      const files = filesOf(action === "export-new");
      if (files) downloadZip(files, action === "export-new" ? "customkeycards-lab.zip" : "customkeycards.zip");
    } else if (action === "write-dir") {
      const files = filesOf(state.lastCreated.length > 0);
      if (files) await writeDirectory(files);
    }
  } catch (error) {
    if (error?.name === "AbortError") return;
    note(error.message || String(error), true);
    render();
  }
});

document.body.addEventListener("change", (event) => {
  const target = event.target;
  if (target.id === "folder") {
    const entries = [];
    Promise.all(
      [...target.files].filter((file) => (file.webkitRelativePath || file.name).toLowerCase().endsWith(".json")).map(async (file) => {
        entries.push({ path: file.webkitRelativePath || file.name, text: await file.text() });
      }),
    )
      .then(() => loadEntries(entries, target.files[0]?.webkitRelativePath?.split("/")[0] || "папка"))
      .catch((error) => {
        note(error.message, true);
        render();
      });
    return;
  }
  if (!state.pack) return;
  const doorOf = () => helpers.location(target.dataset.id).data.KeycardDoors[Number(target.dataset.door)];
  if (target.dataset.labName) helpers.location(target.dataset.labName).data.LocationName = target.value;
  else if (target.dataset.vec) {
    const value = asNumber(target.value);
    if (value === null) return;
    doorOf()[target.dataset.vec][Number(target.dataset.axis)] = value;
  } else if (target.dataset.doorField) {
    const numeric = ["Scale", "AutoCloseTime", "DamageToItem", "NotificationTime", "OpenSound", "ErrorSound", "CloseSound", "AlarmSound", "Notification"];
    doorOf()[target.dataset.doorField] = numeric.includes(target.dataset.doorField) ? asNumber(target.value) : target.value;
  } else if (target.dataset.doorList) doorOf()[target.dataset.doorList] = asList(target.value);
  else if (target.dataset.crateVec || target.dataset.crateField || target.dataset.crateList) {
    const crate = doorOf().LootCrates[Number(target.dataset.crate)];
    if (target.dataset.crateVec) {
      const value = asNumber(target.value);
      if (value === null) return;
      crate[target.dataset.crateVec][Number(target.dataset.axis)] = value;
    } else if (target.dataset.crateList) crate[target.dataset.crateList] = asList(target.value);
    else crate[target.dataset.crateField] = target.dataset.crateField === "ClassName" ? target.value : asNumber(target.value);
  } else if (target.dataset.lootField || target.dataset.lootList) {
    const item = lootNode(helpers.file(target.dataset.path), target.dataset.pointer);
    if (target.dataset.lootList) item[target.dataset.lootList] = asList(target.value);
    else {
      const value = asNumber(target.value);
      if (value === null) return;
      item[target.dataset.lootField] = value;
    }
  } else if (target.dataset.alarms) {
    const points = [];
    for (const line of target.value.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const nums = line.trim().split(/[\s,]+/).map(Number);
      if (nums.length !== 3 || nums.some((value) => !Number.isFinite(value))) {
        note("Точка сирены — три числа X Y Z", true);
        render();
        return;
      }
      points.push(nums);
    }
    doorOf().AlarmPositions = points.length ? points : [[0, 0, 0]];
  } else if (target.dataset.rename) {
    helpers.summary().renames[0].data.ItemRenames[Number(target.dataset.index)][target.dataset.rename] = target.value;
    return;
  } else if (target.dataset.renameEnabled) helpers.summary().renames[0].data.Enabled = Number(target.value);
  else return;
  note("");
  render();
});

document.body.addEventListener("input", (event) => {
  if (event.target.id !== "loot-filter") return;
  state.lootFilter = event.target.value;
  state.keepFocus = "loot-filter";
  render();
});

render();
