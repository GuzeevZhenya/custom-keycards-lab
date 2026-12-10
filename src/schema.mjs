/** Поля конфигов Custom Keycards 4.1 — по вики мода. */

export const DOOR_CLASS_HINTS = [
  "evg_simpleDoor1",
  "evg_outsideDoor_Double",
  "evg_gate_Wall1",
];

export const CRATE_CLASS_HINTS = [
  "evg_MediumCrate_01",
  "evg_WoodenCrate_01",
  "evg_WoodenCrate_02",
  "evg_WoodenCrate_05",
  "evg_SmallCrate_01",
  "evg_SmallCrate_05",
];

export const SPAWN_TYPES = [
  { value: 0, label: "0 — при старте сервера" },
  { value: 1, label: "1 — после двери, пропадает при закрытии" },
  { value: 2, label: "2 — после двери, остаётся" },
];

export function blankLootItem() {
  return {
    SpawnChance: 100,
    VariantsClassNames: ["Apple"],
    MinAmount: 1,
    MaxAmount: 1,
    MinQuantity: -1,
    MaxQuantity: -1,
    MinHealth: 100,
    MaxHealth: 100,
    Attachments: [],
    Cargo: [],
  };
}

export function blankCrate(lootName = "0_DefaultLootTable") {
  return {
    ClassName: "evg_WoodenCrate_01",
    Position: [0, 0, 0],
    Orientation: [0, 0, 0],
    SpawnChance: 100,
    SpawnType: 1,
    UnlockTime: 1,
    ItemsToOpen: ["Crowbar"],
    DamageToItem: 5,
    LootTableNames: [lootName],
  };
}

export function blankDoor(lootName = "0_DefaultLootTable") {
  return {
    ClassName: "evg_simpleDoor1",
    Position: [0, 0, 0],
    Orientation: [0, 0, 0],
    Scale: 1,
    AutoCloseTime: 3600,
    ItemsToOpen: ["evg_keycards_Red"],
    DamageToItem: 100,
    OpenSound: 1,
    ErrorSound: 1,
    CloseSound: 1,
    AlarmSound: 0,
    AlarmSoundSetName: "CK_KeycardAlarm_SoundSet",
    AlarmPositions: [[0, 0, 0]],
    Notification: 0,
    NotificationLocationName: "",
    NotificationText: "Дверь открыта: %1",
    NotificationTime: 15,
    LootCrates: [blankCrate(lootName)],
  };
}

export function blankLocation(name = "New Location") {
  return {
    LocationName: name,
    KeycardDoors: [blankDoor()],
  };
}

export function blankStatic(name = "Static Location") {
  return {
    LocationName: name,
    KeycardBuildings: [
      {
        BuildingClassName: "Land_Building",
        BuildingPosition: [0, 0, 0],
        BuildingDoors: [
          {
            DoorId: 0,
            AutoCloseTime: 60,
            ItemsToOpen: ["evg_keycards_Red"],
            DamageToItem: 30,
            OpenSound: 1,
            ErrorSound: 1,
            CloseSound: 1,
            AlarmSound: 0,
            AlarmSoundSetName: "CK_KeycardAlarm_SoundSet",
            AlarmPositions: [[0, 0, 0]],
            Notification: 0,
            NotificationLocationName: "",
            NotificationText: "Дверь открыта: %1",
            NotificationTime: 15,
            LootCrates: [blankCrate()],
          },
        ],
      },
    ],
  };
}

export function blankRename() {
  return { Enabled: 0, ItemRenames: [] };
}

export function stringifyConfig(data) {
  return `${JSON.stringify(data, null, 4)}\n`;
}

export function roundCoord(value) {
  return Math.round(Number(value) * 1e6) / 1e6;
}

export function shiftVec(vec, offset) {
  if (!Array.isArray(vec) || vec.length < 3) return vec;
  return [
    roundCoord(Number(vec[0]) + Number(offset[0] || 0)),
    roundCoord(Number(vec[1]) + Number(offset[1] || 0)),
    roundCoord(Number(vec[2]) + Number(offset[2] || 0)),
  ];
}

export function isZeroVec(vec) {
  return Array.isArray(vec) && vec.length >= 3 && Number(vec[0]) === 0 && Number(vec[1]) === 0 && Number(vec[2]) === 0;
}
