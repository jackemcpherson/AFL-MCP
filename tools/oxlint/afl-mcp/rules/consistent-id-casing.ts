import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

const BAD_ID_CASING = /^[a-z][a-zA-Z0-9]*IDs?$/;
const ALLOWED_UUID_CASING = /UUIDs?$/;

type AnyIdentifier = ESTree.Node & { name: string };

function isDeclaredSymbol(node: AnyIdentifier): boolean {
  const parent = node.parent;
  if (parent === null) return false;
  switch (parent.type) {
    case "VariableDeclarator":
    case "ClassDeclaration":
    case "ClassExpression":
    case "TSInterfaceDeclaration":
    case "TSTypeAliasDeclaration":
      return parent.id === node;
    case "FunctionDeclaration":
    case "FunctionExpression":
      return parent.id === node || parent.params.some((param) => param === node);
    case "ArrowFunctionExpression":
      return parent.params.some((param) => param === node);
    case "Property":
    case "TSPropertySignature":
    case "TSMethodSignature":
    case "PropertyDefinition":
    case "MethodDefinition":
      return parent.key === node && !parent.computed;
    case "AssignmentPattern":
      return parent.left === node;
    case "RestElement":
      return parent.argument === node;
    default:
      return false;
  }
}

/** Enforce `Id` casing (`matchId`, `playerIds`) over `ID` (`matchID`, `playerIDs`) in `src/`. */
export const consistentIdCasingRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        'Enforce "Id" / "Ids" casing instead of "ID" / "IDs" for camelCase identifiers (excluding UUID/UUIDs).',
    },
    messages: {
      idCasing:
        'Use "Id" casing instead of "ID" in "{{name}}" (matches admin JSON keys and D1 column conventions).',
    },
  },
  createOnce(context) {
    return {
      Identifier(node) {
        if (
          BAD_ID_CASING.test(node.name) &&
          !ALLOWED_UUID_CASING.test(node.name) &&
          isDeclaredSymbol(node)
        ) {
          context.report({
            node,
            messageId: "idCasing",
            data: { name: node.name },
          });
        }
      },
    };
  },
});
