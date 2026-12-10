import fs from "node:fs";
import path from "node:path";
import {
  applyCoordLines,
  applyPointScript,
  cloneLab,
  filesToText,
  loadPack,
  lootNameFromPath,
  repairPack,
  summarize,
  validatePack,
} from "./src/index.mjs";

const HELP = `Сборщик лаб Custom Keycards

  node cli.mjs scan <папка>
  node cli.mjs validate <папка> [--base <другая папка>]
  node cli.mjs clone <папка> --from Agro --id Nova --name "Dungeon Nova" --keycard NSg_KeyCard_Nova --offset 0,0,0 --out <куда>
  node cli.mjs points <папка> --lab Agro --script points.txt --out <куда>
  node cli.mjs repair <папка> --out <куда>

clone пишет только новые файлы. Исходную папку не меняет.
--loot copy|link|empty     копировать тиры, оставить старые ссылки или один пустой тир
--shift-alarms             сдвинуть и точки сирен
--rename                   добавить карту в itemsRename.json
--enable-rename            включить Enabled в itemsRename.json
--base                     папка, где уже лежат общие таблицы лута
points --mode replace|append
points --target crates|doors   вместо сценария door/crate, если в файле только координаты
`;

function readFlags(argv) {
  const flags = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      flags._.push(token);
      continue;
    }
    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) flags[key] = true;
    else {
      flags[key] = next;
      index += 1;
    }
  }
  return flags;
}

function readFolder(dir) {
  const entries = [];
  const walk = (current) => {
    for (const name of fs.readdirSync(current)) {
      const full = path.join(current, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (name.toLowerCase().endsWith(".json")) {
        entries.push({ path: path.relative(dir, full), text: fs.readFileSync(full, "utf8") });
      }
    }
  };
  walk(dir);
  return entries;
}

function lootNames(pack) {
  return pack.files.filter((file) => file.kind === "loot" && file.data).map((file) => lootNameFromPath(file.path));
}

function printLabs(summary) {
  console.log(`Лаб: ${summary.labs.length}`);
  for (const lab of summary.labs) {
    console.log(`- ${lab.id} | ${lab.locationName || "без названия"} | ${lab.path}`);
    console.log(`  двери ${lab.doorCount}, ящики ${lab.crateCount}`);
    console.log(`  тиры: ${lab.ownLoot.map((loot) => loot.name).join(", ") || "—"}`);
    console.log(`  внешний лут: ${lab.externalLoot.map((loot) => loot.name).join(", ") || "—"}`);
  }
  console.log(`Общие таблицы: ${summary.shared.map((loot) => loot.name).join(", ") || "—"}`);
  console.log(`Нигде не стоят: ${summary.unused.map((loot) => loot.name).join(", ") || "—"}`);
  console.log(`Статичные локации: ${summary.staticFiles.map((file) => file.path).join(", ") || "—"}`);
  if (summary.stray.length) console.log(`Мимо папок мода: ${summary.stray.map((file) => file.path).join(", ")}`);
  if (summary.broken.length) {
    console.log(`Битый JSON: ${summary.broken.map((file) => `${file.path}: ${file.parseError}`).join("; ")}`);
  }
}

function printReport(report) {
  for (const item of report.errors) console.log(`ОШИБКА\t${item.file}\t${item.at}\t${item.message}`);
  for (const item of report.warnings) console.log(`ЗАМЕЧАНИЕ\t${item.file}\t${item.at}\t${item.message}`);
  console.log(`Итого: ошибок ${report.errors.length}, замечаний ${report.warnings.length}`);
}

function writeOut(dir, files) {
  for (const file of files) {
    const full = path.join(dir, file.path);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, file.text, "utf8");
  }
}

function requireDir(folder) {
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    console.error(`Папка не найдена: ${folder || ""}`);
    process.exit(1);
  }
}

const flags = readFlags(process.argv.slice(2));
const command = flags._[0];
const folder = flags._[1];

