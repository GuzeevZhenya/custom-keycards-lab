import {
  blankCrate,
  blankDoor,
  blankLocation,
  blankLootItem,
  blankRename,
  blankStatic,
  shiftVec,
  isZeroVec,
} from "./schema.mjs";

const ANCHORS = new Set(["Locations", "LootTables", "Static_Locations", "0_Logs"]);

export function normalizeRel(input) {
  const parts = String(input)
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .split("/")
    .filter(Boolean);
  const anchor = parts.findIndex((part) => ANCHORS.has(part));
  if (anchor >= 0) return parts.slice(anchor).join("/");
  if (parts[parts.length - 1]?.toLowerCase() === "itemsrename.json") return "itemsRename.json";
  return parts[parts.length - 1] || "";
}

export function kindOf(relPath) {
  if (relPath === "itemsRename.json") return "rename";
  if (relPath.startsWith("Locations/")) return "location";
  if (relPath.startsWith("LootTables/")) return "loot";
  if (relPath.startsWith("Static_Locations/")) return "static";
  if (relPath.startsWith("0_Logs/")) return "log";
  return "stray";
}

export function labIdFromFileName(fileName) {
  return fileName.replace(/\.json$/i, "").replace(/^\d+_/, "");
}

export function lootNameFromPath(relPath) {
  return relPath.split("/").pop().replace(/\.json$/i, "");
}

export function belongsToLab(tableName, labId) {
  const name = String(tableName).toLowerCase();
  const id = String(labId).toLowerCase();
  if (!id) return false;
  if (name === id || name.startsWith(`${id}_`)) return true;
  const prefix = `base_consumables_${id}`;
  return name === prefix || name.startsWith(`${prefix}_`);
}

export function renameLootName(tableName, fromId, toId) {
  const name = String(tableName);
  const from = String(fromId);
  const to = String(toId);
  if (name === from || name.startsWith(`${from}_`)) return to + name.slice(from.length);
  const cons = `Base_Consumables_${from}`;
  if (name === cons || name.startsWith(`${cons}_`)) {
    return `Base_Consumables_${to}` + name.slice(cons.length);
  }
  const lower = name.toLowerCase();
  const fromLower = from.toLowerCase();
  if (lower === fromLower || lower.startsWith(`${fromLower}_`)) return to + name.slice(from.length);
  const consLower = `base_consumables_${fromLower}`;
  if (lower === consLower || lower.startsWith(`${consLower}_`)) {
    return `Base_Consumables_${to}` + name.slice(consLower.length);
  }
  return null;
}

export function loadPack(entries) {
  const files = [];
  for (const entry of entries) {
    const path = normalizeRel(entry.path);
    if (!path || path.startsWith("0_Logs/") || !path.toLowerCase().endsWith(".json")) continue;
    const text = String(entry.text ?? "").replace(/^\uFEFF/, "");
    let data = null;
    let parseError = null;
    try {
      data = JSON.parse(text);
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        parseError = "Корень JSON должен быть объектом";
        data = null;
      }
    } catch (error) {
      parseError = error.message;
    }
    files.push({ path, kind: kindOf(path), data, parseError });
  }
  files.sort((a, b) => a.path.localeCompare(b.path, "en"));
  return { files };
}

function crateList(door) {
  return Array.isArray(door?.LootCrates) ? door.LootCrates : [];
}

export function countCrates(location) {
  const doors = Array.isArray(location?.KeycardDoors) ? location.KeycardDoors : [];
  return doors.reduce((sum, door) => sum + crateList(door).length, 0);
}

export function collectLootRefs(data) {
  const names = new Set();
  const take = (crates) => {
    for (const crate of crates || []) {
      for (const name of crate?.LootTableNames || []) names.add(String(name));
    }
  };
  for (const door of data?.KeycardDoors || []) take(door.LootCrates);
  for (const building of data?.KeycardBuildings || []) {
    for (const door of building?.BuildingDoors || []) take(door.LootCrates);
  }
  return names;
}

