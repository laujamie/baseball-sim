export const roles = ["starter", "reliever"] as const;
export type Role = (typeof roles)[number];

export const metrics = ["K", "BB", "H", "HR", "reach"] as const;
export type Metric = (typeof metrics)[number];

export const laterWorkloadBandStarts: Record<Role, number[]> = {
  starter: [25, 50, 75, 100, 115],
  reliever: [10, 20, 30, 40],
};
export const repeatMeetingGroups = ["2nd", "3rd", "4th+"];

export function workloadBand(cuts: number[], pitches: number) {
  let band = 0;
  while (band < cuts.length && pitches >= cuts[band]) band++;
  return band;
}

export function byRole<T>(compute: (role: Role) => T) {
  return Object.fromEntries(
    roles.map((role) => [role, compute(role)]),
  ) as Record<Role, T>;
}
