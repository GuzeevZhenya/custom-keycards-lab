import { collectLootRefs, lootNameFromPath, summarize } from "./pack.mjs";

function issue(level, file, at, message) {
  return { level, file, at, message };
}

function isNum(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function vec3(value, file, at, bucket, label) {
  if (!Array.isArray(value) || value.length !== 3 || value.some((part) => !isNum(part))) {
    bucket.push(issue("error", file, at, `${label} должна быть массивом из 3 чисел`));
    return false;
  }
  return true;
}

function flag01(value, file, at, bucket, label) {
  if (value !== 0 && value !== 1) {
    bucket.push(issue("error", file, at, `${label} должен быть 0 или 1`));
  }
}

function checkMinMax(item, minKey, maxKey, file, at, bucket, { min = null, max = null } = {}) {
  const lo = item[minKey];
  const hi = item[maxKey];
  if (!isNum(lo) || !isNum(hi)) {
    bucket.push(issue("error", file, at, `${minKey} и ${maxKey} должны быть числами`));
    return;
  }
  if (minKey === "MinQuantity" && lo === -1 && hi === -1) return;
  if (lo > hi) bucket.push(issue("error", file, at, `${minKey} больше ${maxKey}`));
  if (min !== null && (lo < min || hi < min) && !(minKey === "MinQuantity" && (lo === -1 || hi === -1))) {
    bucket.push(issue("error", file, at, `${minKey}/${maxKey} меньше ${min}`));
  }
  if (max !== null && (lo > max || hi > max)) {
    bucket.push(issue("error", file, at, `${minKey}/${maxKey} больше ${max}`));
  }
  if (minKey === "MinQuantity" && (lo === -1 || hi === -1) && lo !== hi) {
    bucket.push(issue("warning", file, at, "Количество -1 лучше ставить и в минимум, и в максимум"));
  }
}

function checkLootItem(item, file, at, bucket, depth) {
  if (depth > 8) {
    bucket.push(issue("error", file, at, "Слишком глубокая вложенность Attachments/Cargo"));
    return;
  }
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    bucket.push(issue("error", file, at, "Строка лута должна быть объектом"));
    return;
  }
  if (!isNum(item.SpawnChance) || item.SpawnChance < 0 || item.SpawnChance > 100) {
    bucket.push(issue("error", file, at, "SpawnChance должен быть числом от 0 до 100"));
  }
  if (!Array.isArray(item.VariantsClassNames) || item.VariantsClassNames.length === 0) {
    bucket.push(issue("error", file, at, "VariantsClassNames не должен быть пустым"));
  } else if (item.VariantsClassNames.some((name) => typeof name !== "string" || !name.trim())) {
    bucket.push(issue("error", file, at, "В VariantsClassNames пустой класс"));
  }
  for (const key of ["MinAmount", "MaxAmount", "MinQuantity", "MaxQuantity", "MinHealth", "MaxHealth"]) {
    if (!Object.prototype.hasOwnProperty.call(item, key)) {
      bucket.push(issue("error", file, at, `Нет поля ${key}`));
    }
  }
  if (Object.prototype.hasOwnProperty.call(item, "MinAmount")) {
    checkMinMax(item, "MinAmount", "MaxAmount", file, at, bucket, { min: 0 });
  }
  if (Object.prototype.hasOwnProperty.call(item, "MinQuantity")) {
    checkMinMax(item, "MinQuantity", "MaxQuantity", file, at, bucket);
  }
  if (Object.prototype.hasOwnProperty.call(item, "MinHealth")) {
    checkMinMax(item, "MinHealth", "MaxHealth", file, at, bucket, { min: 0 });
    if (isNum(item.MinHealth) && isNum(item.MaxHealth) && (item.MinHealth > 100 || item.MaxHealth > 100)) {
      bucket.push(issue("warning", file, at, "Здоровье выше 100. В вики мода предел 0–100"));
    }
  }
  for (const key of ["Attachments", "Cargo"]) {
    if (!Array.isArray(item[key])) {
      bucket.push(issue("error", file, at, `${key} должен быть массивом`));
      continue;
    }
    item[key].forEach((child, index) => checkLootItem(child, file, `${at}.${key}[${index}]`, bucket, depth + 1));
  }
}

