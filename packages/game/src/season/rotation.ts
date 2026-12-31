import {
  rotationSize,
  longOutingPitches,
  type History,
  type Staff,
} from "@eras/engine";
import type { Club } from "@eras/data";

const starterRestDays = 4;

export function playoffStaff(club: Club, history: History, day: number) {
  // Prefer the front of the rotation, keeping a fifth start available
  // when the calendar doesn't leave enough off days.
  function rested(p: Staff) {
    const last = history.get(p.id);
    return !last || day - last.day > starterRestDays;
  }
  const fifth = club.rotation[rotationSize - 1];
  const starter =
    club.rotation.find(rested) ??
    club.rotation.reduce((a, b) =>
      history.get(a.id)!.day <= history.get(b.id)!.day ? a : b,
    );
  const last = history.get(fifth.id);
  if (
    starter === fifth ||
    (last && last.pitches >= longOutingPitches && !rested(fifth))
  )
    return { starter, bullpen: club.bullpen };
  // Give the swingman long relief work without a starter's pitch budget.
  const swingman = { ...fifth, pitchesPerGame: 35, closer: 0, setup: 0 };
  return { starter, bullpen: [...club.bullpen, swingman] };
}
