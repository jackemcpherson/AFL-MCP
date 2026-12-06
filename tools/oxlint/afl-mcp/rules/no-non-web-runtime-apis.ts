import { defineRule } from "@oxlint/plugins";
import type { ESTree, Scope, SourceCode } from "@oxlint/plugins";

const FORBIDDEN_GLOBALS = new Set(["Bun", "process"]);

function isNonWebSpecifier(source: string): boolean {
  return source === "bun" || source.startsWith("bun:") || source.startsWith("node:");
}

function isValueReference(node: ESTree.Node): boolean {
  const parent = node.parent;
  if (parent === null) return false;
  if (parent.type === "MemberExpression" && parent.property === node && !parent.computed) {
    return false;
  }
  if (
    (parent.type === "Property" ||
      parent.type === "TSPropertySignature" ||
      parent.type === "PropertyDefinition" ||
      parent.type === "MethodDefinition") &&
    parent.key === node &&
    !parent.computed
  ) {
    return false;
  }
  if (
    (parent.type === "VariableDeclarator" ||
      parent.type === "FunctionDeclaration" ||
      parent.type === "ClassDeclaration" ||
      parent.type === "TSInterfaceDeclaration" ||
      parent.type === "TSTypeAliasDeclaration") &&
    parent.id === node
  ) {
    return false;
  }
  if (parent.type === "ImportSpecifier" || parent.type === "ImportDefaultSpecifier") {
    return false;
  }
  return true;
}

function hasLocalDefinition(sourceCode: SourceCode, node: ESTree.Node & { name: string }): boolean {
  let scope: Scope | null = sourceCode.getScope(node);
  while (scope !== null) {
    const variable = scope.set.get(node.name);
    if (variable !== undefined && variable.defs.length > 0) return true;
    scope = scope.upper;
  }
  return false;
}

/** Ban Bun-specific and Node.js-specific APIs in Cloudflare Worker runtime code (`src/`). */
export const noNonWebRuntimeApisRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow Node.js and Bun runtime imports or globals in Cloudflare Worker code; use Web Standard APIs only.",
    },
    messages: {
      nonWebImport:
        'Worker code in src/ must use Web Standard APIs only (cannot import "{{name}}").',
      nonWebGlobal:
        'Worker code in src/ must use Web Standard APIs only (cannot reference global "{{name}}").',
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (isNonWebSpecifier(node.source.value)) {
          context.report({
            node: node.source,
            messageId: "nonWebImport",
            data: { name: node.source.value },
          });
        }
      },
      ExportNamedDeclaration(node) {
        if (node.source !== null && isNonWebSpecifier(node.source.value)) {
          context.report({
            node: node.source,
            messageId: "nonWebImport",
            data: { name: node.source.value },
          });
        }
      },
      ExportAllDeclaration(node) {
        if (isNonWebSpecifier(node.source.value)) {
          context.report({
            node: node.source,
            messageId: "nonWebImport",
            data: { name: node.source.value },
          });
        }
      },
      Identifier(node) {
        if (
          FORBIDDEN_GLOBALS.has(node.name) &&
          isValueReference(node) &&
          !hasLocalDefinition(context.sourceCode, node)
        ) {
          context.report({
            node,
            messageId: "nonWebGlobal",
            data: { name: node.name },
          });
        }
      },
    };
  },
});