function checkCrates(crates, file, at, bucket, knownLoot) {
  if (!Array.isArray(crates)) {
    bucket.push(issue("error", file, at, "LootCrates должен быть массивом"));
    return;
  }
  crates.forEach((crate, index) => {
    const here = `${at}[${index}]`;
    if (!crate || typeof crate !== "object") {
      bucket.push(issue("error", file, here, "Ящик должен быть объектом"));
      return;
    }
    if (typeof crate.ClassName !== "string" || !crate.ClassName.trim()) {
      bucket.push(issue("error", file, `${here}.ClassName`, "Нет класса ящика"));
    }
    vec3(crate.Position, file, `${here}.Position`, bucket, "Позиция ящика");
    vec3(crate.Orientation, file, `${here}.Orientation`, bucket, "Ориентация ящика");
    if (!isNum(crate.SpawnChance) || crate.SpawnChance < 0 || crate.SpawnChance > 100) {
      bucket.push(issue("error", file, `${here}.SpawnChance`, "Шанс ящика должен быть от 0 до 100"));
    } else if (crate.SpawnChance === 0) {
      bucket.push(issue("warning", file, `${here}.SpawnChance`, "Ящик никогда не появится"));
    }
    if (![0, 1, 2].includes(crate.SpawnType)) {
      bucket.push(issue("error", file, `${here}.SpawnType`, "SpawnType должен быть 0, 1 или 2"));
    }
    if (!isNum(crate.UnlockTime) || crate.UnlockTime < 0) {
      bucket.push(issue("error", file, `${here}.UnlockTime`, "UnlockTime должен быть числом от 0"));
    }
    if (!Array.isArray(crate.ItemsToOpen) || crate.ItemsToOpen.some((item) => typeof item !== "string" || !item.trim())) {
      bucket.push(issue("error", file, `${here}.ItemsToOpen`, "ItemsToOpen должен быть массивом классов"));
    } else if (crate.ItemsToOpen.length === 0 && crate.UnlockTime > 0) {
      bucket.push(issue("error", file, `${here}.ItemsToOpen`, "Ящик закрыт, но открывать нечем"));
    }
    if (!isNum(crate.DamageToItem) || crate.DamageToItem < 0) {
      bucket.push(issue("error", file, `${here}.DamageToItem`, "DamageToItem должен быть числом от 0"));
    }
    if (!Array.isArray(crate.LootTableNames) || crate.LootTableNames.length === 0) {
      bucket.push(issue("error", file, `${here}.LootTableNames`, "У ящика нет таблицы лута"));
    } else {
      for (const name of crate.LootTableNames) {
        if (typeof name !== "string" || !name.trim()) {
          bucket.push(issue("error", file, `${here}.LootTableNames`, "Пустое имя таблицы"));
        } else if (!knownLoot.has(name)) {
          bucket.push(issue("error", file, `${here}.LootTableNames`, `Нет файла LootTables/${name}.json`));
        }
      }
    }
    if (vec3(crate.Position, file, `${here}.Position`, [], "Позиция")) {
      const [x, y, z] = crate.Position;
      if (Math.abs(x - 1234.567) < 0.01 && Math.abs(y - 1234.567) < 0.01 && Math.abs(z - 1234.567) < 0.01) {
        bucket.push(issue("warning", file, `${here}.Position`, "Координаты как в примере вики, на карте такого ящика нет"));
      }
    }
  });
}

