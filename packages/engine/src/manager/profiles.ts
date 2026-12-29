import careers from "./careers.json" with { type: "json" };

export type Manager = keyof typeof careers | "balanced";

function profile(career: (typeof careers)[keyof typeof careers]) {
  const { starterAdjustment } = career;
  let style = "Balanced";
  if (starterAdjustment <= -0.5) style = "Quick hook";
  if (starterAdjustment >= 0.5) style = "Long leash";
  return { ...career, style };
}

const current = Object.fromEntries(
  Object.entries(careers).map(([id, career]) => [id, profile(career)]),
) as Record<keyof typeof careers, ReturnType<typeof profile>>;

export const managers = {
  balanced: { name: "League average", starterAdjustment: 0, benchRatio: 1 },
  ...current,
};
export const managerChoices = Object.entries(current);
