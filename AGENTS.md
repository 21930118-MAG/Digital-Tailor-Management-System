# Repository Workflow

- Keep the existing React/JSX source structure readable and preserve both web and portable offline builds.
- Respect this repository's local Git author identity. Do not change the global Git identity.
- After each completed feature, run the relevant checks, create a commit with a clear description, and push it to the tracked branch on `origin`. The user has authorized these routine commits and pushes.
- For application changes, run `npm test` and `npm run build`. When the portable demo is affected, also regenerate it with `npm run build:demo` and verify it with `npm run verify:demo`.
- Include the matching portable HTML and documentation when a feature changes those deliverables.
- Keep dependencies, local environment files, temporary files, and local tooling out of Git using `.gitignore`. Track `.env.example` and `package-lock.json`.
- Do not force-push or rewrite existing history unless the user explicitly asks.
