# Project Summary

## Artifacts Created

- `rough-idea.md`: original request for a Next.js adapter and scenario-id extraction flow
- `idea-honing.md`: requirements clarification and scope decisions
- `research/repo-analysis.md`: repo structure and core-package findings
- `research/nextjs-integration.md`: Next.js route-handler and server-action integration notes
- `design/detailed-design.md`: approved technical design for core and adapter changes
- `implementation/plan.md`: incremental implementation plan with checklist

## Design Overview

The approved design implements the existing `packages/nextjs` scaffold as a thin adapter around core-owned request-scoped scenario context.

Key points:

- core `definitely-fine` owns `AsyncLocalStorage` for the active scenario id
- runtimes are created once and reused across requests
- runtime scenario resolution happens per invocation, not only at runtime creation
- explicit `scenarioId` still overrides async-storage fallback
- `@definitely-fine/nextjs` exports a canonical header constant plus wrappers for App Router route handlers and server actions
- pages/server components remain out of scope for this iteration

## Implementation Plan Overview

The implementation plan is broken into 7 incremental steps:

1. add core scenario-context primitives
2. refactor core runtime to resolve scenario ids per invocation
3. harden reused-runtime behavior with regression tests
4. implement route-handler adapter helpers and wrapper
5. implement server-action wrapper
6. finalize package surface and integration coverage
7. run workspace-wide verification and cleanup

Each step produces working, demoable behavior and integrates directly with the previous steps.

## Areas To Watch

- core runtime internals currently assume one scenario id per runtime instance, so loader/caching changes need careful testing
- server-action support depends on reading request headers through `next/headers` inside the wrapper
- package-surface changes in core should stay minimal even though the runtime lifecycle behavior changes materially

## Next Steps

1. Review `design/detailed-design.md` and `implementation/plan.md`
2. Start implementation from Step 1 in the checklist
3. Use the Ralph loop for implementation handoff when ready

Suggested Ralph commands:

- `ralph run --config presets/pdd-to-code-assist.yml --prompt "Implement Step 1 from .agents/planning/2026-03-31-nextjs-adapter/implementation/plan.md"`
- `ralph run -c ralph.yml -H builtin:pdd-to-code-assist -p "Implement Step 1 from .agents/planning/2026-03-31-nextjs-adapter/implementation/plan.md"`