export function summarize(pack) {
  const locations = pack.files.filter((file) => file.kind === "location" && file.data);
  const loots = pack.files.filter((file) => file.kind === "loot" && file.data);
  const lootByName = new Map(loots.map((file) => [lootNameFromPath(file.path), file]));

  const labs = locations.map((file) => {
    const id = labIdFromFileName(file.path.split("/").pop());
    const refs = collectLootRefs(file.data);
    const ownLoot = loots
      .filter((loot) => belongsToLab(lootNameFromPath(loot.path), id))
      .map((loot) => ({
        name: lootNameFromPath(loot.path),
        path: loot.path,
        items: Array.isArray(loot.data.LootTable) ? loot.data.LootTable.length : 0,
        referenced: refs.has(lootNameFromPath(loot.path)),
      }));
    const ownNames = new Set(ownLoot.map((loot) => loot.name));
    const externalLoot = [...refs]
      .filter((name) => !ownNames.has(name))
      .map((name) => ({
        name,
        path: lootByName.get(name)?.path || null,
      }));
    return {
      id,
      path: file.path,
      locationName: typeof file.data.LocationName === "string" ? file.data.LocationName : "",
      doorCount: Array.isArray(file.data.KeycardDoors) ? file.data.KeycardDoors.length : 0,
      crateCount: countCrates(file.data),
      ownLoot,
      externalLoot,
    };
  });

  const owned = new Set(labs.flatMap((lab) => lab.ownLoot.map((loot) => loot.name)));
  const referenced = new Set(labs.flatMap((lab) => [...collectLootRefs(pack.files.find((file) => file.path === lab.path)?.data)]));
  for (const file of pack.files) {
    if (file.kind === "static" && file.data) {
      for (const name of collectLootRefs(file.data)) referenced.add(name);
    }
  }

  const shared = [];
  const unused = [];
  for (const file of loots) {
    const name = lootNameFromPath(file.path);
    if (owned.has(name)) continue;
    const item = {
      name,
      path: file.path,
      items: Array.isArray(file.data.LootTable) ? file.data.LootTable.length : 0,
    };
    if (referenced.has(name)) shared.push(item);
    else unused.push(item);
  }

  return {
    labs,
    shared,
    unused,
    staticFiles: pack.files.filter((file) => file.kind === "static"),
    renames: pack.files.filter((file) => file.kind === "rename"),
    stray: pack.files.filter((file) => file.kind === "stray"),
    broken: pack.files.filter((file) => file.parseError),
  };
}

function assertLabId(id) {
  if (!/^[A-Za-z][A-Za-z0-9_]{1,48}$/.test(id)) {
    throw new Error("Код лабы: от 2 знаков, латиница, цифры и _, первая — буква");
  }
}

function replaceKeycard(items, fromId, keycard) {
  const list = Array.isArray(items) ? items.map(String) : [];
  const needle = fromId.toLowerCase();
  let replaced = false;
  const next = list.map((item) => {
    if (item.toLowerCase().includes(needle)) {
      replaced = true;
      return keycard;
    }
    return item;
  });
  const unique = [];
  for (const item of next) {
    if (!unique.includes(item)) unique.push(item);
  }
  if (!replaced && keycard && !unique.includes(keycard)) unique.unshift(keycard);
  return unique;
}

function findLabFile(pack, labId) {
  return summarize(pack).labs.find((lab) => lab.id === labId);
}