function checkDoorCommon(door, file, at, bucket, knownLoot) {
  if (!isNum(door.AutoCloseTime) || door.AutoCloseTime < 0) {
    bucket.push(issue("error", file, `${at}.AutoCloseTime`, "AutoCloseTime должен быть числом от 0"));
  }
  if (!Array.isArray(door.ItemsToOpen) || door.ItemsToOpen.length === 0 || door.ItemsToOpen.some((item) => typeof item !== "string" || !item.trim())) {
    bucket.push(issue("error", file, `${at}.ItemsToOpen`, "Нет предмета, которым открывается дверь"));
  }
  if (!isNum(door.DamageToItem) || door.DamageToItem < 0) {
    bucket.push(issue("error", file, `${at}.DamageToItem`, "DamageToItem должен быть числом от 0. Это не проценты"));
  }
  flag01(door.OpenSound, file, `${at}.OpenSound`, bucket, "OpenSound");
  flag01(door.ErrorSound, file, `${at}.ErrorSound`, bucket, "ErrorSound");
  flag01(door.CloseSound, file, `${at}.CloseSound`, bucket, "CloseSound");
  flag01(door.AlarmSound, file, `${at}.AlarmSound`, bucket, "AlarmSound");
  if (typeof door.AlarmSoundSetName !== "string" || !door.AlarmSoundSetName.trim()) {
    bucket.push(issue("error", file, `${at}.AlarmSoundSetName`, "Нет имени звука сирены"));
  }
  if (!Array.isArray(door.AlarmPositions)) {
    bucket.push(issue("error", file, `${at}.AlarmPositions`, "AlarmPositions должен быть массивом. 0 0 0 — звук на самой двери"));
  } else if (door.AlarmPositions.length === 0 && door.AlarmSound === 1) {
    bucket.push(issue("warning", file, `${at}.AlarmPositions`, "Сирена включена, а точек нет. 0 0 0 ставит звук на саму дверь"));
  } else {
    door.AlarmPositions.forEach((point, index) => vec3(point, file, `${at}.AlarmPositions[${index}]`, bucket, "Точка сирены"));
  }
  flag01(door.Notification, file, `${at}.Notification`, bucket, "Notification");
  if (typeof door.NotificationText !== "string") {
    bucket.push(issue("error", file, `${at}.NotificationText`, "NotificationText должен быть строкой"));
  } else if (door.Notification === 1 && !door.NotificationText.trim()) {
    bucket.push(issue("warning", file, `${at}.NotificationText`, "Оповещение включено, а текст пустой"));
  }
  if (typeof door.NotificationLocationName !== "string") {
    bucket.push(issue("error", file, `${at}.NotificationLocationName`, "NotificationLocationName должен быть строкой"));
  }
  if (!isNum(door.NotificationTime) || door.NotificationTime < 0) {
    bucket.push(issue("error", file, `${at}.NotificationTime`, "NotificationTime должен быть числом от 0"));
  }
  checkCrates(door.LootCrates, file, `${at}.LootCrates`, bucket, knownLoot);
}

function checkLocation(file, bucket, knownLoot) {
  const data = file.data;
  if (typeof data.LocationName !== "string" || !data.LocationName.trim()) {
    bucket.push(issue("error", file.path, "LocationName", "Нет названия локации. Оно пишется в логи мода"));
  }
  if (!Array.isArray(data.KeycardDoors)) {
    bucket.push(issue("error", file.path, "KeycardDoors", "Нет массива дверей"));
    return;
  }
  if (data.KeycardDoors.length === 0) {
    bucket.push(issue("warning", file.path, "KeycardDoors", "В локации нет ни одной двери"));
  }
  const seen = [];
  data.KeycardDoors.forEach((door, index) => {
    const at = `KeycardDoors[${index}]`;
    if (!door || typeof door !== "object") {
      bucket.push(issue("error", file.path, at, "Дверь должна быть объектом"));
      return;
    }
    if (typeof door.ClassName !== "string" || !door.ClassName.trim()) {
      bucket.push(issue("error", file.path, `${at}.ClassName`, "Нет класса двери"));
    }
    if (vec3(door.Position, file.path, `${at}.Position`, bucket, "Позиция двери")) {
      const key = door.Position.map((part) => Number(part).toFixed(3)).join(",");
      if (seen.includes(key)) bucket.push(issue("warning", file.path, `${at}.Position`, "Две двери в одной точке"));
      seen.push(key);
      const [x, y, z] = door.Position;
      if (x === 0 && y === 0 && z === 0) bucket.push(issue("warning", file.path, `${at}.Position`, "Дверь в нуле координат"));
    }
    vec3(door.Orientation, file.path, `${at}.Orientation`, bucket, "Ориентация двери");
    if (!isNum(door.Scale) || door.Scale <= 0) {
      bucket.push(issue("error", file.path, `${at}.Scale`, "Scale должен быть больше 0"));
    }
    checkDoorCommon(door, file.path, at, bucket, knownLoot);
  });
}

