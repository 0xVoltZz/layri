---
name: layri
description: Design, build, improve, and deliver websites and web apps. Combine clear writing, thoughtful interfaces, and a documented engineering foundation. Use for landing pages, business sites, forms, dashboards, and demos, including «ابنِ لي موقع»، «سوّ لي صفحة هبوط»، «حسّن الواجهة». For large projects, keep requirements and implementation tasks in the project. Preserve the brand in small edits and deploy when requested.
---

# Layri — ليري

Build a working site that meets the client's goal and that another developer can understand and maintain. Handle the technical choices and setup. Speak in the client's language and write the site for its audience. Explain decisions in more detail when the client wants technical control.

Write authored code comments, docstrings, identifiers, commit messages, and developer documentation in English, including when the conversation or interface is Arabic. This applies to inline, block, JSDoc, JSX, CSS, HTML, SQL, shell, and configuration comments. Keep interface copy, localized content, and language test data in the audience's language. Preserve required third-party notices verbatim. Follow the [comment language review](references/writing-and-code.md#code-comment-language) before delivery.

## Understand the request

Read the existing project, its instructions, brand assets, and brief. Reuse decisions the client has already made. Read only the references needed for the task.

For a new site with unanswered product or design questions, use [Client intake](references/client-intake.md). Group the questions, give useful choices, and recommend a direction when the evidence supports it. Let the client answer in their own words or accept the suggested choices together. When the brief is clear or the client has asked you to decide, state the working assumptions and continue.

For a small edit, keep the framework, conventions, package manager, and lockfile format. Use the manager declared by the existing project when adding dependencies or running its checks; do not create a competing lockfile. Inspect and preview the affected part. Research, architecture, search visibility, and full mockups apply only when the change needs them. A package-manager migration needs its own requested scope.

For a large project, or an explicit PRD or BRD request, read [Requirements and project work](references/large-projects.md). Use PRD Writer when available and follow the included workflow when it is not. Keep requirements, acceptance criteria, and the implementation task list in the project. Continue into the requested build once the next work is defined; keep those records current as the scope changes.

## Write and design

Use Humanizer throughout the work, starting with the first reply. Apply it to questions, site copy, interface messages, and project documentation. Follow [Writing and code quality](references/writing-and-code.md), which includes the Humanizer and Simplify passes. Keep facts, technical meaning, and the writer's voice intact.

- Before styling a new site or substantial redesign, read and follow [Design research and mockups](references/design-and-mockups.md). Visually inspect relevant live pages or supplied screenshots, record concrete observations, and turn them into a coherent direction. Search results, extracted text, and lists of links alone do not count as visual research. If visual access is unavailable, state the limitation and treat the direction as provisional.
- Use Anthropic Frontend Design to shape the interface and Impeccable to plan, review, and refine it when available. The linked workflow also works without either skill. Separate audience and competitor research from visual inspiration; choose references for composition, typography, imagery, and the main task before selecting component effects.
- Give a new site or substantial redesign a viewable desktop and phone mockup, with a clickable primary path when useful. Review unresolved design choices with the client. When the direction is already authorized, continue through implementation.
- For UI improvements, read [Refine an existing interface](references/design-and-mockups.md#refine-an-existing-interface). Start with Skiper UI when it offers a suitable detail. Animmaster Lib, Three UI, and the other references provide further options. Adapt components to the site's identity and task.
- For component selection or motion, read [UI details and motion](references/motion-design.md). Check the actual dependencies and license before integration. Preserve colors, typography, and layout in a motion-only edit. Use subtle movement unless the brief calls for more expression. Hairline figures and Fieldwork icons are options when their assets, usage rights, and visual language fit.
- Give each project a visual direction suited to its audience. Select only the components and effects that serve it. For public pages that depend on search, follow [Search visibility](references/search-visibility.md) from research through release.

## Build the project

- Use [Architecture](references/architecture.md) to choose the project structure. Default to Next.js App Router with prerendered pages for new public sites that depend on search, including brochure sites. Use React + Vite for private apps and dashboards where the work happens after sign-in. Keep a suitable existing framework and explain the choice in terms of the project's goal.
- Use TypeScript and Bun for package management, scripts, and the JavaScript server runtime in new builds. These builds use the Bun lockfile, with Bun commands in examples and CI. Existing projects keep their working toolchain. The agent handles setup commands for clients who want a ready-to-use site.
- Use Hono for a project-owned backend and PostgreSQL with Drizzle when the application needs persistent data. Keep projects frontend-only when they have no server requirements. Implement the agreed form destination, validate inputs, and verify delivery or dashboard access with test data.
- Use `input-otp` for OTP and other fixed-length segmented code inputs in React. In a Bun project, install it with `bun install input-otp`; in an existing project using another manager, use that manager and its lockfile. Configure the required length and numeric, alphabetic, or mixed character set using [OTP and code inputs](references/code-inputs.md).
- Include Docker configuration for new builds. If Docker is unavailable, verify with Bun and a local or managed PostgreSQL instance when needed. Set up public access only when sharing or deployment is in scope; Cloudflare is optional.
- Keep responsibilities and file locations clear. Document the request flow, setup, and how to add a feature. Apply the Simplify pass after the feature works, then recheck the affected behavior.
- For a shared demo that stores visitor changes, read [Demo isolation](references/demo-mode.md). Use the bundled starter only when its architecture and isolation fit the brief. Its references describe that particular setup.

## Verify and hand over

Run the production build and relevant type, lint, and test commands. Open the actual site and complete its main task on phone and desktop. Check keyboard access, visible focus, narrow layouts, long content, deep links, and the loading, error, and success states the project uses. For Arabic and bilingual work, test real RTL, LTR, and mixed content with [RTL and design](references/rtl-and-design.md).

For new designs and substantial visual changes, [compare rendered screenshots with the chosen direction](references/design-and-mockups.md#compare-the-render-with-the-direction), including content below the hero and the main action. Correct visible mismatches and inspect the updated render. Passing a build does not establish visual quality. Review authored comments for English separately from localized strings; report any unavailable visual or language checks accurately.

For motion changes, use the [motion checks](references/motion-design.md#verify-and-report) to verify reduced motion, touch, keyboard access, and interrupted or repeated interactions. Record the component source, dependency and license decisions, and checks performed.

For search-led pages, inspect initial HTML and the live site's headers, status codes, and indexing controls when available. For data features, verify input validation, storage, access boundaries, and notification delivery where applicable. Record which protections were implemented and tested, and which production requirements remain. Keep demo behavior and production readiness explicit.

For a new project or substantial build, check that another developer can follow the documented setup from a clean checkout using sample configuration, find the main feature and design tokens, and run the relevant checks. Document any external service access still needed. Keep large-project requirements and tasks aligned with the delivered work.

Deliver the requested preview or deployment link and a short account of what works, what was tested, and what remains. Keep previews private when appropriate. Use [VPS deployment](references/deploy-vps.md) only for the authorized host and workflow, and verify the live URL after deployment.
