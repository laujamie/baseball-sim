import { transformSync } from "oxc-transform-react";

export default {
  meta: { name: "web" },
  rules: {
    "require-memoization": {
      create(context) {
        // Inference can omit a hook entirely, without reporting a bailout.
        const reported = new Set();
        function checkHook(id, fn) {
          if (!/^use[A-Z0-9]/.test(id?.name) || reported.has(fn.range[0]))
            return;
          context.report({
            node: id,
            message: `React Compiler did not recognize ${id.name}. Add "use memo" to the hook or rename it if it is a regular helper.`,
          });
        }
        return {
          FunctionDeclaration(node) {
            checkHook(node.id, node);
          },
          VariableDeclarator({ id, init }) {
            if (
              init?.type === "ArrowFunctionExpression" ||
              init?.type === "FunctionExpression"
            )
              checkHook(id, init);
          },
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
              reported.add(outcome.start);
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
