import { transformSync } from "oxc-transform-react";

export default {
  meta: { name: "web" },
  rules: {
    "require-memoization": {
      create(context) {
        return {
          Program() {
            const source = context.sourceCode;
            const result = transformSync(context.filename, source.text, {
              reactCompiler: { reportCompilationOutcomes: true },
            });
            if (result.fatal) {
              context.report({
                loc: source.getLocFromIndex(0),
                message:
                  result.errors[0]?.message ?? "React compilation failed.",
              });
              return;
            }
            for (const outcome of result.compilationOutcomes) {
              // A compiled function can legitimately have nothing to cache.
              if (outcome.kind === "compiled") continue;
              context.report({
                loc: source.getLocFromIndex(outcome.start),
                message: `React Compiler could not memoize this function (${outcome.reason ?? outcome.kind}).`,
              });
            }
          },
        };
      },
    },
  },
};
