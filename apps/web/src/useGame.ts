import {
  lastMode,
  saveKey,
  loadSlot,
  persistSlot,
  resetBlockedSlot,
  type SaveSlot,
} from "./saves.ts";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Mode, Data } from "@eras/game";

export function useGame(data: Data) {
  const [mode, switchMode] = useState<Mode>(() => {
    try {
      return lastMode(localStorage);
    } catch {
      return "sandbox";
    }
  });
  function load(mode: Mode) {
    return loadSlot(data, mode, () => localStorage.getItem(saveKey(mode)));
  }
  const [slots, setSlots] = useState<Partial<Record<Mode, SaveSlot>>>(() => ({
    [mode]: load(mode),
  }));
  const slot = slots[mode]!;
  const controller = slot.controller;
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );

  function change(next: Mode) {
    if (!slots[next]) setSlots({ ...slots, [next]: load(next) });
    switchMode(next);
  }
  function reset() {
    if (
      slot.status !== "blocked" ||
      !confirm("Replace this save with a new game? This cannot be undone.")
    )
      return;
    try {
      const next = resetBlockedSlot(localStorage, mode, slot);
      setSlots({ ...slots, [mode]: next });
    } catch {
      alert(
        "Reset failed. Check browser storage and reload to get the latest save.",
      );
    }
  }
  function reload() {
    if (
      slot.status !== "conflict" ||
      !confirm("Discard this tab’s changes and load the current save?")
    )
      return;
    const next = load(mode);
    if (next.status === "unavailable") {
      alert("Couldn’t read browser storage. Your changes are still here.");
      return;
    }
    setSlots({ ...slots, [mode]: next });
  }
  useEffect(() => {
    if (slot.status !== "ready") return;
    try {
      if (persistSlot(localStorage, mode, slot) === "conflict")
        pause("conflict");
    } catch {
      pause("unavailable");
    }
    function pause(status: "conflict" | "unavailable") {
      // oxlint-disable-next-line react/set-state-in-effect -- Storage can fail at write time.
      setSlots((previous) => ({
        ...previous,
        [mode]: { status, controller: slot.controller },
      }));
    }
  }, [slot, snapshot, mode]);
  return { ...snapshot, controller, mode, change, slot, reset, reload };
}
