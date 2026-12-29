import careers from "./careers.json" with { type: "json" };

// Keep the original decisions for deterministic replays of existing saves.
const legacy = {
  balanced: { name: "League average", starterAdjustment: 0, benchRatio: 1 },
  aggressive: {
    name: "Kevin Cash (legacy)",
    starterAdjustment: -3,
    benchRatio: 1.2,
  },
  patient: {
    name: "Dusty Baker (legacy)",
    starterAdjustment: 3,
    benchRatio: 0.8,
  },
};

export type Manager = keyof typeof careers | keyof typeof legacy;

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

export const managers = { ...legacy, ...current };
export const managerChoices = Object.entries(current);
