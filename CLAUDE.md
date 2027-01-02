# Project instructions

**Новая тема:** выполняй `.claude/skills/wasat-video/SKILL.md` для любого запроса создать ролик на новую тему. Сначала уточни площадку, затем предложи оценку длительности или серию и дождись решения. Прямой `new-topic` создаёт только каркас. Не запускай производство и не оформляй подтверждение от имени владельца. Подробности и команды: `docs/topic-intake.md`.

This repository produces vertical motion-explainer videos (YouTube Shorts) with Remotion in one house style, Anatomy. Start creative/build work from the compact universal entry [`WORKFLOW.md`](WORKFLOW.md) (4 model-agnostic phases). Full rules: `MASTER_PROMPT_FINAL.md` (v3.0, the single source of rules; change it only when the user asks; changes go to `docs/CHANGELOG.md`, then `node scripts/rules-split.mjs`). Read rules by section: `docs/rules/INDEX.md` → `docs/rules/NN.md` (generated; CI checks sync; never edit by hand). Style cheat sheet: `styles/anatomy/STYLE.md`.

## Topics: one folder per topic
- **A new topic** (the user writes «Новая тема: …» or similar): `node scripts/new-topic.mjs <slug> "<Тема>" --format how|why|history|numbers|faith` (add `--sensitive religion|politics|health` when it applies). It makes `projects/<slug>/content/` (brief, concept, register with the format's chapters, storyboard, sound map, reviews, `progress.md`, `decisions.md`), `public/<slug>/` (voice, sfx copies) and `src/projects/<slug>/` (Main, Cover, covers, motion, data), registered in `src/Root.tsx` as `<Slug>Main` and `<Slug>Cover`.
- Shared code (`src/lib`, `src/theme`, `src/components`, `scripts/`) is reused and extended, never copied. Topic scripts take `--topic <slug>`; there is no root topic.
- **Continuing** a topic: read its `progress.md` and `decisions.md` first and continue from the recorded step; do not re-ask recorded decisions.
- Each topic gets its own working branch and PR.

## Always
- Before writing object geometry, build a **`Blueprint Sheet`** (`docs/blueprint-sheet.md`, `src/lib/blueprint-sheet.ts`): real dimensions, ≥ 2 views, mount hierarchy, and shared contact coordinates. Dev-only reference photos/drawings may be kept temporarily in gitignored `.refs-tmp/` for measuring and visual side-by-side checks, never imported into `src/` or `public/`.
- Built objects and invented mechanisms use the original Anatomy construction workflow: [details, mounts, motion, checks](docs/anatomy-original-craft.md). New topics enable `craftPolicyVersion: 2` and `strictCraft: true`: physical devices and mechanisms may NOT hide behind `mode: "schematic"` with empty `objects: []` (`scripts/lib/craft-gate.mjs`). For AI/LLM explainers, reuse/extend `src/lib/ai-mechanisms.ts` (`docs/ai-mechanisms.md`).
- Draw all render layers in SVG code, no stock, pictures, asset files or generated images. Design a new cast per story; share primitives and faceless rigs, not finished characters. [Production rules](docs/code-only-visuals.md).
- Проверь развитие сцен по [режиссёрской проверке](docs/scene-progression.md). В новых темах заполни `progression` в visual-register.json.
- Для реальных предметов и технических разрезов применяй [проверку геометрии и действия](docs/real-object-review.md) перед показом кадров.
- Ask the user one question at a time with options (the grill-me way) when a decision is theirs.
- Subagents may not be able to write files or open some sites: they return the full report as text, the main session saves it.
- **Agents** (`.claude/agents/*.md`, **14** role profiles; each sets `model:` only as a Claude Code hint — the contract in `docs/anatomy-agent-contract.md` and `WORKFLOW.md` is model-agnostic for Claude, GPT, and Gemini). Contact sheets for agents at scale 1×.
- **Checks in two levels** (regulation section 15): after an edit `node scripts/audit.mjs --topic <slug> --quick`; at a STOP `node scripts/pregate.mjs <slug>` (full level, also CI). Run `node scripts/object-audit.mjs --settle <file>` after any geometry change.
- **Sketches** go to the user without the gate: render them to `out/sketch/eskiz-*` (no stamp in the frame). Frames, covers and videos at a STOP or for the master go through the `shorts-quality-gate` agent first; facts through `fact-checker`. For a preview use the structured independent review: `node scripts/gate-stamp.mjs --review review.json <files>`. For a final MP4 use `npm run verify:handoff -- --file out/SLUG/final.mp4` before any handoff, including Library. The Claude file hook uses the same exact-file check; it does not control other upload tools.
- **Root cause** (`docs/root-causes.md`): a first-time defect is fixed in the topic and noted; a repeated (`repeat: true`) or BLOCKER defect is fixed in shared code with a guard and a self-test case.
- Never merge a PR that adds or changes a video (a render, a demo or a master) until the session merging it has watched the new video itself (contact sheets and `node scripts/review-video.mjs`); green CI alone is not enough. A PR without a video is merged on green CI.
- Mechanisms, heroes and locations of another topic are not reused (image journal `docs/style/images-log.json`, unless one declared series); kit bricks are reused, scenes are designed anew. Another topic's code only with the user's consent in `src/lib/catalog.json`.
- Code map: for questions about how the code is wired or what a change in shared code affects, use the `graph-pilot` skill (Graphify; `graphify update .`, code-only commands, never `graphify install`).
- The user works from a phone: answer in Russian, keep messages short, send images and videos as files.

### Независимая сверка с видео-референсом

Перед выпуском вызови `anatomy-reference-reviewer` отдельно от автора. Передай точный MP4 и согласованные референсы. Ревьюер сначала смотрит без сценария и без звука; затем сверяет все смысловые реплики и шесть критериев подачи. Проход формальной проверки не заменяет просмотр, а неполный просмотр не превращай в `pass`. См. `docs/anatomy-reference-review.md`.

### Серия производства и проверок Anatomy

1. После согласованного охвата, проверенного досье и сценария назначь `mechanism-inventor` через фактический запрос и запись `plan:inventor`; сравни пять подходов v3. Затем попроси `anatomy-sequence-director` подготовить хук, причинные сцены, метки речи и переносы деталей. Необязательный `invent` строит геометрическую заготовку только для связанного кандидата, не заменяя творческую роль или проверку.
2. Запиши фактический голос (или немые метки), собери таймлайн и прогони сложнейшую пробу. До детализации проверь ранний MP4 отдельно через `anatomy-animatic-reviewer`; отчёт привязан к плану и SHA именно черновика. После смыслового изменения повтори прогон.
3. До полного рендера пройди `stage:appearance`: проверка точности предметов и Anatomy на независимых телефонных кадрах. Если есть люди, проверь силуэты и опоры. Для хвата предметов отдельно запусти `anatomy-pose-contact-reviewer`: не принимай совпадение IK-точек за видимую опору, проверь плечи, предплечья и обе кисти в готовом SVG-рендере. Готовый фильм проверяет отдельный `anatomy-reference-reviewer`. Профили не заменяют факт-проверку.

См. `docs/anatomy-production-series.md`. До записи голоса задействуй `anatomy-retention-editor`: привяжи хук и финальный ответ к наблюдаемым событиям, затем испытай их на телефонном аниматике.
