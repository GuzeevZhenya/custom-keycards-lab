import fs from "node:fs";
import path from "node:path";
import { loadPack, validatePack } from "../src/index.mjs";

const folder = process.argv[2];
const entries = [];
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (name.toLowerCase().endsWith(".json")) entries.push({ path: path.relative(folder, full), text: fs.readFileSync(full, "utf8") });
  }
};
walk(folder);
const report = validatePack(loadPack(entries));
const tally = new Map();
for (const item of [...report.errors, ...report.warnings]) {
  const key = `${item.level}: ${item.message}`;
  tally.set(key, (tally.get(key) || 0) + 1);
}
console.log(`files ${entries.length} errors ${report.errors.length} warnings ${report.warnings.length}`);
for (const lab of report.summary.labs) {
  console.log(`${lab.id}\tdoors ${lab.doorCount}\tcrates ${lab.crateCount}\ttiers ${lab.ownLoot.map((loot) => loot.name).join(",")}\texternal ${lab.externalLoot.map((loot) => loot.name).join(",") || "—"}`);
}
console.log(`unused ${report.summary.unused.map((loot) => loot.name).join(",") || "—"}`);
console.log(`shared ${report.summary.shared.map((loot) => loot.name).join(",") || "—"}`);
console.log(`stray ${report.summary.stray.map((file) => file.path).join(",") || "—"}`);
console.log("---");
for (const [key, count] of [...tally.entries()].sort((a, b) => b[1] - a[1])) console.log(`${count}\t${key}`);
