import { defineRule } from "@oxlint/plugins";

const RESTRICTED_PRIMITIVES = new Set([
  "acquireOperationLease",
  "releaseOperationLease",
  "beginPublicInputWrite",
  "finishPublicInputWrite",
  "resumePublicInputWrite",
  "findStrandedWrite",
  "protectOperationWrites",
  "publicInputWriteFence",
]);

/** Restrict direct imports of lease and public write-marker primitives to `src/db/operation.ts`. */
export const noDirectOperationPrimitivesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow importing low-level lease or public write-marker primitives directly; use runOperation() in src/db/operation.ts.",
    },
    messages: {
      directPrimitive:
        'Do not import "{{name}}" directly; run exclusive D1 work through runOperation() in src/db/operation.ts.',
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        const source = node.source.value;
        if (!source.endsWith("/lease") && !source.endsWith("/public-inputs")) return;
        for (const specifier of node.specifiers) {
          if (specifier.type !== "ImportSpecifier") continue;
          const imported =
            specifier.imported.type === "Identifier"
              ? specifier.imported.name
              : specifier.imported.value;
          if (RESTRICTED_PRIMITIVES.has(imported)) {
            context.report({
              node: specifier,
              messageId: "directPrimitive",
              data: { name: imported },
            });
          }
        }
      },
    };
  },
});
