import {
  createController,
  IncompatibleSave,
  storageKey,
  type Mode,
  type Data,
  type GameController,
} from "@eras/game";
const namespace = "retrosheet.";
export const modeKey = namespace + "eras.mode";
export function saveKey(mode: Mode) {
  return namespace + (mode === "sandbox" ? "eras.sandbox.v1" : storageKey);
}

export function lastMode(storage: Pick<Storage, "getItem">): Mode {
  const last = storage.getItem(modeKey);
  if (last === "franchise") return "franchise";
  if (!last && storage.getItem(saveKey("franchise")) !== null)
    return "franchise";
  return "sandbox";
}

type SaveStorage = Pick<Storage, "getItem" | "setItem">;

function readySlot(controller: GameController, raw: string | null) {
  // Legacy saves can serialize differently even before the first edit.
  let lastSaved = controller.save();
  return {
    controller,
    status: "ready" as const,
    persist(storage: SaveStorage, key: string) {
      const next = controller.save();
      const stored = storage.getItem(key);
      if (stored !== raw && stored !== next) return false;
      if (next !== lastSaved && next !== stored) {
        storage.setItem(key, next);
        raw = next;
      } else {
        raw = stored;
      }
      lastSaved = next;
      return true;
    },
  };
}

export type SaveSlot = { controller: GameController } & (
  | ReturnType<typeof readySlot>
  | { status: "conflict" }
  | { status: "unavailable" }
  | { status: "blocked"; raw: string; message: string }
);

export function loadSlot(
  data: Data,
  mode: Mode,
  read: () => string | null,
): SaveSlot {
  let raw;
  try {
    raw = read();
  } catch {
    return { controller: createController(data, mode), status: "unavailable" };
  }
  if (raw === null) return readySlot(createController(data, mode), null);
  try {
    return readySlot(createController(data, mode, raw), raw);
  } catch (error) {
    return {
      controller: createController(data, mode),
      status: "blocked",
      raw,
      message:
        error instanceof IncompatibleSave
          ? error.message
          : "The saved roster or season could not be read.",
    };
  }
}

export function persistSlot(storage: SaveStorage, mode: Mode, slot: SaveSlot) {
  if (slot.status !== "ready") return;
  if (!slot.persist(storage, saveKey(mode))) return "conflict";
  storage.setItem(modeKey, mode);
}

export function resetBlockedSlot(
  storage: SaveStorage,
  mode: Mode,
  slot: SaveSlot,
): SaveSlot {
  if (slot.status !== "blocked" || storage.getItem(saveKey(mode)) !== slot.raw)
    throw Error("The save changed. Reload before resetting.");
  const raw = slot.controller.save();
  storage.setItem(saveKey(mode), raw);
  return readySlot(slot.controller, raw);
}
