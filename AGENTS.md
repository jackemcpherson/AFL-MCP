# AFL-MCP

## Commands

- `bun run check` — format, lint, typecheck (includes `isolatedDeclarations`).
- `bun run test` — unit and Cloudflare Workers integration tests.
- `bun run check:schema` — D1 migration parity.

## Operations

- D1 migrations apply before Worker deploy; keep migrations backwards-compatible.
- Update `public/docs/afl-data-ecosystem.md` in the homepage repo if a change alters the public surface.
