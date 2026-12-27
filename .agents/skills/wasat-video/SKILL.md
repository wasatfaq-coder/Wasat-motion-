---
name: wasat-video
description: Plan and produce a new Wasat Motion Anatomy explainer, or resume its exact topic and artifacts in Dot or ChatGPT Work without requiring Claude Code.
---

Read `WORKFLOW.md`, `docs/blueprint-sheet.md`, `AGENTS.md`, and `docs/run-on-dot-and-chatgpt.md`. Use the same approved scope, production files, source checks, and release gates on every host (Claude, GPT, and Gemini — the 13 role profiles are conceptually identical; `model:` headers apply only inside Claude Code). For a new topic, ask the user to select the platform, realistic duration (typically 90–150 s / 7–9 causal scenes for multi-step mechanisms, or up to 2:45–2:55 when needed), and approved scope before production. For an existing topic, verify the receipt and resume from its real artifact state.

Prefer the host-agent request/response workflow. Never invent an independent expert report, claim an unrendered draft exists as a video, or treat advisory notes as a finished release. Use SVG-native assets (`Assembly` + `Blueprint Sheet`, and `src/lib/ai-mechanisms.ts` for AI/LLM topics); details, causality and visible changes must survive muted phone-size `360×640` and `4×` joint-crop review.
