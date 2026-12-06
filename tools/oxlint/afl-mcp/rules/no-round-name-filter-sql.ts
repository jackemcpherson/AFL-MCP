import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

const HARDCODED_ROUND_NAME_SQL =
  /\b(?:[a-z_]+\.)?round\s*(?:=|!=|<>|IN\s*\(|LIKE)\s*'(?:Round|Week|Opening Round|Wildcard|Grand Final|Preliminary|Semi|Qualifying|Elimination|Finals Week)/i;

const HARDCODED_ROUND_NUMBER_SQL = /\b(?:[a-z_]+\.)?round_number\s*(?:=|!=|<>|<=|>=|<|>)\s*\d+/i;

function isStringLiteral(node: ESTree.Node & { raw: string | null }): node is ESTree.StringLiteral {
  return node.raw !== null && (node.raw.startsWith('"') || node.raw.startsWith("'"));
}

/** Ban SQL filters on hardcoded round labels or round_number literals. */
export const noRoundNameFilterSqlRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow filtering match SQL by hardcoded round names or round_number literals; labels vary across competitions and seasons.",
    },
    messages: {
      hardcodedRound:
        "Do not filter match SQL by hardcoded round names or round_number literals (special rounds like Opening Round, AFLW 2024 Week N, and varying finals names break across competitions/seasons). Use round_type, date, or match-count comparisons.",
    },
  },
  createOnce(context) {
    const checkText = (node: ESTree.StringLiteral | ESTree.TemplateElement, text: string) => {
      if (HARDCODED_ROUND_NAME_SQL.test(text) || HARDCODED_ROUND_NUMBER_SQL.test(text)) {
        context.report({ node, messageId: "hardcodedRound" });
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
