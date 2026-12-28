# Notes for AI agents

- Public repo: commit only channel-owned assets, never private engine assets or secrets.
- Keep all workflows dry. Never upload or mutate the production ledger or comments.
- Workflows using secrets run only on schedule or dispatch. Never push to main.
- Checks: npm ci && npm run private && npm run check && ./scripts/golden.sh.
