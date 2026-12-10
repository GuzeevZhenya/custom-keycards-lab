# Продолжить завтра

Проект: `F:\cursor-projects\custom-keycards-lab`.  
Мод: [Custom Keycards 4.1](https://github.com/EvgenyN-Lowner/Custom-Keycards/wiki).  
Живая папка сервера: `D:\Данжи\CustomKeycards`. Её в git нет и класть не нужно. Копии сборки лежат в `out/` — папка в `.gitignore`.

Запуск проверки: `node --test`. Сайт: `node server.mjs`, затем `http://127.0.0.1:4173`.

## Уже сделано

Сайт и CLI читают папку `CustomKeycards`, раскладывают json по лабам и собирают новую лабу из точек Agro, X16, X18 или любой другой.

- `Locations/0_Agro.json` даёт код лабы `Agro`. Так же устроены X16 и X18.
- Свои тиры: имя равно коду, либо `Agro_…`, либо `Base_Consumables_Agro`. `X1` не забирает таблицы `X16`.
- `clone` копирует двери, ящики, шансы и лут, подменяет класс карты и переименовывает тиры. Сдвиг X Y Z двигает двери и ящики. Сирены не двигаются, пока не включена отдельная галка: на Agro и X16 это общие точки карты, а `0 0 0` — звук на самой двери.
- Режимы лута: `copy`, `link`, `empty`.
- Точки можно заменить сценарием `door` / `crate` или списком координат по порядку.
- Проверка JSON идёт по вики мода: шансы 0–100, `SpawnType` 0/1/2, пустые классы, битые ссылки на таблицы, здоровье, сирены.
- `repair` дописывает пропущенные `Attachments` и `Cargo` как `[]` и ставит `0 0 0` включённой сирене без точек. Исходную папку не трогает, пишет в `--out`.
- В браузере проверено на примере: сборка лабы `Nova` из Agro, 4 файла, 0 ошибок, координаты двери `1000 10 2000`, карта `NSg_KeyCard_Nova` плюс `evg_keycards_All`, тиры `Nova_1` и `Base_Consumables_Nova_1`. Код лабы `1` показывает ошибку. На ширине 375 страница не разъезжается.
- На живой папке собраны и проверены три копии в `out/from-agro`, `out/from-x16`, `out/from-x18`. Счёт точек совпал с исходниками: Agro 5 дверей и 55 ящиков, X16 13 и 40, X18 11 и 71. У X18 внешний лут `Base_Consumables_1` … `Base_Consumables_5` не копируется, ссылки остаются.

Команды:

```powershell
node cli.mjs scan "D:\Данжи\CustomKeycards"
node cli.mjs validate "D:\Данжи\CustomKeycards"
node cli.mjs clone "D:\Данжи\CustomKeycards" --from Agro --id Nova --name "Dungeon Nova" --keycard NSg_KeyCard_Nova --offset 100,0,0 --out D:\path\out
node cli.mjs repair "D:\Данжи\CustomKeycards" --out D:\path\out
```

### Что нашла проверка живой папки

Это замечания к серверным json, не к программе. В git их нет.

- Ошибка: `LootTables/X18_4.json`, строка `LootTable[56]`, у `kr_g36` нет массива `Cargo`.
- Здоровье выше 100 у батарей: `Base_Consumables_5.json` и `X16_3_consumable.json`, классы `skd_BatteryDef` (200) и `NSg_Consumables_BatteryMilitary` (10000). В вики предел 0–100, поэтому это замечание, не ошибка.
- Тиры нигде не стоят в ящиках: `Agro_5`, `Base_Consumables_Agro_5`, `Base_Consumables_X16`.
- Файл `0_DefaultLootTable.json` лежит в корне папки. Мод читает такой файл только из `LootTables`.
- У Agro дверь 2: сирена включена, а `AlarmPositions` пустой.
- `Static_Locations/0_DefaultStaticLocation.json` всё ещё с координатами примера вики `1234.567`.

## Не сделано — с этого начать

База предметов скачана, к полям лута не подключена.

Таблица: https://docs.google.com/spreadsheets/d/1gBh9Z-02lYCUFdCRUX_U9Q7Kx5WaLCa3468FfFD5-B0/edit?gid=1951694442

`node scripts/build-knowledge.mjs` уже прогнан. Результат: `data/items.json`, 7273 уникальных класса, около 925 КБ. Исходный xlsx во временной папке, в репозиторий не входит. Повторная сборка: скачать xlsx по адресу `.../export?format=xlsx`, распаковать как zip и передать папку скрипту.

Формат строки в `items`:

```text
[className, ru, group, kind, tier, tierMode, where, note]
```

`group` — код листа (`ОДБ`, `СН`, `П`…). Полное имя и короткая полка лежат в `groups[code].title` и `groups[code].shelf`. Полка придумана как третья подпись в списке: `ствол`, `еда`, `снаряга` и остальные из `scripts/build-knowledge.mjs`. `tierMode`: `color` (хлам…особый), `armor` (класс брони у снаряги), `mark` (просто число, без цвета).

Завтра в `web/view.js` у строки лута вместо поля «Классы через запятую» нужен поиск с выбором:

- русское имя;
- английский класс (`Colt1911`, `Derringer_Black`);
- третья строка — полка, редкость или броня, подкатегория.

Не перерисовывать всю страницу на каждую букву, иначе поле поиска теряет фокус. Выбранные классы — чипы в `VariantsClassNames`. Enter добавляет класс, даже если его нет в базе. Проверить в браузере запросы «дерринжер», «штык» и `AK_Bayonet`.

Сайт в интернет не выложен: `gh` не залогинен (`gh auth login`). Репозиторий на GitHub из этой сессии сам не создастся, пока нет входа. Origin на обычном Windows тоже не ставится.

Галка «имя карты в itemsRename» только добавляет строку. `Enabled` не включается сам: иначе переименуются все карты. Если `Enabled` остался 0, сайт пишет об этом после сборки. Эту строку в браузере после правки не перепроверял.

## Куда смотреть в коде

| Файл | Зачем |
| --- | --- |
| `src/pack.mjs` | разбор папки, какая таблица к какой лабе, `cloneLab` |
| `src/validate.mjs` | ошибки и `repairPack` |
| `src/points.mjs` | сценарий точек и сдвиг |
| `web/view.js` | разметка, сюда ставить поиск предметов |
| `web/app.js` | клики, правка полей, скачивание zip |
| `cli.mjs` | `scan`, `validate`, `clone`, `points`, `repair` |
| `data/items.json` | база для поиска |
| `fixtures/demo` | маленький Agro и X16 для примера и тестов |
| `test/lab.test.mjs` | 9 тестов, гонять до любых правок логики |
