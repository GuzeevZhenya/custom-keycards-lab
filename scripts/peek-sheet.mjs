import fs from "node:fs";

const root = process.argv[2];
const sheetName = process.argv[3];
const limit = Number(process.argv[4] || 4);

const strings = [];
const shared = fs.readFileSync(`${root}/xl/sharedStrings.xml`, "utf8");
const si = shared.split(/<si[\s>]/).slice(1);
for (const block of si) {
  const texts = [...block.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((match) =>
    match[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
  );
  strings.push(texts.join(""));
}

const xml = fs.readFileSync(`${root}/xl/worksheets/${sheetName}`, "utf8");
const rows = [...xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];
for (const row of rows.slice(0, limit)) {
  const cells = [...row[2].matchAll(/<c r="([A-Z]+)\d+"([^>]*)>(?:<v>([\s\S]*?)<\/v>)?/g)];
  const values = cells.map((cell) => {
    const ref = cell[1];
    const attrs = cell[2];
    const raw = cell[3] ?? "";
    const value = attrs.includes('t="s"') ? strings[Number(raw)] : raw;
    return `${ref}:${value}`;
  });
  console.log(`R${row[1]} ${values.join(" | ")}`);
}
console.log("rows", rows.length, "strings", strings.length);