if (!command || command === "help") {
  console.log(HELP);
  process.exit(command ? 0 : 1);
}

requireDir(folder);
const sourceEntries = readFolder(folder);
const pack = loadPack(sourceEntries);

if (command === "scan" || command === "validate") {
  let extra = [];
  if (flags.base) {
    requireDir(flags.base);
    extra = lootNames(loadPack(readFolder(flags.base)));
  }
  const report = validatePack(pack, extra);
  printLabs(report.summary);
  printReport(report);
  process.exit(report.errors.length ? 1 : 0);
}

if (command === "clone") {
  if (!flags.from || !flags.id || !flags.out) {
    console.error("Нужны --from, --id и --out");
    process.exit(1);
  }
  const offset = String(flags.offset || "0,0,0")
    .split(",")
    .map((part) => Number(part.trim()));
  if (offset.length !== 3 || offset.some((part) => !Number.isFinite(part))) {
    console.error("--offset пишется как X,Y,Z");
    process.exit(1);
  }
  const knownBefore = lootNames(pack);
  let created;
  try {
    created = cloneLab(pack, {
      fromId: flags.from,
      newId: flags.id,
      locationName: flags.name || flags.id,
      keycardClass: flags.keycard || "",
      offset,
      shiftAlarms: Boolean(flags["shift-alarms"]),
      lootMode: flags.loot || "copy",
      addRename: Boolean(flags.rename),
      enableRename: Boolean(flags["enable-rename"]),
      renameTitle: flags["rename-title"],
      renameDescription: flags["rename-text"],
    });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const texts = filesToText(pack, created.created);
  writeOut(flags.out, texts);
  const createdPack = loadPack(texts.map((file) => ({ path: file.path, text: file.text })));
  const report = validatePack(createdPack, knownBefore);
  console.log(`Записано в ${flags.out}`);
  for (const file of texts) console.log(`  ${file.path}`);
  printReport(report);
  process.exit(report.errors.length ? 1 : 0);
}

if (command === "repair") {
  if (!flags.out) {
    console.error("Нужен --out. Исходная папка не меняется");
    process.exit(1);
  }
  const fixed = repairPack(pack);
  if (!fixed.paths.length) {
    console.log("Чинить нечего");
    process.exit(0);
  }
  const texts = filesToText(pack, fixed.paths);
  writeOut(flags.out, texts);
  for (const line of fixed.notes) console.log(line);
  console.log(`Записано исправленных файлов: ${texts.length}`);
  const report = validatePack(loadPack(texts), lootNames(pack));
  printReport(report);
  process.exit(report.errors.length ? 1 : 0);
}

if (command === "points") {
  if (!flags.lab || !flags.script || !flags.out) {
    console.error("Нужны --lab, --script и --out");
    process.exit(1);
  }
  const summary = summarize(pack);
  const lab = summary.labs.find((item) => item.id === flags.lab);
  if (!lab) {
    console.error(`Лаба «${flags.lab}» не найдена. Есть: ${summary.labs.map((item) => item.id).join(", ")}`);
    process.exit(1);
  }
  const file = pack.files.find((item) => item.path === lab.path);
  const script = fs.readFileSync(flags.script, "utf8");
  const result = flags.target ? applyCoordLines(file.data, script, flags.target) : applyPointScript(file.data, script, flags.mode || "replace");
  if (!result.ok) {
    for (const error of result.errors) console.error(error);
    process.exit(1);
  }
  const texts = filesToText(pack, [file.path]);
  writeOut(flags.out, texts);
  const report = validatePack(loadPack(texts), lootNames(pack));
  console.log(`Точки записаны: ${path.join(flags.out, file.path)}`);
  printReport(report);
  process.exit(report.errors.length ? 1 : 0);
}

console.error(`Неизвестная команда: ${command}`);
console.log(HELP);
process.exit(1);
