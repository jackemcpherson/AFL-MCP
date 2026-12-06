import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

const MUTATE_LIFECYCLE_TABLE_SQL =
  /\b(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM|REPLACE\s+INTO)\s+(?:sync_lease|public_input_revision)\b/i;

function isStringLiteral(node: ESTree.Node & { raw: string | null }): node is ESTree.StringLiteral {
  return node.raw !== null && (node.raw.startsWith('"') || node.raw.startsWith("'"));
}

/** Restrict SQL mutations on `sync_lease` and `public_input_revision` to their owning modules. */
export const noDirectLeaseOrMarkerSqlRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow direct SQL mutations of sync_lease or public_input_revision outside src/sync/lease.ts and src/db/public-inputs.ts.",
    },
    messages: {
      directMutation:
        "Do not mutate sync_lease or public_input_revision directly in SQL; run exclusive writes through runOperation() in src/db/operation.ts.",
    },
  },
  createOnce(context) {
    const checkText = (node: ESTree.StringLiteral | ESTree.TemplateElement, text: string) => {
      if (MUTATE_LIFECYCLE_TABLE_SQL.test(text)) {
        context.report({ node, messageId: "directMutation" });
      }
    };

    return {
      Literal(node) {
        if (isStringLiteral(node)) checkText(node, node.value);
      },
      TemplateElement(node) {
        checkText(node, node.value.raw);
      },
    };
  },
});
