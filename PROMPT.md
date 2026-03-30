TASK: Create monorepo structure

Requirements:
- pnpm + corepack
- node >= 22
- typescript 5
- eslint
- prettier
- commitlint + conventional commits
- husky + lint staged that uses eslint with prettier plugin to lint files and format them automatically
- ESM only exports
- tsdown for compilation + publint for package validation
- changesets + scripts that will be used for publishing by human
- vitest - for now without any tests
- .gitignore - set up properly for monorepo + usage with ralph orchestrator (https://github.com/mikeyobrien/ralph-orchestrator)

Packages:
- definitely-fine - core package that will contain functionality for now just empty index.ts
- @definitely-fine/nextjs - adapter package, for now NOOP just empty index.ts

Testing:
- use only command lint tools for assertions about file structure, do not write any tests

Guardrails:
- lint: passes
- tsdown compilation: passes
