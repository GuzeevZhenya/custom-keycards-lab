import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  applyCoordLines,
  applyPointScript,
  belongsToLab,
  cloneLab,
  loadPack,
  renameLootName,
  repairPack,
  summarize,
  validatePack,
  zipFiles,
} from "../src/index.mjs";

const demoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/demo");

function readDemo() {
  const entries = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".json")) {
        entries.push({ path: path.relative(demoRoot, full), text: fs.readFileSync(full, "utf8") });
      }
    }
  };
  walk(demoRoot);
  return entries;
}

test("пример раскладывается на лабы Agro и X16", () => {
  const pack = loadPack(readDemo());
  const summary = summarize(pack);
  assert.deepEqual(
    summary.labs.map((lab) => lab.id),
    ["Agro", "X16"],
  );
  const agro = summary.labs[0];
  assert.equal(agro.locationName, "Dungeon Agroprom");
  assert.equal(agro.doorCount, 1);
  assert.equal(agro.crateCount, 2);
  assert.deepEqual(
    agro.ownLoot.map((loot) => loot.name),
    ["Agro_1", "Base_Consumables_Agro_1"],
  );
  assert.deepEqual(
    summary.labs[1].externalLoot.map((loot) => loot.name),
    ["0_DefaultLootTable"],
  );
  assert.deepEqual(
    summary.shared.map((loot) => loot.name),
    ["0_DefaultLootTable"],
  );
  assert.equal(summary.unused.length, 0);
  const report = validatePack(pack);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
});

test("имена тиров узнают свою лабу и не путают X1 с X16", () => {
  assert.equal(belongsToLab("X16_1_consumable", "X16"), true);
  assert.equal(belongsToLab("Base_Consumables_X16", "X16"), true);
  assert.equal(belongsToLab("Base_Consumables_1", "X16"), false);
  assert.equal(belongsToLab("X16_1", "X1"), false);
  assert.equal(renameLootName("X16_1_consumable", "X16", "Yard"), "Yard_1_consumable");
  assert.equal(renameLootName("Base_Consumables_Agro_1", "Agro", "Nova"), "Base_Consumables_Nova_1");
  assert.equal(renameLootName("0_DefaultLootTable", "Agro", "Nova"), null);
});

test("копия Agro переносит точки, тиры и карту, сирены остаются", () => {
  const pack = loadPack(readDemo());
  const created = cloneLab(pack, {
    fromId: "Agro",
    newId: "Nova",
    locationName: "Dungeon Nova",
    keycardClass: "NSg_KeyCard_Nova",
    offset: [50, 0, -5],
    addRename: true,
    renameTitle: "Карта Nova",
  });
  const nova = pack.files.find((file) => file.path === "Locations/0_Nova.json");
  const door = nova.data.KeycardDoors[0];
  assert.deepEqual(door.Position, [1050, 10, 1995]);
  assert.deepEqual(door.AlarmPositions[0], [9, 8, 7]);
  assert.deepEqual(door.ItemsToOpen, ["NSg_KeyCard_Nova", "evg_keycards_All"]);
  assert.deepEqual(door.LootCrates[0].LootTableNames, ["Nova_1"]);
  assert.deepEqual(door.LootCrates[1].LootTableNames, ["Base_Consumables_Nova_1"]);
  assert.deepEqual(door.LootCrates[0].Position, [1051, 10, 1996]);
  assert.ok(created.created.includes("LootTables/Nova_1.json"));
  assert.equal(pack.files.find((file) => file.path === "itemsRename.json").data.ItemRenames.at(-1).ItemClassName, "NSg_KeyCard_Nova");
  const report = validatePack(pack);
  assert.deepEqual(report.errors, []);
});

