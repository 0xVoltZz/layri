# UI details, motion design, and component selection

Read this when choosing a UI detail, adding or refining motion, or planning motion for a new design. Use the same workflow in Codex and Claude. For a small improvement, inspect and preview the affected component directly; skip the full-site intake and redesign workflow. Use [interface refinement](design-and-mockups.md#refine-an-existing-interface) to choose a detail that helps the user's task. Apply the motion-specific checks when relevant.

## Inspect before choosing

- Read the project's instructions, package manifest and lockfile, affected components, global CSS, design tokens, and existing motion utilities. Identify React and Tailwind versions, JS or TS, routing and server/client rendering boundaries, aliases, icon system, and installed animation libraries. Use the current project's architecture when it differs from React/Tailwind.
- Preserve the existing colors, typography, spacing, geometry, content order, responsive layout, and behavior unless the user requested changes to them. Check the resting state before adding movement. Capture the affected screen before editing so you can compare its identity and layout with the final preview.
- Identify the purpose: acknowledge input, explain a state change, guide attention, show progress, or express the brand. Choose a component for that purpose and adapt its motion to the site's tokens. Use the reference's ideas and implementation without replacing the site's theme.

## Choose a motion vocabulary

Default to subtle motion for an existing interface. A campaign, portfolio, or playful product may justify a more expressive treatment when its brief supports it. Vary the choice across projects; keep timing, easing, and behavior coherent within one project. Do not install one effect from every library or add motion to every section just to demonstrate variety.

| Family | Good use | Keep it controlled |
| --- | --- | --- |
| Interaction feedback | Button press, link underline, selected navigation, useful icon action | Make focus and pressed states clear; avoid moving targets away from the pointer. |
| State and layout transitions | Expand details, switch tabs, open a drawer, add an item | Preserve focus and reading order; never delay access to a control until an animation ends. |
| Entrance and scroll reveal | Introduce a meaningful section or a small related group | Keep essential content visible on first render; avoid long stagger chains, replay on every render, and scroll hijacking. |
| Text and data | A short headline accent or a meaningful metric update | Keep complete accessible text and final values available; avoid character splitting that breaks Arabic shaping or duplicates screen-reader output. |
| Ambient and depth | A restrained hero background, image treatment, spotlight, or tilt | Keep it secondary to content; provide a static alternative and remove pointer-dependent behavior on touch. |
| Expressive sequences | A product story or an immersive portfolio moment | Use only when the brief and device budget support it; keep navigation and information usable outside the sequence. |

Use the site's existing motion tokens when present. Otherwise choose a few shared timings and easing curves. Start around 120 to 220 ms for feedback and 200 to 400 ms for small transitions, then adjust as needed. Keep travel short for subtle work. Reserve continuous animation, heavy blur, particles, 3D, and WebGL for a concrete design need.

## Reference libraries

Browse the relevant component demo, source and installation notes. These library details were checked on 2026-11-23; recheck the exact artifact and current terms before use. Verify permission to copy even when the preview is free or the source is accessible. Check the selected component's license and third-party asset terms as well as the library's general guidance.

| Reference | Useful starting points | Dependency and rights checks |
| --- | --- | --- |
| [Skiper UI](https://skiper-ui.com/) | Preferred first look for this user's UI polish requests when suitable: links, buttons, navigation, tooltips, expandable cards, and small state details. [CssLink / Skiper40](https://skiper-ui.com/v1/skiper40) is one focused link-treatment example. | React/Tailwind components via copied source or the shadcn registry; see [quick start](https://skiper-ui.com/docs/quick-start). Dependencies vary across CSS, Motion/Framer Motion, GSAP, icons, and helpers. Inspect the chosen entry and actual generated import path. Free use currently requires attribution; Pro access and attribution terms differ. Check current [terms](https://skiper-ui.com/docs/terms-of-service) and the selected component; do not label the catalog MIT. |
| [Animmaster Lib](https://animmasterlib.dev/) (Animaster) | Hover, navigation, text, slider, SVG, and scroll details; more expressive transitions or backgrounds when justified by the brief | The site's FAQ describes paid source downloads through Google Drive/ZIP, with HTML/CSS/JS, React, and Next.js variants. Inspect the supplied files and dependencies; do not invent a universal npm package or installation command. [Terms](https://animmasterlib.dev/terms) allow purchased code in personal and commercial projects but restrict source sharing, resale, and repackaging as a library or template. |
| [Three UI / ThreeUI](https://threeui.com/browse) | Buttons, UI elements, text effects, sections, and backgrounds; selective 3D or shader effects for a justified focal point | [Installation](https://threeui.com/installation) distinguishes the React Community package `@designcodeio/threeui` with `@designcodeio/threeui/style.css` from entitled Pro source. Check [terms](https://threeui.com/terms): Community package code is MIT; Pro has separate rights. Inspect each entry's renderer and imports: the catalog includes DOM/CSS, Canvas 2D, and Three.js/WebGL. Add only the runtime actually needed; do not assume every entry needs Three.js or ships in the public package. |
| [Magic UI](https://magicui.design) | Product details, restrained text/data effects, buttons and selective entrances | [Install guidance](https://magicui.design/docs/installation) uses source/registry components. Inspect the selected entry's imports and styles. The [public repository is MIT](https://github.com/magicuidesign/magicui/blob/main/LICENSE.md); [Pro has separate terms](https://pro.magicui.design/license). |
| [React Bits](https://reactbits.dev) | Text, backgrounds and distinctive interactive or expressive effects | Choose the matching JS/TS and CSS/Tailwind variant from [installation guidance](https://reactbits.dev/get-started/installation). Dependencies vary by component. The public [license is MIT + Commons Clause](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md), not plain MIT; examine restrictions on selling or redistributing components and collections. [Pro has separate terms](https://pro.reactbits.dev/license). |
| [Aceternity UI](https://ui.aceternity.com) | Hero treatments, cards, navigation and spatial transitions | Inspect [component installation](https://ui.aceternity.com/installation), client boundaries and helpers. Read the [applicable licence](https://ui.aceternity.com/licence), including source redistribution and template restrictions; do not assume every free item is MIT. Pro access is separate. |
| [Animata](https://animata.design) | Focused interaction patterns and small UI transitions | Inspect copied source and [setup](https://www.animata.design/docs/setup) against the project's Tailwind version; docs and older examples can differ. Motion, icons, plugins, keyframes and helpers are component-specific. The [public repository is MIT](https://github.com/codse/animata/blob/main/LICENSE.md). |
| [Hover.dev](https://www.hover.dev) | Buttons, cards, navigation, and interaction details | The [FAQ](https://www.hover.dev/faq) describes React/Tailwind with varying animation dependencies. Check each component's imports and layout assumptions. Its [own license](https://www.hover.dev/license) distinguishes free-labelled components from Pro and restricts standalone redistribution; do not label it MIT. |

Select the smallest suitable component and leave the rest of the catalog uninstalled. If the project lacks the required paid access, or you cannot verify usage rights, choose a suitable verified alternative or implement the behavior independently from the interaction idea. Explain the substitution. Do not copy unavailable paid code, buy access, add an MCP server, or change global tooling as part of a scoped motion edit.

## Check dependencies and integrate

1. Read the selected component's source and current license before copying or installing. Record the component name, source URL and revision/version when available, license link, and any required notice. Check third-party images, fonts, icons, and helper code separately. Keep required notices with the distributed project. Do not bundle reference-library component source into this reusable skill.
2. Compare actual imports and peer requirements with the project: React, Tailwind v3/v4, animation package and API, JS/TS variant, helper functions, aliases and CSS variables. Reuse existing CSS or motion infrastructure when it achieves the behavior. Do not add a second animation runtime by default or switch between `motion/react` and `framer-motion` imports without checking the installed package and API. Avoid framework or Tailwind migrations for a small effect.
3. Before running a registry/CLI command, inspect what it will add or overwrite. Do not rerun project initialization in an established app. Use compatible project tooling and retain the lockfile format; a necessary dependency addition may update that lockfile. Add only what the selected component needs, and inspect the diff for unrelated changes to global styles, themes, configuration, or dependencies.
4. Replace demo colors, type, spacing and content with existing tokens without changing layout. Scope keyframes and helper styles. Use native buttons and links for actions, stable React keys, and the smallest required client boundary. Keep server-rendered content useful before hydration, guard browser-only APIs, and clean up observers, listeners, timers and animation frames on unmount.
5. Prefer transform and opacity for visual transitions when suitable; measure effects that animate layout or paint heavily. Reserve dimensions to avoid layout shifts and keep primary text and images available without reveal delays. Pause unnecessary offscreen or background-tab work. Lazy-load a heavy optional effect only when justified. Check that transformed containers do not clip or trap fixed overlays and focus rings.

Keep brief notes on sources, rights, and dependencies in the project's existing documentation or handoff. Leave these implementation details out of visitor-facing website copy.

## Reduced motion, keyboard, touch, and RTL

- Respect `prefers-reduced-motion` in CSS and JavaScript. Provide a static resting/final state with content visible and all controls usable. Disable or simplify nonessential transforms, parallax, tilt, pointer tracking, animated backgrounds, auto-scrolling and loops. Handle preference changes during a session and stop associated JS/canvas work; a CSS override alone does not stop an animation loop. See [the media feature](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion).
- If the installed Motion version supports it, use its reduced-motion configuration and hook for the selected behavior. A global setting does not cover unrelated CSS, canvas, video or custom scroll effects and may retain opacity/color animation. Review those separately. Do not rely on a blanket near-zero duration override or an animation-end callback to reveal content or complete a state change. See [Motion accessibility](https://motion.dev/docs/react-accessibility).
- Preserve semantic controls, visible `focus-visible` styling, logical tab order, and expected Enter/Space activation. Keep focus management and Escape handling in dialogs and drawers. Do not turn decorative elements into tab stops. Hover decoration can stay decorative; any information or action exposed on hover must also be available through focus or activation and touch.
- Restrict pointer-follow and tilt effects to suitable fine pointers with hover support. Give touch users a stable, useful state; dragging must have a normal control alternative when it performs an action. Test taps and scrolling for sticky hover, overlays blocking clicks, or shifted hit targets.
- Avoid flashing effects. For nonessential autoplay or looping movement, prefer a finite effect; provide pause/stop controls where needed even when reduced motion is supported.
- In Arabic/RTL, verify real text shaping, mixed-direction numbers, directional movement, and icon meaning. Avoid per-letter Arabic DOM splitting; prefer whole phrases or words that preserve shaping. Mirror directional movement only when its meaning calls for it. See [RTL and design](rtl-and-design.md).

## Verify and report

Run the project's production build and relevant type, lint and existing test commands. Add a focused test only when a changed interaction or regression risk warrants it. Inspect the integrated component in a browser to verify behavior that the upstream demo and build checks cannot establish.

| Check | Evidence to look for |
| --- | --- |
| Baseline and normal motion | Compare affected desktop and phone screens before/after; colors, type, content order and layout stay intact. Confirm first render, settled state, and no hydration or console errors. |
| Mobile and touch | Check around 320 and 390 CSS px, relevant breakpoints, and desktop. Tap controls and scroll; verify no overflow, obscured content, sticky hover or dependency on a mouse. Distinguish emulation from real-device testing. |
| Keyboard | Exercise Tab/Shift+Tab, visible focus, activation and any Escape/return-focus behavior. Ensure motion never makes focus or an action unreachable. |
| Reduced motion | Test both normal and reduced preferences, including page load and a live preference change. Content stays visible, decorative loops stop, and actions complete without waiting for animation events. |
| Interruption and replay | Rapidly toggle, navigate away/back, scroll out/in and resize where relevant. Check no stuck opacity, stale overlays, repeated reveal on routine renders, lost focus or orphaned animation work. |
| Performance and language | Inspect layout stability and responsiveness on the affected path; compare build output when adding a dependency. Profile sustained or heavy effects. Check Arabic/RTL and text wrapping when applicable. |

In the handoff, explain what moves and why. Name and link the selected reference and license, summarize dependencies added or reused, and list the checks performed. Identify unavailable checks precisely. Do not claim mobile, keyboard, reduced-motion or performance verification from code inspection alone.

## Example scoped request

> حسّن تفاصيل الواجهة الحالية. ابدأ بـ Skiper UI إذا فيه مكوّن مناسب، واستفد من Animmaster Lib أو Three UI أو المراجع الأخرى عند الحاجة. أضف لمسات تخدم الاستخدام وتحافظ على الألوان والخطوط والتخطيط. افحص التبعيات والترخيص، وجرّب الموبايل والكيبورد والعربية وتقليل الحركة، ثم وضّح التغييرات والفحوصات.