export function cloneLab(pack, options) {
  const from = findLabFile(pack, options.fromId);
  if (!from) throw new Error(`Лаба «${options.fromId}» не найдена`);
  const newId = String(options.newId || "").trim();
  assertLabId(newId);
  const summary = summarize(pack);
  if (summary.labs.some((lab) => lab.id.toLowerCase() === newId.toLowerCase())) {
    throw new Error(`Лаба «${newId}» уже есть`);
  }

  const lootMode = options.lootMode || "copy";
  const created = [];
  const nameMap = new Map();
  const sourceFile = pack.files.find((file) => file.path === from.path);

  if (lootMode === "copy") {
    for (const loot of from.ownLoot) {
      const renamed = renameLootName(loot.name, from.id, newId);
      if (!renamed) continue;
      const path = `LootTables/${renamed}.json`;
      if (pack.files.some((file) => file.path.toLowerCase() === path.toLowerCase())) {
        throw new Error(`Файл уже есть: ${path}`);
      }
      const source = pack.files.find((file) => file.path === loot.path);
      pack.files.push({
        path,
        kind: "loot",
        data: JSON.parse(JSON.stringify(source.data)),
        parseError: null,
      });
      nameMap.set(loot.name, renamed);
      created.push(path);
    }
  } else if (lootMode === "empty") {
    const path = `LootTables/${newId}_1.json`;
    pack.files.push({
      path,
      kind: "loot",
      data: { LootTable: [blankLootItem()] },
      parseError: null,
    });
    created.push(path);
  }

  const location = JSON.parse(JSON.stringify(sourceFile.data));
  location.LocationName = String(options.locationName || "").trim() || newId;
  const offset = options.offset || [0, 0, 0];
  const keycard = String(options.keycardClass || "").trim();

  for (const door of location.KeycardDoors || []) {
    door.Position = shiftVec(door.Position, offset);
    if (options.shiftAlarms && Array.isArray(door.AlarmPositions)) {
      door.AlarmPositions = door.AlarmPositions.map((point) => (isZeroVec(point) ? point : shiftVec(point, offset)));
    }
    if (keycard) door.ItemsToOpen = replaceKeycard(door.ItemsToOpen, from.id, keycard);
    for (const crate of door.LootCrates || []) {
      crate.Position = shiftVec(crate.Position, offset);
      if (lootMode === "empty") crate.LootTableNames = [`${newId}_1`];
      else if (lootMode === "copy") {
        crate.LootTableNames = (crate.LootTableNames || []).map((name) => nameMap.get(name) || name);
      }
    }
  }

  const locationPath = `Locations/0_${newId}.json`;
  if (pack.files.some((file) => file.path.toLowerCase() === locationPath.toLowerCase())) {
    throw new Error(`Файл уже есть: ${locationPath}`);
  }
  pack.files.push({ path: locationPath, kind: "location", data: location, parseError: null });
  created.push(locationPath);

  if (options.addRename && keycard) {
    const renamePath = upsertRename(pack, {
      className: keycard,
      title: options.renameTitle || `Карта ${newId}`,
      description: options.renameDescription || `Открывает локацию ${location.LocationName}`,
      enable: Boolean(options.enableRename),
    });
    if (!created.includes(renamePath)) created.push(renamePath);
  }

  return {
    created,
    renamedLoot: Object.fromEntries(nameMap),
    locationPath,
    locationName: location.LocationName,
  };
}

export function upsertRename(pack, { className, title, description, enable }) {
  let file = pack.files.find((item) => item.kind === "rename" && item.data);
  if (!file) {
    file = { path: "itemsRename.json", kind: "rename", data: blankRename(), parseError: null };
    pack.files.push(file);
  }
  if (!Array.isArray(file.data.ItemRenames)) file.data.ItemRenames = [];
  const existing = file.data.ItemRenames.find((item) => item.ItemClassName === className);
  if (existing) {
    existing.ItemNewName = title;
    existing.ItemNewDescription = description;
  } else {
    file.data.ItemRenames.push({
      ItemClassName: className,
      ItemNewName: title,
      ItemNewDescription: description,
    });
  }
  if (enable) file.data.Enabled = 1;
  return file.path;
}

export function addDoor(pack, labId) {
  const lab = findLabFile(pack, labId);
  if (!lab) throw new Error(`Лаба «${labId}» не найдена`);
  const file = pack.files.find((item) => item.path === lab.path);
  if (!Array.isArray(file.data.KeycardDoors)) file.data.KeycardDoors = [];
  const lootName = lab.ownLoot[0]?.name || "0_DefaultLootTable";
  file.data.KeycardDoors.push(blankDoor(lootName));
  return file.data.KeycardDoors.length - 1;
}

