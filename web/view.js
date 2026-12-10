import { CRATE_CLASS_HINTS, DOOR_CLASS_HINTS, SPAWN_TYPES, consumableStyle, stringifyConfig } from "../src/index.mjs";

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function num(label, value, attrs) {
  return `<label class="field">${esc(label)}<input type="number" step="any" ${attrs} value="${esc(value ?? "")}" /></label>`;
}

let listSeq = 0;

function classes(label, value, names, attrs) {
  listSeq += 1;
  const id = `dl-${listSeq}`;
  const options = [...new Set(names.filter(Boolean))].map((name) => `<option value="${esc(name)}"></option>`).join("");
  return `<label class="field">${esc(label)}<input list="${id}" ${attrs} value="${esc(value || "")}" /><datalist id="${id}">${options}</datalist></label>`;
}

function flag(label, value, field, id, door) {
  const on = Number(value) === 1 ? "selected" : "";
  const off = Number(value) === 0 ? "selected" : "";
  return `<label class="field">${esc(label)}<select data-door-field="${field}" data-id="${esc(id)}" data-door="${door}"><option value="0" ${off}>0 — выкл</option><option value="1" ${on}>1 — вкл</option></select></label>`;
}

function rawBlock(file) {
  return `<div class="door"><h3>JSON файла</h3><textarea id="raw-json">${esc(stringifyConfig(file.data))}</textarea><button type="button" data-action="apply-raw" data-path="${esc(file.path)}">Применить JSON</button></div>`;
}

function crateBlock(id, door, crate, index) {
  const bind = `data-id="${esc(id)}" data-door="${door}" data-crate="${index}"`;
  return `<fieldset class="crate"><legend>Ящик ${index + 1}</legend><div class="grid">
      ${classes("Класс", crate.ClassName, [...CRATE_CLASS_HINTS, crate.ClassName], `data-crate-field="ClassName" ${bind}`)}
      ${num("X", crate.Position?.[0], `data-crate-vec="Position" data-axis="0" ${bind}`)}
      ${num("Y", crate.Position?.[1], `data-crate-vec="Position" data-axis="1" ${bind}`)}
      ${num("Z", crate.Position?.[2], `data-crate-vec="Position" data-axis="2" ${bind}`)}
      ${num("Yaw", crate.Orientation?.[0], `data-crate-vec="Orientation" data-axis="0" ${bind}`)}
      ${num("Шанс", crate.SpawnChance, `data-crate-field="SpawnChance" ${bind}`)}
      <label class="field">Когда появляется<select data-crate-field="SpawnType" ${bind}>${SPAWN_TYPES.map((item) => `<option value="${item.value}" ${Number(crate.SpawnType) === item.value ? "selected" : ""}>${esc(item.label)}</option>`).join("")}</select></label>
      ${num("Взлом, сек", crate.UnlockTime, `data-crate-field="UnlockTime" ${bind}`)}
      ${num("Урон", crate.DamageToItem, `data-crate-field="DamageToItem" ${bind}`)}
    </div>
    <label class="field">Чем вскрывать<input data-crate-list="ItemsToOpen" ${bind} value="${esc((crate.ItemsToOpen || []).join(", "))}" /></label>
    <label class="field">Тиры через запятую. Несколько имён — мод выбирает одно случайно<input data-crate-list="LootTableNames" ${bind} value="${esc((crate.LootTableNames || []).join(", "))}" /></label>
    <button type="button" class="danger" data-action="delete-crate" ${bind}>Удалить ящик</button></fieldset>`;
}

