import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";
import { Option, Schema } from "effect";

// Match statuses are PascalCase ('Complete', 'Cancelled'); repair operation tables use lowercase ('complete').
const RAW_STATUS_SQL =
  /\b(?:status|STATUS)\s*(?:=|!=|<>)\s*'(?:Complete|Cancelled)'|\b(?:status|STATUS)\s+(?:(?:NOT|not)\s+)?(?:IN|in)\s*\([^)]*'(?:Complete|Cancelled)'/;

const SCORE_NULL_SQL = /\b(?:home_points|away_points)\s+IS\s+(?:NOT\s+)?NULL\b/i;

const OptionsSchema = Schema.Struct({
  allowScoreNullCheck: Schema.optional(Schema.Boolean),
});

function allowsScoreNullCheck(options: readonly unknown[]): boolean {
  const parsed = Schema.decodeUnknownOption(OptionsSchema)(options[0]);
  return Option.isSome(parsed) && parsed.value.allowScoreNullCheck === true;
}

function isStringLiteral(node: ESTree.Node & { raw: string | null }): node is ESTree.StringLiteral {
  return node.raw !== null && (node.raw.startsWith('"') || node.raw.startsWith("'"));
}

/** Enforce using `src/lib/match-state.ts` predicates instead of raw status or score-nullability SQL. */
export const useMatchStatePredicatesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require playedMatch(), cancelledMatch(), and unsettledMatch() from src/lib/match-state.ts instead of raw status or home_points/away_points null checks.",
    },
    schema: [
      {
        type: "object",
        properties: {
          allowScoreNullCheck: { type: "boolean" },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      rawStatus:
        "Use playedMatch(), cancelledMatch(), or unsettledMatch() from src/lib/match-state.ts instead of raw matches.status SQL.",
      scoreAsLifecycle:
        "Never test home_points/away_points IS (NOT) NULL to decide whether a match finished; use playedMatch()/unsettledMatch() from src/lib/match-state.ts.",
    },
  },
  create(context) {
    const allowScoreNullCheck = allowsScoreNullCheck(context.options);

    const checkText = (node: ESTree.StringLiteral | ESTree.TemplateElement, text: string) => {
      if (RAW_STATUS_SQL.test(text)) {
        context.report({ node, messageId: "rawStatus" });
      }
      if (!allowScoreNullCheck && SCORE_NULL_SQL.test(text)) {
        context.report({ node, messageId: "scoreAsLifecycle" });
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
