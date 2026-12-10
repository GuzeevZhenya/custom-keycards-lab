export {
  DOOR_CLASS_HINTS,
  CRATE_CLASS_HINTS,
  SPAWN_TYPES,
  blankLootItem,
  blankCrate,
  blankDoor,
  blankLocation,
  blankStatic,
  blankRename,
  stringifyConfig,
  shiftVec,
} from "./schema.mjs";

export {
  normalizeRel,
  kindOf,
  labIdFromFileName,
  lootNameFromPath,
  belongsToLab,
  renameLootName,
  loadPack,
  summarize,
  cloneLab,
  addDoor,
  addCrate,
  addTier,
  addLootRow,
  addBlankLab,
  addBlankStatic,
  consumableStyle,
  collectLootRefs,
} from "./pack.mjs";

export { validatePack, repairPack } from "./validate.mjs";
export { parsePointScript, applyPointScript, parseCoordLines, applyCoordLines, shiftLocation } from "./points.mjs";
export { zipFiles } from "./zip.mjs";

import { stringifyConfig } from "./schema.mjs";

export function filesToText(pack, onlyPaths = null) {
  const allow = onlyPaths ? new Set(onlyPaths) : null;
  return pack.files
    .filter((file) => file.data && file.kind !== "stray" && (!allow || allow.has(file.path)))
    .map((file) => ({ path: file.path, text: stringifyConfig(file.data) }));
}
