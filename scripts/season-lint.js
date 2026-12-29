// Check code and property names, leaving comments and player-facing text alone.
function isCompatibilityName(name, inSave) {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[_-]+/);
  if (
    words.some((word) =>
      [
        "legacy",
        "compat",
        "compatibility",
        "migrate",
        "migration",
        "migrations",
      ].includes(word),
    )
  )
    return true;
  const domain = words.some((word) =>
    [
      "save",
      "season",
      "engine",
      "simulation",
      "rules",
      "manager",
      "schema",
      "roster",
      "game",
    ].includes(word),
  );
  if (
    (inSave || domain) &&
    words.some((word) => /^(version|revision|upgrade|v[0-9]+)$/.test(word))
  )
    return true;
  return /^(current_)?manager_rules$/.test(words.join("_"));
}
const saveBoundary = /(?:^|[/\\])(?:save|saves)\.[jt]sx?$/;
export default {
  meta: { name: "eras" },
  rules: {
    "no-season-compat": {
      create(context) {
        const inSave = saveBoundary.test(context.filename);
        function check(node, name) {
          if (!isCompatibilityName(name, inSave)) return;
          context.report({
            node,
            message:
              "Resume seasons with the current engine. Remove the version selector or migration and reject invalid save data.",
          });
        }
        return {
          Identifier(node) {
            check(node, node.name);
          },
          Literal(node) {
            if (typeof node.value !== "string") return;
            const parent = node.parent;
            if (
              parent.key === node ||
              parent.property === node ||
              (parent.operator === "in" && parent.left === node)
            )
              check(node, node.value);
          },
        };
      },
    },
  },
};
