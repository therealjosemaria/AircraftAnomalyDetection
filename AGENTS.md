<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project scope and working rules

Read README.md and docs/MVP.md before changing behavior. Preserve the separation between live telemetry and historical replay. Keep dataset provenance, source units, timestamps, altitude datums and policy versions explicit. No fabricated flight points or inferred impact timestamps in historical validation.

Keep messaging, notifications and external-agent integration out of the current MVP. Route-deviation and classification proposals are in docs/ROADMAP.md; do not silently claim expected route or private operation from type/callsign alone.

Update relevant docs and reproducible validation when ingestion, policy, persistence or projection changes. Run meaningful numeric/data-quality tests, typecheck and build; visually inspect affected UI on desktop and mobile. Record unverified coverage, accuracy and deployment steps honestly.

Do not commit credentials, environment files, runtime databases or generated Next.js output. Keep upstream data attribution and license obligations. Review the complete diff before commits. The owner explicitly requested this project remain private on GitHub.