function lootItem(filePath, item, pointer, depth) {
  const bind = `data-path="${esc(filePath)}" data-pointer="${esc(pointer)}"`;
  const nested = ["Attachments", "Cargo"]
    .map((slot) => (item[slot] || []).map((child, index) => lootItem(filePath, child, `${pointer}/${slot}/${index}`, depth + 1)).join(""))
    .join("");
  return `<div class="loot-item" style="margin-left:${depth * 14}px"><div class="grid">
      ${num("Шанс", item.SpawnChance, `data-loot-field="SpawnChance" ${bind}`)}
      <label class="field">Классы через запятую<input data-loot-list="VariantsClassNames" ${bind} value="${esc((item.VariantsClassNames || []).join(", "))}" /></label>
      ${num("Мин. штук", item.MinAmount, `data-loot-field="MinAmount" ${bind}`)}
      ${num("Макс. штук", item.MaxAmount, `data-loot-field="MaxAmount" ${bind}`)}
      ${num("Мин. кол-во", item.MinQuantity, `data-loot-field="MinQuantity" ${bind}`)}
      ${num("Макс. кол-во", item.MaxQuantity, `data-loot-field="MaxQuantity" ${bind}`)}
      ${num("Мин. здоровье", item.MinHealth, `data-loot-field="MinHealth" ${bind}`)}
      ${num("Макс. здоровье", item.MaxHealth, `data-loot-field="MaxHealth" ${bind}`)}
    </div>
    <div class="row">
      <button type="button" class="ghost" data-action="add-child" data-slot="Attachments" ${bind}>Вложение</button>
      <button type="button" class="ghost" data-action="add-child" data-slot="Cargo" ${bind}>В карман</button>
      <button type="button" class="danger" data-action="delete-loot" ${bind}>Удалить</button>
    </div>${nested}</div>`;
}

function doorView(state, file, id, doorIndex) {
  const door = file.data.KeycardDoors[doorIndex];
  const bind = `data-id="${esc(id)}" data-door="${doorIndex}"`;
  return `<h2>${esc(id)} · дверь ${doorIndex + 1}</h2><div class="grid">
      ${classes("Класс двери", door.ClassName, [...DOOR_CLASS_HINTS, door.ClassName], `data-door-field="ClassName" ${bind}`)}
      ${num("X", door.Position?.[0], `data-vec="Position" data-axis="0" ${bind}`)}
      ${num("Y", door.Position?.[1], `data-vec="Position" data-axis="1" ${bind}`)}
      ${num("Z", door.Position?.[2], `data-vec="Position" data-axis="2" ${bind}`)}
      ${num("Yaw", door.Orientation?.[0], `data-vec="Orientation" data-axis="0" ${bind}`)}
      ${num("Pitch", door.Orientation?.[1], `data-vec="Orientation" data-axis="1" ${bind}`)}
      ${num("Roll", door.Orientation?.[2], `data-vec="Orientation" data-axis="2" ${bind}`)}
      ${num("Масштаб", door.Scale, `data-door-field="Scale" ${bind}`)}
      ${num("Закрытие, сек", door.AutoCloseTime, `data-door-field="AutoCloseTime" ${bind}`)}
      ${num("Урон предмету", door.DamageToItem, `data-door-field="DamageToItem" ${bind}`)}
    </div>
    <label class="field">Чем открывать, через запятую<input data-door-list="ItemsToOpen" ${bind} value="${esc((door.ItemsToOpen || []).join(", "))}" /></label>
    <div class="grid">
      ${flag("Звук открытия", door.OpenSound, "OpenSound", id, doorIndex)}
      ${flag("Звук ошибки", door.ErrorSound, "ErrorSound", id, doorIndex)}
      ${flag("Звук закрытия", door.CloseSound, "CloseSound", id, doorIndex)}
      ${flag("Сирена", door.AlarmSound, "AlarmSound", id, doorIndex)}
      ${flag("Оповещение", door.Notification, "Notification", id, doorIndex)}
      ${num("Секунды текста", door.NotificationTime, `data-door-field="NotificationTime" ${bind}`)}
    </div>
    <label class="field">Звук сирены<input data-door-field="AlarmSoundSetName" ${bind} value="${esc(door.AlarmSoundSetName || "")}" /></label>
    <label class="field">Точки сирен, строка = X Y Z<textarea data-alarms="1" ${bind}>${esc((door.AlarmPositions || []).map((point) => (point || []).join(" ")).join("\n"))}</textarea></label>
    <label class="field">Имя места в тексте<input data-door-field="NotificationLocationName" ${bind} value="${esc(door.NotificationLocationName || "")}" /></label>
    <label class="field">Текст оповещения, %1 заменяется именем места<input data-door-field="NotificationText" ${bind} value="${esc(door.NotificationText || "")}" /></label>
    <div class="row"><button type="button" data-action="add-crate" ${bind}>Ящик</button></div>
    ${(door.LootCrates || []).map((crate, index) => crateBlock(id, doorIndex, crate, index)).join("")}
    ${rawBlock(file)}`;
}

