---
name: lighthouse-browser-e2e
description: Validate Playwright browser evidence for a selected product journey during integration or review.
---

# Browser E2E

Apply [verify-change](../verify-change/SKILL.md) to the selected journey and evidence. Playwright and the browser evidence schema retain their responsibilities.

For product context, scenario selection, tests or evidence review, read and apply [product-derived verification](../../product-verification.md). Trace applicable lifecycle and structured-behaviour meaning to actual tests and results; record justified non-applicability and unresolved model gaps.

Use this skill only when the selected application has a browser surface and the product definition names a journey to verify.

For human-facing reports, agent-facing test instructions or UI/visual review, read and apply [the audience policy](../audience-guidance/SKILL.md). Record the pinned method and source revision used; design review does not replace browser evidence or required human visual acceptance.

Read the journey, bounded context and acceptance evidence before writing or changing a test. Keep the test in the adopter repository and use the project's existing Playwright configuration when one exists.

Run the narrowest useful journey first. Collect the report and any screenshot, trace or video needed to inspect a failure. Store relative paths in the browser evidence document and validate it with `lighthouse-sdlc browser-e2e --input <evidence.json>`.

Finish with one of `passed`, `failed`, `unavailable` or `pending-review`, plus a concrete `nextAction`. A missing artifact, unavailable browser or unresolved human judgement stays visible in the result.