function checkStatic(file, bucket, knownLoot) {
  const data = file.data;
  if (typeof data.LocationName !== "string" || !data.LocationName.trim()) {
    bucket.push(issue("error", file.path, "LocationName", "Нет названия локации"));
  }
  if (!Array.isArray(data.KeycardBuildings)) {
    bucket.push(issue("error", file.path, "KeycardBuildings", "Нет массива зданий"));
    return;
  }
  data.KeycardBuildings.forEach((building, index) => {
    const at = `KeycardBuildings[${index}]`;
    if (typeof building?.BuildingClassName !== "string" || !building.BuildingClassName.trim()) {
      bucket.push(issue("error", file.path, `${at}.BuildingClassName`, "Нет класса здания"));
    }
    vec3(building?.BuildingPosition, file.path, `${at}.BuildingPosition`, bucket, "Позиция здания");
    if (!Array.isArray(building?.BuildingDoors)) {
      bucket.push(issue("error", file.path, `${at}.BuildingDoors`, "Нет дверей здания"));
      return;
    }
    building.BuildingDoors.forEach((door, doorIndex) => {
      const doorAt = `${at}.BuildingDoors[${doorIndex}]`;
      if (!door || typeof door !== "object") {
        bucket.push(issue("error", file.path, doorAt, "Дверь здания должна быть объектом"));
        return;
      }
      if (!Number.isInteger(door.DoorId) || door.DoorId < 0) {
        bucket.push(issue("error", file.path, `${doorAt}.DoorId`, "DoorId должен быть целым числом от 0"));
      }
      checkDoorCommon(door, file.path, doorAt, bucket, knownLoot);
    });
  });
}

function checkLootFile(file, bucket) {
  if (!Array.isArray(file.data.LootTable)) {
    bucket.push(issue("error", file.path, "LootTable", "Нет массива LootTable"));
    return;
  }
  if (file.data.LootTable.length === 0) {
    bucket.push(issue("warning", file.path, "LootTable", "Таблица пустая, ящик будет без лута"));
  }
  file.data.LootTable.forEach((item, index) => checkLootItem(item, file.path, `LootTable[${index}]`, bucket, 0));
}

function checkRename(file, bucket) {
  flag01(file.data.Enabled, file.path, "Enabled", bucket, "Enabled");
  if (!Array.isArray(file.data.ItemRenames)) {
    bucket.push(issue("error", file.path, "ItemRenames", "ItemRenames должен быть массивом"));
    return;
  }
  file.data.ItemRenames.forEach((item, index) => {
    const at = `ItemRenames[${index}]`;
    for (const key of ["ItemClassName", "ItemNewName", "ItemNewDescription"]) {
      if (typeof item?.[key] !== "string" || !item[key].trim()) {
        bucket.push(issue("error", file.path, `${at}.${key}`, "Пустое поле переименования"));
      }
    }
  });
}

function repairItem(item, notes, file, at) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return;
  for (const key of ["Attachments", "Cargo"]) {
    if (!Array.isArray(item[key])) {
      item[key] = [];
      notes.push(`${file} ${at}: пустой ${key} заменён на []`);
    }
    item[key].forEach((child, index) => repairItem(child, notes, file, `${at}.${key}[${index}]`));
  }
}

