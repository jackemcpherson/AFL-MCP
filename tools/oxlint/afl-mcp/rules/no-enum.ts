import { defineRule } from "@oxlint/plugins";

/** Ban TypeScript enums in favor of union types or `as const` objects. */
export const noEnumRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Disallow TypeScript enum declarations; use union types instead.",
    },
    messages: {
      noEnum: 'Use a union type or "as const" object instead of TypeScript enum "{{name}}".',
    },
  },
  createOnce(context) {
    return {
      TSEnumDeclaration(node) {
        context.report({
          node,
          messageId: "noEnum",
          data: { name: node.id.name },
        });
      },
    };
  },
});
