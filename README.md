# Layri

A skill for designing, building, and improving websites and web apps with Claude Code, Codex, and OpenCode. Covers content, usability, and implementation, with Arabic and RTL support.

New designs start with visually inspected references and a concrete design direction, then a review of the rendered result. Authored code comments and developer documentation stay in English, including in Arabic projects.

## Install

You need Git and your coding agent. Run the command for your tool in a macOS, Linux, or WSL terminal.

[Claude Code](https://code.claude.com/docs/en/skills#choose-where-skills-load):

```sh
git clone https://github.com/0xVoltZz/layri.git "$HOME/.claude/skills/layri"
```

[Codex](https://learn.chatgpt.com/docs/build-skills#where-to-save-skills):

```sh
git clone https://github.com/0xVoltZz/layri.git "$HOME/.agents/skills/layri"
```

[OpenCode](https://opencode.ai/docs/skills/#discovery) also reads both locations above. Use this command only if you have not already installed Layri for Claude Code or Codex:

```sh
git clone https://github.com/0xVoltZz/layri.git "$HOME/.config/opencode/skills/layri"
```

If a `layri` folder already exists, preserve your changes before updating it. Installation is local to your machine.

## Use

Open your project in your coding agent, then invoke the skill and describe your task:

| Tool | Start your prompt with |
| --- | --- |
| [Claude Code](https://code.claude.com/docs/en/skills) | `/layri` |
| [Codex CLI / IDE](https://learn.chatgpt.com/docs/build-skills#how-codex-uses-skills) | `$layri`, or select it from `/skills` |
| [OpenCode V2](https://opencode.ai/docs/skills/#loading) | `@layri` |

If the skill is missing, run [`/reload-skills` in Claude Code](https://code.claude.com/docs/en/skills#edit-a-skill-during-a-session) or [restart Codex](https://learn.chatgpt.com/docs/build-skills#create-a-skill). In OpenCode, you can also ask: "Use the layri skill."

## Get better results

Share your logo and visual references. State the goal, audience, and what to preserve. After the invocation above, adapt this prompt:

```text
Build an Arabic landing page for a design studio serving small businesses in Saudi Arabia.
Goal: quote requests through a form. Sections: services, work, testimonials, and contact.
Style: simple, spacious, and readable. Logo and visual references are attached.
Ask essential missing questions together, including where form submissions should go.
Visually inspect relevant references and explain the composition, typography, and imagery to adapt.
Show mobile and desktop mockups. Once the direction is approved, implement and verify it.
Preserve the brand and tools in an existing project; choose a suitable stack for a new one.
Write code comments in English. Keep the requested Arabic interface and RTL behavior.
Test the main flow, RTL, mobile layout, and keyboard access. Deliver a preview and setup steps.
Compare the rendered design with the chosen direction and fix visible mismatches.
Report what was actually tested and which external services still need configuration.
```

Give specific feedback after the preview: "Shorten the introduction, make the quote button more visible, and improve mobile spacing while keeping the brand." For larger projects, define requirements and complete the main user flow before expanding in stages.

[Skill instructions](SKILL.md) · [References](references/) · [Optional starter and setup](assets/starter/docs/README.md)

Created by [0xVoltZz](https://github.com/0xVoltZz).