export function repairPack(pack) {
  const notes = [];
  const paths = new Set();
  for (const file of pack.files) {
    if (!file.data) continue;
    const before = notes.length;
    if (file.kind === "loot" && Array.isArray(file.data.LootTable)) {
      file.data.LootTable.forEach((item, index) => repairItem(item, notes, file.path, `LootTable[${index}]`));
    }
    const doors = [
      ...(file.data.KeycardDoors || []),
      ...(file.data.KeycardBuildings || []).flatMap((building) => building.BuildingDoors || []),
    ];
    doors.forEach((door, index) => {
      if (door?.AlarmSound === 1 && Array.isArray(door.AlarmPositions) && door.AlarmPositions.length === 0) {
        door.AlarmPositions = [[0, 0, 0]];
        notes.push(`${file.path} дверь ${index + 1}: у включённой сирены поставлена точка 0 0 0`);
      }
    });
    if (notes.length > before) paths.add(file.path);
  }
  return { notes, paths: [...paths] };
}

export function validatePack(pack, extraLootNames = []) {
  const bucket = [];
  const knownLoot = new Set(extraLootNames);
  const lootNames = new Map();

  for (const file of pack.files) {
    if (file.parseError) {
      bucket.push(issue("error", file.path, "", `JSON не читается: ${file.parseError}`));
      continue;
    }
    if (!file.data) continue;
    if (file.kind === "stray") {
      bucket.push(issue("warning", file.path, "", "Файл лежит мимо Locations, LootTables, Static_Locations и itemsRename.json. Мод его не загрузит"));
    }
    if (file.kind === "loot") {
      const name = lootNameFromPath(file.path);
      const prev = lootNames.get(name.toLowerCase());
      if (prev) bucket.push(issue("error", file.path, "", `Имя таблицы совпадает с ${prev}`));
      lootNames.set(name.toLowerCase(), file.path);
      knownLoot.add(name);
      if (file.path.split("/").length !== 2) {
        bucket.push(issue("warning", file.path, "", "Мод читает json только из корня LootTables"));
      }
    }
    if ((file.kind === "location" || file.kind === "static") && file.path.split("/").length !== 2) {
      bucket.push(issue("warning", file.path, "", "Мод читает json только из корня этой папки"));
    }
  }

  const ids = new Map();
  for (const file of pack.files) {
    if (file.kind !== "location" || !file.data) continue;
    const id = file.path.split("/").pop().replace(/\.json$/i, "").replace(/^\d+_/, "");
    const prev = ids.get(id.toLowerCase());
    if (prev) bucket.push(issue("error", file.path, "", `Код лабы «${id}» уже занят файлом ${prev}`));
    ids.set(id.toLowerCase(), file.path);
  }

  for (const file of pack.files) {
    if (!file.data || file.parseError) continue;
    if (file.kind === "location") checkLocation(file, bucket, knownLoot);
    if (file.kind === "static") checkStatic(file, bucket, knownLoot);
    if (file.kind === "loot") checkLootFile(file, bucket);
    if (file.kind === "rename") checkRename(file, bucket);
  }

  const summary = summarize(pack);
  for (const loot of [...summary.unused, ...summary.labs.flatMap((lab) => lab.ownLoot.filter((item) => !item.referenced))]) {
    bucket.push(issue("warning", loot.path, "", "Таблица не указана ни в одном ящике"));
  }

  const referenced = new Set();
  for (const file of pack.files) {
    if (file.data) for (const name of collectLootRefs(file.data)) referenced.add(name);
  }

  bucket.sort((a, b) => a.file.localeCompare(b.file, "en") || a.at.localeCompare(b.at, "en") || a.message.localeCompare(b.message, "ru"));
  return {
    errors: bucket.filter((item) => item.level === "error"),
    warnings: bucket.filter((item) => item.level === "warning"),
    summary,
    referenced: [...referenced],
  };
}