function editor(state, helpers) {
  const selected = state.selected;
  if (!selected) return `<p class="muted">Слева выберите лабу, дверь или тир.</p>`;
  if (selected.kind === "lab") {
    const lab = helpers.lab(selected.id);
    if (!lab) return `<p class="bad">Лаба не найдена</p>`;
    return `<h2>${esc(lab.id)}</h2><p>${esc(lab.locationName)} · ${esc(lab.path)}</p>
      <div class="stats"><div class="stat"><b>${lab.doorCount}</b>дверей</div><div class="stat"><b>${lab.crateCount}</b>ящиков</div><div class="stat"><b>${lab.ownLoot.length}</b>тиров</div></div>
      <label class="field">Название в логах<input data-lab-name="${esc(lab.id)}" value="${esc(lab.locationName)}" /></label>
      <div class="row"><button type="button" data-action="add-door" data-id="${esc(lab.id)}">Дверь</button><button type="button" data-action="add-tier" data-id="${esc(lab.id)}" data-style="gear">Тир лута</button><button type="button" class="ghost" data-action="add-tier" data-id="${esc(lab.id)}" data-style="${esc(consumableStyle(lab))}">Тир расходников</button></div>
      <p class="muted">Свои тиры: ${esc(lab.ownLoot.map((loot) => loot.name).join(", ") || "—")}</p>
      <p class="muted">Внешние таблицы не копируются: ${esc(lab.externalLoot.map((loot) => loot.name).join(", ") || "—")}</p>
      <div class="door"><h3>Новые точки</h3><p class="muted">Сценарий: door X Y Z поворот класс, ниже crate X Y Z поворот класс тир. Либо только числа, если меняете уже существующие двери или ящики по порядку.</p>
      <textarea id="point-script" placeholder="door 4500 12 3200 90 evg_outsideDoor_Double&#10;crate 4510 12 3210 0 evg_WoodenCrate_05 Nova_1"></textarea>
      <div class="row"><select id="point-mode"><option value="script-replace">Заменить сценарием</option><option value="script-append">Добавить сценарием</option><option value="crates">Координаты ящиков</option><option value="doors">Координаты дверей</option></select><button type="button" data-action="apply-points" data-id="${esc(lab.id)}">Записать точки</button></div></div>`;
  }
  if (selected.kind === "door") return doorView(state, helpers.location(selected.id), selected.id, selected.door);
  if (selected.kind === "loot") {
    const file = helpers.file(selected.path);
    const filter = state.lootFilter.trim().toLowerCase();
    const rows = (file?.data.LootTable || []).map((item, index) => ({ item, index })).filter(({ item }) => !filter || JSON.stringify(item).toLowerCase().includes(filter));
    return `<h2>${esc(selected.path)}</h2><div class="row"><label class="field grow">Фильтр по классу<input id="loot-filter" value="${esc(state.lootFilter)}" /></label><button type="button" data-action="add-row" data-path="${esc(selected.path)}">Строка лута</button></div>
      <p class="muted">Шанс каждой строки независимый, сумма не обязана быть 100. Количество -1 ставит максимум предмета.</p>
      ${rows.map(({ item, index }) => lootItem(selected.path, item, String(index), 0)).join("") || "<p class='muted'>Нет строк</p>"}
      ${file ? rawBlock(file) : ""}`;
  }
  if (selected.kind === "static") {
    const file = helpers.file(selected.path);
    const buildings = (file?.data.KeycardBuildings || [])
      .map((building, index) => {
        const doors = (building.BuildingDoors || []).map((door) => `дверь ${door.DoorId}, ящиков ${(door.LootCrates || []).length}`).join("; ");
        return `<p>${index + 1}. ${esc(building.BuildingClassName || "без класса")} @ ${esc((building.BuildingPosition || []).join(" "))}<br><span class="muted">${esc(doors || "дверей нет")}</span></p>`;
      })
      .join("");
    return `<h2>${esc(selected.path)}</h2><p>${esc(file?.data.LocationName || "")}</p>${buildings}<p class="muted">Класс здания, позицию и DoorId снимайте предметом EVG_CustomKeycardsHelper. JSON правится ниже.</p>${file ? rawBlock(file) : ""}`;
  }
  const file = helpers.file(selected.path);
  const rows = (file?.data.ItemRenames || [])
    .map(
      (item, index) => `<div class="crate"><label class="field">Класс<input data-rename="ItemClassName" data-index="${index}" value="${esc(item.ItemClassName || "")}" /></label><label class="field">Новое имя<input data-rename="ItemNewName" data-index="${index}" value="${esc(item.ItemNewName || "")}" /></label><label class="field">Описание<input data-rename="ItemNewDescription" data-index="${index}" value="${esc(item.ItemNewDescription || "")}" /></label></div>`,
    )
    .join("");
  return `<h2>Переименование карт</h2><label class="field">Включено<select data-rename-enabled="1"><option value="0" ${Number(file?.data.Enabled) === 0 ? "selected" : ""}>0 — нет</option><option value="1" ${Number(file?.data.Enabled) === 1 ? "selected" : ""}>1 — да</option></select></label>${rows}<button type="button" data-action="add-rename">Добавить карту</button>${file ? rawBlock(file) : ""}`;
}

