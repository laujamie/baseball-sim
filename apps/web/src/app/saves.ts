import type { GameSource, SavePreview } from "../gameData.ts";
import { createController, type Data, type GameController } from "@eras/game";
export const saveKey = "eras.sandbox";

type SaveStorage = Pick<Storage, "getItem" | "setItem">;

function readySlot(controller: GameController, raw: string | null) {
  return {
    controller,
    status: "ready" as const,
    raw,
    lastSaved: controller.save(),
  };
}

export type SaveSlot = { controller: GameController } & (
  | ReturnType<typeof readySlot>
  // The save needs files before it can be restored. The controller is a blank
  // stand-in and is never written to storage.
  | { status: "pending"; raw: string; preview: SavePreview }
  | { status: "conflict" }
  | { status: "unavailable" }
  | { status: "blocked"; raw: string }
);

export function loadSlot(
  data: Data,

  read: () => string | null,
): SaveSlot {
  let raw;
  try {
    raw = read();
  } catch {
    return { controller: createController(data), status: "unavailable" };
  }
  if (raw === null) return readySlot(createController(data), null);
  try {
    return readySlot(createController(data, raw), raw);
  } catch {
    return {
      controller: createController(data),
      status: "blocked",
      raw,
    };
  }
}

export function persistSlot(storage: SaveStorage, slot: SaveSlot) {
  if (slot.status !== "ready") return;
  const key = saveKey;
  const stored = storage.getItem(key);
  const next = slot.controller.save();
  if (stored !== slot.raw && stored !== next) return "conflict";
  if (next !== slot.lastSaved && next !== stored) {
    storage.setItem(key, next);
    slot.raw = next;
  } else slot.raw = stored;
  slot.lastSaved = next;
}

export function resetBlockedSlot(
  storage: SaveStorage,

  slot: SaveSlot,
): SaveSlot {
  if (slot.status !== "blocked" || storage.getItem(saveKey) !== slot.raw)
    throw Error("The save changed. Reload before resetting.");
  const raw = slot.controller.save();
  storage.setItem(saveKey, raw);
  return readySlot(slot.controller, raw);
}

// Describe the save without waiting for any downloads.
export function peekSlot(
  source: GameSource,
  read: () => string | null,
): SaveSlot {
  let raw: string | null;
  try {
    raw = read();
  } catch {
    return { controller: createController(source.data), status: "unavailable" };
  }
  const preview = source.preview(raw);
  if (raw === null || !preview) return loadSlot(source.data, () => raw);
  return {
    controller: createController(source.data),
    status: "pending",
    raw,
    preview,
  };
}

// Restore exactly the save we read. A download failure must never be treated
// as a corrupt save or offer to overwrite the user's progress.
export async function restoreSlot(source: GameSource, slot: SaveSlot) {
  if (slot.status !== "pending") return slot;
  await source.saved(slot.raw);
  return loadSlot(source.data, () => slot.raw);
}
