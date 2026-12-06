import type { UserConfig } from "vite";
import { defineConfig } from "vite-plus";

/** Paths that neither Oxlint nor Oxfmt may touch. */
const ignorePatterns = [
  ".claude/**",
  ".wrangler/**",
  ".alchemy/**",
  "dist/**",
  // Frozen golden MCP contract files. Only the tickets that own them may change them.
  "test/fixtures/golden/**",
  // Vendored upstream plugin, kept byte-identical to its source commit.
  "tools/oxlint/anti-slop/**",
];

const config: UserConfig = defineConfig({
  lint: {
    ignorePatterns,
    plugins: ["typescript", "import"],
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
    },
    jsPlugins: [
      "./tools/oxlint/anti-slop/index.ts",
      "./tools/oxlint/anti-slop/effect/index.ts",
      "./tools/oxlint/afl-mcp/index.ts",
    ],
    rules: {
      "import/no-default-export": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-non-null-assertion": "error",
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
      "typescript/no-unnecessary-type-assertion": "error",
      "anti-slop-effect/no-manual-tag-comparison": "error",
      "typescript/no-unnecessary-condition": "error",
      "anti-slop/no-chained-type-assertions": "error",
      "anti-slop/no-known-value-widening": "error",
      "anti-slop/no-runtime-typeof": "error",
      "anti-slop/no-unknown-parameters": "error",
      "anti-slop/require-safety-comment-for-type-assertion": "error",
      "anti-slop/no-module-mocking": "error",
      "afl-mcp/no-enum": "error",
      // Not part of the style guide.
      "anti-slop-effect/prefer-effect-match": "off",
    },
    overrides: [
      {
        // Worker runtime invariants for src/.
        files: ["src/**/*.ts"],
        rules: {
          "afl-mcp/consistent-id-casing": "error",
          "afl-mcp/no-direct-lease-or-marker-sql": "error",
          "afl-mcp/no-direct-operation-primitives": "error",
          "afl-mcp/no-non-web-runtime-apis": "error",
          "afl-mcp/no-round-name-filter-sql": "error",
          "afl-mcp/use-match-state-predicates": "error",
        },
      },
      {
        // Only src/db/operation.ts orchestrates the lease and write-marker primitives,
        // and only src/db/public-inputs.ts & src/sync/lease.ts mutate their backing tables.
        files: ["src/db/operation.ts", "src/db/public-inputs.ts", "src/sync/lease.ts"],
        rules: {
          "afl-mcp/no-direct-operation-primitives": "off",
        },
      },
      {
        files: ["src/db/public-inputs.ts", "src/sync/lease.ts"],
        rules: {
          "afl-mcp/no-direct-lease-or-marker-sql": "off",
        },
      },
      {
        // src/lib/match-state.ts defines the predicates; src/mcp/tools/schema.ts holds client SQL examples.
        files: ["src/lib/match-state.ts", "src/mcp/tools/schema.ts"],
        rules: {
          "afl-mcp/no-round-name-filter-sql": "off",
          "afl-mcp/use-match-state-predicates": "off",
        },
      },
      {
        // PAV pairs playedMatch() with score-completeness checks (home_points IS NOT NULL).
        files: ["src/sync/pav.ts"],
        rules: {
          "afl-mcp/use-match-state-predicates": ["error", { allowScoreNullCheck: true }],
        },
      },
      {
        // Tests import shared helpers via #test/* and must not hand-roll `as D1Database` fakes.
        files: ["test/**/*.ts"],
        rules: {
          "afl-mcp/no-fake-d1-in-tests": "error",
          "afl-mcp/use-test-support-alias": "error",
        },
      },
      {
        files: ["test/support/**/*.ts"],
        rules: {
          "afl-mcp/no-fake-d1-in-tests": "off",
          "afl-mcp/use-test-support-alias": "off",
        },
      },
      {
        // Existing status-endpoint spy wraps env.DB to count statements executed.
        files: ["test/admin/status-endpoint.worker.test.ts"],
        rules: {
          "afl-mcp/no-fake-d1-in-tests": "off",
        },
      },
      {
        // The Worker entry and MCP protocol module decode raw external input,
        // the decoder types name the raw input they parse, the error logger
        // accepts any thrown value, and tests build deliberately invalid
        // request bodies.
        files: [
          "src/index.ts",
          "src/mcp/protocol.ts",
          "src/lib/decode.ts",
          "src/lib/errors.ts",
          "src/lib/schemas.ts",
          "test/**",
        ],
        rules: {
          "anti-slop/no-unknown-parameters": "off",
        },
      },
      {
        // Tool configs, Oxlint plugins, Alchemy stack, and the Worker entry must default-export.
        files: [
          "*.config.ts",
          "*.config.mts",
          "alchemy.run.ts",
          "src/index.ts",
          "tools/oxlint/afl-mcp/index.ts",
        ],
        rules: {
          "import/no-default-export": "off",
        },
      },
    ],
  },
  fmt: {
    // rumdl owns Markdown. YAML and TOML keep their hand-written layout.
    ignorePatterns: [...ignorePatterns, "**/*.md", "**/*.yml", "**/*.yaml", "**/*.toml"],
    useTabs: false,
    tabWidth: 2,
    printWidth: 100,
  },
});

export default config;