export function addCrate(pack, labId, doorIndex) {
  const lab = findLabFile(pack, labId);
  if (!lab) throw new Error(`Лаба «${labId}» не найдена`);
  const file = pack.files.find((item) => item.path === lab.path);
  const door = file.data.KeycardDoors?.[doorIndex];
  if (!door) throw new Error("Дверь не найдена");
  if (!Array.isArray(door.LootCrates)) door.LootCrates = [];
  door.LootCrates.push(blankCrate(lab.ownLoot[0]?.name || "0_DefaultLootTable"));
  return door.LootCrates.length - 1;
}

export function addTier(pack, labId, style = "gear") {
  const lab = findLabFile(pack, labId);
  if (!lab) throw new Error(`Лаба «${labId}» не найдена`);
  const numbers = lab.ownLoot.map((loot) => {
    const match = loot.name.match(/_(\d+)(?:_consumable)?$/i);
    return match ? Number(match[1]) : 0;
  });
  const next = Math.max(0, ...numbers) + 1;
  let name;
  if (style === "base") name = `Base_Consumables_${labId}_${next}`;
  else if (style === "consumable") name = `${labId}_${next}_consumable`;
  else name = `${labId}_${next}`;
  const path = `LootTables/${name}.json`;
  if (pack.files.some((file) => file.path.toLowerCase() === path.toLowerCase())) {
    throw new Error(`Файл уже есть: ${path}`);
  }
  pack.files.push({
    path,
    kind: "loot",
    data: { LootTable: [blankLootItem()] },
    parseError: null,
  });
  return path;
}

export function addLootRow(pack, lootPath) {
  const file = pack.files.find((item) => item.path === lootPath && item.data);
  if (!file) throw new Error("Таблица лута не найдена");
  if (!Array.isArray(file.data.LootTable)) file.data.LootTable = [];
  file.data.LootTable.push(blankLootItem());
  return file.data.LootTable.length - 1;
}

export function addBlankLab(pack, { id, locationName, keycardClass }) {
  const newId = String(id || "").trim();
  assertLabId(newId);
  if (summarize(pack).labs.some((lab) => lab.id.toLowerCase() === newId.toLowerCase())) {
    throw new Error(`Лаба «${newId}» уже есть`);
  }
  const lootPath = `LootTables/${newId}_1.json`;
  const locationPath = `Locations/0_${newId}.json`;
  pack.files.push({
    path: lootPath,
    kind: "loot",
    data: { LootTable: [blankLootItem()] },
    parseError: null,
  });
  const location = blankLocation(locationName || newId);
  if (keycardClass) location.KeycardDoors[0].ItemsToOpen = [keycardClass, "evg_keycards_All"];
  location.KeycardDoors[0].LootCrates[0].LootTableNames = [`${newId}_1`];
  pack.files.push({ path: locationPath, kind: "location", data: location, parseError: null });
  return { created: [locationPath, lootPath] };
}

export function addBlankStatic(pack, id, locationName) {
  const safe = String(id || "").trim();
  assertLabId(safe);
  const path = `Static_Locations/0_${safe}.json`;
  if (pack.files.some((file) => file.path.toLowerCase() === path.toLowerCase())) {
    throw new Error(`Файл уже есть: ${path}`);
  }
  pack.files.push({
    path,
    kind: "static",
    data: blankStatic(locationName || safe),
    parseError: null,
  });
  return path;
}

export function consumableStyle(lab) {
  const names = lab.ownLoot.map((loot) => loot.name.toLowerCase());
  if (names.some((name) => name.includes("_consumable"))) return "consumable";
  if (names.some((name) => name.startsWith("base_consumables_"))) return "base";
  return "consumable";
}
