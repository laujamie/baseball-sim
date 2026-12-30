import {
  saveKey,
  loadSlot,
  persistSlot,
  resetBlockedSlot,
  type SaveSlot,
} from "./saves.ts";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Data } from "@eras/game";

export function useGame(data: Data) {
  function load() {
    return loadSlot(data, () => localStorage.getItem(saveKey));
  }
  const [slot, setSlot] = useState<SaveSlot>(load);
  const controller = slot.controller;
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );

  function reset() {
    if (
      slot.status !== "blocked" ||
      !confirm("Replace this save with a new game? This cannot be undone.")
    )
      return;
    try {
      const next = resetBlockedSlot(localStorage, slot);
      setSlot(next);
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
    const next = load();
    if (next.status === "unavailable") {
      alert("Couldn’t read browser storage. Your changes are still here.");
      return;
    }
    setSlot(next);
  }
  useEffect(() => {
    if (slot.status !== "ready") return;
    try {
      if (persistSlot(localStorage, slot) === "conflict") pause("conflict");
    } catch {
      pause("unavailable");
    }
    function pause(status: "conflict" | "unavailable") {
      // oxlint-disable-next-line react/set-state-in-effect -- Storage can fail at write time.
      setSlot({ status, controller: slot.controller });
    }
  }, [slot, snapshot]);
  function recoveryAction() {
    switch (slot.status) {
      case "blocked":
        return {
          title: "Couldn’t open your save",
          message: "Reset this save to start over.",
          label: "Reset save",
          onClick: reset,
        };
      case "conflict":
        return {
          title: "Your save changed in another tab",
          message:
            "Autosave paused. Loading the current save will discard this tab’s changes.",
          label: "Load current save",
          onClick: reload,
        };
    }
  }
  return {
    ...snapshot,
    controller,
    recovery: recoveryAction(),
    storageUnavailable: slot.status === "unavailable",
  };
}
