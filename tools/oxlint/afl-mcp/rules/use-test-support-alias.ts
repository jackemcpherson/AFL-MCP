import { defineRule } from "@oxlint/plugins";

const RELATIVE_SUPPORT_IMPORT = /^\.\.?\/(?:.*\/)?support\//;

/** Require tests to import shared test helpers through the `#test/*` subpath alias. */
export const useTestSupportAliasRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        'Require importing test support modules through "#test/*" rather than relative paths.',
    },
    messages: {
      useAlias: 'Import test support code via "#test/*" instead of relative path "{{source}}".',
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        const source = node.source.value;
        if (RELATIVE_SUPPORT_IMPORT.test(source)) {
          context.report({
            node: node.source,
            messageId: "useAlias",
            data: { source },
          });
        }
      },
    };
  },
});
