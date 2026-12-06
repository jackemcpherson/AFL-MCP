import { eslintCompatPlugin } from "@oxlint/plugins";
import { consistentIdCasingRule } from "./rules/consistent-id-casing.ts";
import { noDirectLeaseOrMarkerSqlRule } from "./rules/no-direct-lease-or-marker-sql.ts";
import { noDirectOperationPrimitivesRule } from "./rules/no-direct-operation-primitives.ts";
import { noEnumRule } from "./rules/no-enum.ts";
import { noFakeD1InTestsRule } from "./rules/no-fake-d1-in-tests.ts";
import { noNonWebRuntimeApisRule } from "./rules/no-non-web-runtime-apis.ts";
import { noRoundNameFilterSqlRule } from "./rules/no-round-name-filter-sql.ts";
import { useMatchStatePredicatesRule } from "./rules/use-match-state-predicates.ts";
import { useTestSupportAliasRule } from "./rules/use-test-support-alias.ts";

/** Repository-specific Oxlint rules enforcing AFL-MCP architecture and domain invariants. */
const aflMcpPlugin = eslintCompatPlugin({
  meta: { name: "afl-mcp" },
  rules: {
    "consistent-id-casing": consistentIdCasingRule,
    "no-direct-lease-or-marker-sql": noDirectLeaseOrMarkerSqlRule,
    "no-direct-operation-primitives": noDirectOperationPrimitivesRule,
    "no-enum": noEnumRule,
    "no-fake-d1-in-tests": noFakeD1InTestsRule,
    "no-non-web-runtime-apis": noNonWebRuntimeApisRule,
    "no-round-name-filter-sql": noRoundNameFilterSqlRule,
    "use-match-state-predicates": useMatchStatePredicatesRule,
    "use-test-support-alias": useTestSupportAliasRule,
  },
});

export default aflMcpPlugin;
