import { blankCrate, blankDoor, shiftVec } from "./schema.mjs";

function tokensOf(line) {
  return line.replace(/,/g, " ").split(/\s+/).filter(Boolean);
}

function takeNumbers(tokens) {
  const nums = [];
  let index = 0;
  while (index < tokens.length && /^-?\d+(?:\.\d+)?$/.test(tokens[index])) {
    nums.push(Number(tokens[index]));
    index += 1;
  }
  return { nums, rest: tokens.slice(index) };
}

function vecFrom(nums) {
  if (nums.length < 3) return null;
  const position = [nums[0], nums[1], nums[2]];
  let orientation = [0, 0, 0];
  if (nums.length === 4) orientation = [nums[3], 0, 0];
  else if (nums.length >= 6) orientation = [nums[3], nums[4], nums[5]];
  return { position, orientation };
}

function keyword(line) {
  const lower = line.toLowerCase();
  if (lower.startsWith("door ") || lower.startsWith("дверь ")) return "door";
  if (lower.startsWith("crate ") || lower.startsWith("ящик ")) return "crate";
  return "";
}

function stripKeyword(line) {
  return line.replace(/^(door|дверь|crate|ящик)\s+/i, "");
}

export function parsePointScript(text) {
  const doors = [];
  const errors = [];
  let current = null;
  const lines = String(text || "").split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) return;
    const lineNo = index + 1;
    let kind = keyword(line);
    let body = kind ? stripKeyword(line) : line;
    if (!kind && line.includes("|")) {
      const parts = line.split("|").map((part) => part.trim());
      if (parts[0].toLowerCase() === "crate" || parts[0].toLowerCase() === "ящик") {
        kind = "crate";
        body = `${parts[2] || ""} ${parts[3] || ""} ${parts[1] || ""} ${parts[4] || ""}`;
      } else {
        kind = "door";
        body = `${parts[1] || ""} ${parts[2] || ""} ${parts[0] || ""}`;
      }
    }
    if (!kind) {
      errors.push(`Строка ${lineNo}: нужна метка door/дверь или crate/ящик`);
      return;
    }
    const { nums, rest } = takeNumbers(tokensOf(body));
    const vec = vecFrom(nums);
    if (!vec) {
      errors.push(`Строка ${lineNo}: нужны хотя бы X Y Z`);
      return;
    }
    const className = rest[0] || "";
    const lootTableNames = rest.slice(1);
    if (kind === "door") {
      current = { ...vec, className, crates: [] };
      doors.push(current);
      return;
    }
    if (!current) {
      errors.push(`Строка ${lineNo}: ящик указан до первой двери`);
      return;
    }
    current.crates.push({ ...vec, className, lootTableNames });
  });
  return { doors, errors };
}

function applyDoorFields(door, parsed, { keepMissing }) {
  door.Position = parsed.position;
  door.Orientation = parsed.orientation;
  if (parsed.className) door.ClassName = parsed.className;
  else if (!keepMissing && !door.ClassName) door.ClassName = "evg_simpleDoor1";
}

function applyCrateFields(crate, parsed) {
  crate.Position = parsed.position;
  crate.Orientation = parsed.orientation;
  if (parsed.className) crate.ClassName = parsed.className;
  if (parsed.lootTableNames.length > 0) crate.LootTableNames = parsed.lootTableNames;
}

export function applyPointScript(location, text, mode = "replace") {
  const parsed = parsePointScript(text);
  if (parsed.errors.length) return { ok: false, errors: parsed.errors };
  if (parsed.doors.length === 0) return { ok: false, errors: ["В списке нет ни одной двери"] };
  if (!Array.isArray(location.KeycardDoors)) location.KeycardDoors = [];

  if (mode === "append") {
    for (const door of parsed.doors) {
      const next = blankDoor();
      applyDoorFields(next, door, { keepMissing: false });
      next.LootCrates = door.crates.map((crate) => {
        const item = blankCrate(crate.lootTableNames[0] || "0_DefaultLootTable");
        applyCrateFields(item, crate);
        return item;
      });
      location.KeycardDoors.push(next);
    }
    return { ok: true, doors: parsed.doors.length, crates: parsed.doors.reduce((sum, door) => sum + door.crates.length, 0) };
  }

  const errors = [];
  if (location.KeycardDoors.length !== parsed.doors.length) {
    errors.push(`Дверей в лабе ${location.KeycardDoors.length}, в списке ${parsed.doors.length}`);
  }
  location.KeycardDoors.forEach((door, index) => {
    const from = parsed.doors[index];
    if (!from) return;
    const have = Array.isArray(door.LootCrates) ? door.LootCrates.length : 0;
    if (have !== from.crates.length) errors.push(`Дверь ${index + 1}: ящиков ${have}, в списке ${from.crates.length}`);
  });
  if (errors.length) return { ok: false, errors };

  location.KeycardDoors.forEach((door, index) => {
    const from = parsed.doors[index];
    applyDoorFields(door, from, { keepMissing: true });
    from.crates.forEach((crate, crateIndex) => applyCrateFields(door.LootCrates[crateIndex], crate));
  });
  return { ok: true, doors: parsed.doors.length, crates: parsed.doors.reduce((sum, door) => sum + door.crates.length, 0) };
}

export function parseCoordLines(text) {
  const rows = [];
  const errors = [];
  String(text || "")
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const line = raw.trim();
      if (!line || line.startsWith("#") || line.startsWith("//")) return;
      const { nums, rest } = takeNumbers(tokensOf(line));
      const vec = vecFrom(nums);
      if (!vec || rest.length) {
        errors.push(`Строка ${index + 1}: ожидаются только числа X Y Z и необязательный поворот`);
        return;
      }
      rows.push(vec);
    });
  return { rows, errors };
}

export function applyCoordLines(location, text, target) {
  const parsed = parseCoordLines(text);
  if (parsed.errors.length) return { ok: false, errors: parsed.errors };
  if (target === "doors") {
    const doors = location.KeycardDoors || [];
    if (doors.length !== parsed.rows.length) {
      return { ok: false, errors: [`Дверей ${doors.length}, строк ${parsed.rows.length}`] };
    }
    doors.forEach((door, index) => {
      door.Position = parsed.rows[index].position;
      door.Orientation = parsed.rows[index].orientation;
    });
    return { ok: true, count: doors.length };
  }
  const crates = [];
  for (const door of location.KeycardDoors || []) {
    for (const crate of door.LootCrates || []) crates.push(crate);
  }
  if (crates.length !== parsed.rows.length) {
    return { ok: false, errors: [`Ящиков ${crates.length}, строк ${parsed.rows.length}`] };
  }
  crates.forEach((crate, index) => {
    crate.Position = parsed.rows[index].position;
    crate.Orientation = parsed.rows[index].orientation;
  });
  return { ok: true, count: crates.length };
}

export function shiftLocation(location, offset, shiftAlarms = false) {
  for (const door of location.KeycardDoors || []) {
    door.Position = shiftVec(door.Position, offset);
    if (shiftAlarms) door.AlarmPositions = (door.AlarmPositions || []).map((point) => shiftVec(point, offset));
    for (const crate of door.LootCrates || []) crate.Position = shiftVec(crate.Position, offset);
  }
  return location;
}