test("сценарий точек заменяет двери и ящики только если счёт сошёлся", () => {
  const pack = loadPack(readDemo());
  const location = pack.files.find((file) => file.path === "Locations/0_Agro.json").data;
  const broken = applyPointScript(location, "door 1 2 3 4 evg_simpleDoor1\ncrate 4 5 6 evg_WoodenCrate_01 Agro_1\n");
  assert.equal(broken.ok, false);
  assert.deepEqual(location.KeycardDoors[0].Position, [1000, 10, 2000]);

  const applied = applyPointScript(
    location,
    ["door 11 12 13 90 evg_simpleDoor1", "crate 21 22 23 15 evg_WoodenCrate_05 Agro_1", "crate 31 32 33 evg_WoodenCrate_01 Base_Consumables_Agro_1"].join("\n"),
  );
  assert.equal(applied.ok, true);
  assert.deepEqual(location.KeycardDoors[0].Position, [11, 12, 13]);
  assert.deepEqual(location.KeycardDoors[0].Orientation, [90, 0, 0]);
  assert.deepEqual(location.KeycardDoors[0].LootCrates[1].Position, [31, 32, 33]);
  assert.equal(location.KeycardDoors[0].ClassName, "evg_simpleDoor1");
});

test("список координат ящиков отклоняет лишнюю строку", () => {
  const pack = loadPack(readDemo());
  const location = pack.files.find((file) => file.path === "Locations/0_X16.json").data;
  const result = applyCoordLines(location, "1 2 3\n", "crates");
  assert.equal(result.ok, false);
  assert.deepEqual(location.KeycardDoors[0].LootCrates[0].Position, [3010, 20, 4010]);
});

test("битый шанс и битый json помечаются ошибкой", () => {
  const pack = loadPack([
    { path: "LootTables/Bad.json", text: "{" },
    {
      path: "LootTables/Wide.json",
      text: JSON.stringify({
        LootTable: [
          {
            SpawnChance: 140,
            VariantsClassNames: ["Apple"],
            MinAmount: 2,
            MaxAmount: 1,
            MinQuantity: -1,
            MaxQuantity: -1,
            MinHealth: 10,
            MaxHealth: 20,
            Attachments: [],
            Cargo: [],
          },
        ],
      }),
    },
    { path: "notes.json", text: "{\"ok\":true}" },
  ]);
  const report = validatePack(pack);
  assert.ok(report.errors.some((item) => item.file === "LootTables/Bad.json"));
  assert.ok(report.errors.some((item) => item.message.includes("SpawnChance")));
  assert.ok(report.errors.some((item) => item.message.includes("MinAmount")));
  assert.ok(report.warnings.some((item) => item.file === "notes.json"));
});

test("пустые точки сирены и здоровье выше 100 не валят рабочий конфиг", () => {
  const pack = loadPack(readDemo());
  const door = pack.files.find((file) => file.path === "Locations/0_Agro.json").data.KeycardDoors[0];
  door.AlarmSound = 0;
  door.AlarmPositions = [];
  const loot = pack.files.find((file) => file.path === "LootTables/Agro_1.json").data.LootTable[0];
  loot.MinHealth = 200;
  loot.MaxHealth = 200;
  const report = validatePack(pack);
  assert.equal(report.errors.length, 0);
  assert.ok(report.warnings.some((item) => item.message.includes("Здоровье выше 100")));
  door.AlarmSound = 1;
  const withAlarm = validatePack(pack);
  assert.ok(withAlarm.warnings.some((item) => item.message.includes("Сирена включена")));
});

test("починка дописывает пустой Cargo", () => {
  const pack = loadPack([
    {
      path: "LootTables/Gap.json",
      text: JSON.stringify({
        LootTable: [
          {
            SpawnChance: 10,
            VariantsClassNames: ["kr_g36"],
            MinAmount: 1,
            MaxAmount: 1,
            MinQuantity: -1,
            MaxQuantity: -1,
            MinHealth: 100,
            MaxHealth: 100,
            Attachments: [],
          },
        ],
      }),
    },
  ]);
  assert.ok(validatePack(pack).errors.some((item) => item.message.includes("Cargo")));
  const fixed = repairPack(pack);
  assert.deepEqual(fixed.paths, ["LootTables/Gap.json"]);
  assert.deepEqual(pack.files[0].data.LootTable[0].Cargo, []);
  assert.equal(validatePack(pack).errors.length, 0);
});

test("zip хранит путь файла", () => {
  const bytes = zipFiles([{ path: "Locations/0_Nova.json", text: "{}\n" }]);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  const name = new TextDecoder().decode(bytes.slice(30, 30 + "Locations/0_Nova.json".length));
  assert.equal(name, "Locations/0_Nova.json");
});
