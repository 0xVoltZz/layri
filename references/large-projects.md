# Requirements and delivery for large projects

Use this workflow when a project has several connected workflows or user roles, substantial integrations, multiple delivery phases, or requirements that would be hard to track in a short brief. Also use it when the user asks for a PRD or BRD. A simple business site, a small feature, or a focused interface edit usually needs only the existing brief and relevant checks.

The documents belong in the project. They should let another developer understand what to build, what has been completed, and what remains open without reading the chat history.

## Start from the project's records

Read the brief, existing requirements, repository instructions, designs, architecture notes, and task list before creating documents. Keep their locations and identifiers when they already serve the project. Update those records instead of creating competing versions.

If the environment provides the `prd-writer` skill, read it and use it to develop and review the requirements. An available `write-spec` skill can help with the same work. Use the workflow below when neither is available; installation or a connection to a project tracker is not required. Keep the scope, delivery location, and authorization established in the conversation.

Gather missing facts through [client intake](client-intake.md). Ask about decisions that change the product: who uses it, what they need to accomplish, what the first release includes, and which business rules or integrations must hold. Group unanswered questions and propose defaults where the evidence supports them. Record assumptions separately from confirmed facts. Continue work that does not depend on an unresolved answer.

Write the requirements in the language agreed for the project. Use clear formal Arabic for an Arabic PRD and keep technical names and requirement identifiers consistent. Apply the [Humanizer pass](writing-and-code.md#humanizer-pass) to the prose while preserving requirements, numbers, qualifications, and technical terms.

## Write the requirements

When the project has no established locations, use `docs/PRD.md` for requirements and `docs/TODO.md` for execution. Include business goals and constraints in the PRD. Create a separate `docs/BRD.md` when the user requests one or the business requirements need their own audience and review; link it to the PRD and avoid duplicating the same requirements.

Keep the PRD focused on the current release:

- Explain the problem, the people affected, and the outcome the project should achieve. Distinguish evidence from assumptions. Record known success measures and how they will be checked; leave missing baselines or targets open instead of inventing them.
- Describe the main user journeys and roles. Define the work included in this release, deferred work, and exclusions that prevent likely scope drift.
- Give each requirement a stable identifier, priority, expected behavior, and observable acceptance criteria. State who acts, under which conditions, what changes, and what the user sees when the action cannot complete. Keep each requirement small enough to verify.
- Describe data ownership, permissions, validation, integrations, and any migration requirements that affect these journeys. Include relevant loading, empty, error, and recovery states.
- Record the quality requirements the project needs, such as Arabic/RTL behavior, supported screen sizes, accessibility, performance, security, and privacy. Make each check concrete. Preserve the skill's established stack choices and project constraints; record implementation decisions in the architecture notes.
- List dependencies, release phases, material risks, unresolved questions, and the person or role who can resolve each question when known. Mark which questions block implementation. Record the document's status and last update without implying approval that was never given.

Acceptance criteria should describe results someone can inspect or test. For a role-restricted action, include the permitted user's result and the denied user's result. For a form, cover the successful submission and the relevant validation or service failure. Add limits, retries, concurrent actions, or recovery checks when the feature can encounter them.

For a large system with independently developed modules, keep shared goals, roles, constraints, and release boundaries in the main PRD. Put the module details in linked documents only when that makes the requirements easier to maintain. Avoid repeating shared rules in every module.

## Turn requirements into work

Create or update the task list after the release scope is clear enough to build. Break work into small deliverables that can be implemented and checked. Sequence tasks by their actual dependencies, including the data, permissions, interface, and integrations needed for a complete user journey.

Each task needs:

- The requirement identifiers it serves and the change it will deliver.
- Its dependencies and current state: pending, in progress, blocked, or done.
- The verification needed to finish it, followed by the actual result when checked.

For critical acceptance checks, record the command or steps, the tested revision, the environment, and the result. Link a saved test report or screenshot when it supplies evidence the result alone cannot convey. Identify checks that were unavailable rather than marking them passed. For an uncommitted change, describe the tested diff or record its artifact hash so the result still identifies what was checked.

Add file, route, component, or migration references as implementation takes shape. Link design decisions and architecture notes from the task or requirement they explain. Preserve existing project terminology and task identifiers.

When agents work in parallel, assign each active task an owner and state who may edit shared contracts, schemas, and files. Before taking over an in-progress task, check whether its owner is still active. Hand unfinished work over in the task itself: changes made, checks completed, files or branch involved, and the next step or blocker. Keep one owner responsible for reconciling the shared task list; a solo task needs no extra coordination fields.

When the user requested a build, continue from these documents into the authorized implementation. A PRD-only request ends with the document. Do not introduce another approval step when the user has already chosen the scope or authorized the remaining decisions. Ask when a missing answer would materially change the deliverable or when the next action needs authorization the session does not provide.

## Keep the records current

Before starting a new part of the project, check the relevant requirements and outstanding tasks. During implementation, update task state, verification results, and decisions as they change. A task becomes done when its deliverable and acceptance checks are complete. Keep unavailable checks and external dependencies visible.

If a new user request changes the scope, update the affected requirements and tasks, note its effect on dependencies or delivery, and continue within the new instruction. Preserve requirement identifiers so earlier work remains traceable. If an idea came from the agent rather than the agreed brief, record it as a proposal and keep it outside the current work until the user includes it. Routine implementation choices that satisfy the agreed requirements can proceed.

When a shared rule, dependency, schema, or interface changes, identify completed acceptance checks that depended on it. Mark their evidence as needing re-verification and reopen affected tasks until the relevant checks pass on the new revision. Keep the earlier evidence for context; an old passing result does not verify the changed behavior.

Use a short decision entry for changes another developer needs to understand: what changed, why, and which requirements or tasks it affects. Keep that entry in the project's existing decision record or the PRD. A document does not grant permission to publish, spend money, send messages, or change external systems.

## Verify and hand over

Before delivery, compare the implemented journeys with the current PRD. Check that required work has corresponding tasks, completed tasks have verification results, and the documents describe the current behavior. Resolve contradictions between requirements, task status, code, and the handoff.

Link the requirements and task list from the project's README or documentation index. Include setup and run commands, configuration names without secrets, the architecture and design decisions needed for future changes, and any deployment or migration steps the project uses. State known limitations and unfinished work plainly.

Report what was delivered, what was checked, and what still depends on the owner or an external service. Keep these records with the project so the next developer can continue from them.