export function renderApp(state, report, helpers) {
  const info = helpers.summary();
  const labs = (info?.labs || [])
    .map((lab) => {
      const doors = helpers.location(lab.id)?.data.KeycardDoors || [];
      const doorButtons = doors
        .map(
          (door, index) =>
            `<button type="button" class="sub-btn ${state.selected?.kind === "door" && state.selected.id === lab.id && state.selected.door === index ? "active" : ""}" data-action="select" data-kind="door" data-id="${esc(lab.id)}" data-door="${index}">Дверь ${index + 1} · ${esc(door.ClassName || "без класса")}</button>`,
        )
        .join("");
      const lootButtons = lab.ownLoot
        .map(
          (loot) =>
            `<button type="button" class="sub-btn ${state.selected?.path === loot.path ? "active" : ""}" data-action="select" data-kind="loot" data-path="${esc(loot.path)}">${esc(loot.name)} · ${loot.items}</button>`,
        )
        .join("");
      return `<button type="button" class="nav-btn ${state.selected?.kind === "lab" && state.selected.id === lab.id ? "active" : ""}" data-action="select" data-kind="lab" data-id="${esc(lab.id)}">${esc(lab.id)} · ${lab.doorCount} дв. / ${lab.crateCount} ящ.</button>${doorButtons}${lootButtons}`;
    })
    .join("");
  const options = (info?.labs || []).map((lab) => `<option value="${esc(lab.id)}">${esc(lab.id)} — ${esc(lab.locationName)}</option>`).join("");
  const issues = [
    ...(report?.errors || []).map((item) => `<p class="issue bad">Ошибка<br><b>${esc(item.file)} ${esc(item.at)}</b><br>${esc(item.message)}</p>`),
    ...(report?.warnings || []).map((item) => `<p class="issue warn">Замечание<br><b>${esc(item.file)} ${esc(item.at)}</b><br>${esc(item.message)}</p>`),
  ];
  const work = info
    ? `<main class="layout">
      <aside class="panel scroll"><h2>Лабы</h2>${labs || "<p class='muted'>В Locations нет json</p>"}
        <h2>Здания</h2>${(info.staticFiles || []).map((file) => `<button type="button" class="nav-btn ${state.selected?.path === file.path ? "active" : ""}" data-action="select" data-kind="static" data-path="${esc(file.path)}">${esc(file.path)}</button>`).join("") || "<p class='muted'>Нет</p>"}
        ${(info.renames || []).map((file) => `<button type="button" class="nav-btn ${state.selected?.kind === "rename" ? "active" : ""}" data-action="select" data-kind="rename" data-path="${esc(file.path)}">itemsRename.json</button>`).join("")}
        <p class="muted">Общий лут: ${esc(info.shared.map((loot) => loot.name).join(", ") || "—")}<br>Без ящиков: ${esc(info.unused.map((loot) => loot.name).join(", ") || "—")}</p></aside>
      <section class="panel scroll"><h2>Новая лаба</h2><div class="grid">
          <label class="field">Образец точек<select id="clone-from">${options}</select></label>
          <label class="field">Код лабы<input id="clone-id" placeholder="Nova" /></label>
          <label class="field">Имя в логах<input id="clone-name" placeholder="Dungeon Nova" /></label>
          <label class="field">Класс карты<input id="clone-key" placeholder="NSg_KeyCard_Nova" /></label>
          <label class="field">Сдвиг X<input id="clone-x" type="number" step="any" value="0" /></label>
          <label class="field">Сдвиг Y<input id="clone-y" type="number" step="any" value="0" /></label>
          <label class="field">Сдвиг Z<input id="clone-z" type="number" step="any" value="0" /></label>
          <label class="field">Лут<select id="clone-loot"><option value="copy">Копировать тиры и шансы</option><option value="link">Оставить старые тиры</option><option value="empty">Один пустой тир</option></select></label>
        </div>
        <div class="row" style="margin-top:8px"><label class="inline"><input id="clone-alarms" type="checkbox" /> сдвинуть сирены</label><label class="inline"><input id="clone-rename" type="checkbox" checked /> имя карты в itemsRename</label><button type="button" data-action="clone">Собрать лабу</button><button type="button" class="ghost" data-action="blank-lab">Пустая лаба</button><button type="button" class="ghost" data-action="blank-static">Пустые здания</button></div>
        <p class="muted">Сдвиг прибавляется к дверям и ящикам. Сирены Agro и X16 — общие точки карты, поэтому по умолчанию стоят на месте. Урон предмету — не проценты.</p>
        ${editor(state, helpers)}</section>
      <aside class="panel scroll"><h2>Проверка</h2><p class="${report.errors.length ? "bad" : "ok"}">Ошибок: ${report.errors.length}. Замечаний: ${report.warnings.length}.</p>
        ${state.lastCreated.length ? `<div class="check-list">${esc(state.lastCreated.join("\n"))}</div>` : ""}
        <div class="row"><button type="button" data-action="export-new" ${state.lastCreated.length ? "" : "disabled"}>Скачать новую лабу</button><button type="button" class="ghost" data-action="export-all">Скачать всю папку</button><button type="button" class="ghost" data-action="write-dir">Записать в папку</button><button type="button" class="ghost" data-action="repair">Починить пустые поля</button></div>
        <p class="muted">На сервер файлы кладутся в profiles/CustomKeycards. Новый код лабы не затирает старые файлы.</p>
        ${issues.slice(0, 60).join("") || "<p class='ok'>Замечаний нет.</p>"}${issues.length > 60 ? `<p class="muted">Показаны первые 60 из ${issues.length}.</p>` : ""}</aside>
    </main>`
    : `<main class="layout"><section class="panel"><h2>Что делает программа</h2><p>Берёт папку CustomKeycards, раскладывает файлы по лабам, собирает новую лабу из точек Agro, X16 или X18 и переносит тиры, лут и шансы. После сборки JSON проверяется по правилам мода.</p><p class="muted">Папка открывается у вас в браузере. Содержимое сервера никуда не отправляется.</p></section></main>`;
  const note = state.error ? `<span class="bad">${esc(state.error)}</span>` : state.message ? `<span class="ok">${esc(state.message)}</span>` : "";
  return `<header class="app-head"><div><p class="eyebrow">DayZ · Custom Keycards 4.1</p><h1>Сборщик лаб</h1><p class="muted">${esc(state.sourceLabel || "Папка ещё не открыта.")}</p></div><div class="head-actions"><button type="button" class="ghost" data-action="sample">Открыть пример</button><label class="file-btn">Открыть папку<input id="folder" type="file" webkitdirectory directory multiple /></label></div></header>${note ? `<p class="message">${note}</p>` : ""}${work}`;
}
