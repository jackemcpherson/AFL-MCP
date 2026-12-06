import { defineRule } from "@oxlint/plugins";

/** Ban ad-hoc `as D1Database` fake stubs in tests; use `#test/fixtures` (`scriptedD1`) or `.worker.test.ts` real D1. */
export const noFakeD1InTestsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `as D1Database` type assertions in test files outside test/support/; use `#test/fixtures` or real local D1 in `.worker.test.ts`.",
    },
    messages: {
      fakeD1:
        'Do not hand-roll `as D1Database` fakes in tests; use `scriptedD1` from "#test/fixtures" or real local D1 in a `.worker.test.ts` file.',
    },
  },
  createOnce(context) {
    return {
      TSAsExpression(node) {
        const typeNode = node.typeAnnotation;
        if (
          typeNode.type === "TSTypeReference" &&
          typeNode.typeName.type === "Identifier" &&
          typeNode.typeName.name === "D1Database"
        ) {
          context.report({ node, messageId: "fakeD1" });
        }
      },
    };
  },
});
