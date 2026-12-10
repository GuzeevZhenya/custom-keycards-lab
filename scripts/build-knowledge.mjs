import fs from "node:fs";
import path from "node:path";

const root = process.argv[2];
const outFile = process.argv[3];
if (!root || !outFile) {
  console.error("node scripts/build-knowledge.mjs <unzipped-xlsx> <out.json>");
  process.exit(1);
}

const GROUPS = {
  ОББ: ["Оружие ближнего боя", "ближний"],
  ОДБ: ["Оружие дальнего боя", "ствол"],
  МО: ["Модули на оружие", "обвес"],
  БП: ["Боеприпасы", "патроны"],
  ВГ: ["Взрывчатка и гранаты", "взрыв"],
  СН: ["Снаряжение", "снаряга"],
  МС: ["Модули на снаряжение", "модуль"],
  ШП: ["Шевроны и патчи", "шеврон"],
  Э: ["Электроника", "электро"],
  И: ["Инструменты", "инструмент"],
  М: ["Медицина", "медицина"],
  П: ["Продовольствие", "еда"],
  ОК: ["Оборудование для крафта", "крафт"],
  ФК: ["Фурнитура и контейнеры", "тара"],
  Д: ["Деньги", "деньги"],
  Т: ["Трофеи", "трофей"],
  Р: ["Разное", "разное"],
  ЖС: ["Живые существа", "существо"],
  ТС: ["Транспортные средства", "транспорт"],
};

const RARITY = {
  "-": "вне тира",
  0: "хлам",
  1: "обычный",
  2: "нечастый",
  3: "редкий",
  4: "очень редкий",
  5: "раритет",
  6: "уникальный",
  7: "особый",
};

function decode(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const sharedXml = fs.readFileSync(path.join(root, "xl/sharedStrings.xml"), "utf8");
const strings = sharedXml
  .split(/<si[ >]/)
  .slice(1)
  .map((block) => decode([...block.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((match) => match[1]).join("")));

function rowsOf(file) {
  const xml = fs.readFileSync(file, "utf8");
  return [...xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
    const cells = {};
    for (const cell of row[2].matchAll(/<c r="([A-Z]+)\d+"([^>]*)>(?:<v>([\s\S]*?)<\/v>)?/g)) {
      const raw = cell[3] ?? "";
      cells[cell[1]] = cell[2].includes('t="s"') ? strings[Number(raw)] || "" : raw;
    }
    return cells;
  });
}

function nextCol(letter) {
  const chars = letter.split("");
  let index = chars.length - 1;
  while (index >= 0) {
    if (chars[index] !== "Z") {
      chars[index] = String.fromCharCode(chars[index].charCodeAt(0) + 1);
      return chars.join("");
    }
    chars[index] = "A";
    index -= 1;
  }
  return `A${chars.join("")}`;
}

function prevCol(letter) {
  if (letter === "A") return "";
  const chars = letter.split("");
  let index = chars.length - 1;
  while (index >= 0) {
    if (chars[index] !== "A") {
      chars[index] = String.fromCharCode(chars[index].charCodeAt(0) - 1);
      return chars.join("");
    }
    chars[index] = "Z";
    index -= 1;
  }
  return chars.slice(1).join("") || "A";
}

function headerMap(cells) {
  const map = {};
  for (const [letter, value] of Object.entries(cells)) map[value.replace(/\s+/g, " ").trim()] = letter;
  return map;
}

const workbook = fs.readFileSync(path.join(root, "xl/workbook.xml"), "utf8");
const rels = fs.readFileSync(path.join(root, "xl/_rels/workbook.xml.rels"), "utf8");
const relMap = Object.fromEntries([...rels.matchAll(/Id="(rId\d+)"[^>]*Target="worksheets\/(sheet\d+\.xml)"/g)].map((match) => [match[1], match[2]]));
const sheets = [...workbook.matchAll(/name="([^"]+)"[^>]*r:id="(rId\d+)"/g)].map((match) => ({ name: match[1], file: relMap[match[2]] }));

const byClass = new Map();
for (const sheet of sheets) {
  if (!GROUPS[sheet.name]) continue;
  const rows = rowsOf(path.join(root, "xl/worksheets", sheet.file));
  const headerIndex = rows.findIndex((cells) => Object.values(cells).some((value) => value.replace(/\s+/g, " ").trim() === "Название"));
  if (headerIndex < 0) {
    console.log(`пропуск ${sheet.name}: нет колонки Название`);
    continue;
  }
  const headers = headerMap(rows[headerIndex]);
  const nameCol = headers["Название"];
  const classCol = nextCol(nameCol);
  const kindCol = prevCol(nameCol);
  const whereCol = Object.entries(headers).find(([title]) => title.startsWith("Применение"))?.[1] || "";
  const noteCol = Object.entries(headers).find(([title]) => title.startsWith("Примечание"))?.[1] || "";
  const tierTitle = rows[headerIndex].A || "";
  const tierMode = tierTitle.includes("Класс") ? "armor" : tierTitle.includes("Тир") ? "color" : "mark";
  let lastKind = "";
  let lastTier = "";
  let added = 0;
  for (const cells of rows.slice(headerIndex + 1)) {
    const className = (cells[classCol] || "").trim();
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(className)) continue;
    const ru = (cells[nameCol] || "").trim() || className;
    const kind = (cells[kindCol] || "").trim() || lastKind;
    const tierRaw = (cells.A || "").trim() || lastTier;
    if (kind) lastKind = kind;
    if (tierRaw) lastTier = tierRaw;
    const where = whereCol ? (cells[whereCol] || "").trim() : "";
    const note = noteCol ? (cells[noteCol] || "").trim() : "";
    const item = { className, ru, group: sheet.name, kind, tier: tierRaw, tierMode, where, note };
    const prev = byClass.get(className);
    if (!prev) byClass.set(className, item);
    else if (!/[А-Яа-яЁё]/.test(prev.ru) && /[А-Яа-яЁё]/.test(ru)) byClass.set(className, item);
    added += 1;
  }
  console.log(`${sheet.name}: строк класса ${added}, режим ${tierMode}, имя ${nameCol}, класс ${classCol}`);
}

const items = [...byClass.values()]
  .sort((a, b) => a.ru.localeCompare(b.ru, "ru") || a.className.localeCompare(b.className))
  .map((item) => [item.className, item.ru, item.group, item.kind, item.tier, item.tierMode, item.where, item.note]);

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(
  outFile,
  JSON.stringify({
    source: "https://docs.google.com/spreadsheets/d/1gBh9Z-02lYCUFdCRUX_U9Q7Kx5WaLCa3468FfFD5-B0",
    groups: Object.fromEntries(Object.entries(GROUPS).map(([code, [title, shelf]]) => [code, { title, shelf }])),
    rarity: RARITY,
    items,
  }),
);
console.log(`уникальных классов ${items.length}, файл ${outFile}, байт ${fs.statSync(outFile).size}`);
