# Wasat Motion

Вертикальные моушн-эксплейнеры для Shorts на Remotion в стиле Anatomy.

- Правила: `MASTER_PROMPT_FINAL.md` (v3.0), по разделам — `docs/rules/INDEX.md`, журнал — `docs/CHANGELOG.md`, шпаргалка стиля — `styles/anatomy/STYLE.md`.
- Новая тема: попроси агент «Новая тема: …» либо вызови `/wasat-video …`. Площадка → рекомендация → явный выбор → подготовка эпизодов. [Порядок и команды](docs/topic-intake.md).
- Продолжить тему: «Продолжи тему <slug>».
- Проверки: `node scripts/audit.mjs --topic <slug> --quick` после правки, `node scripts/pregate.mjs <slug>` на СТОПе.

- Проверка точных кадров и выпуск: [порядок работы](docs/anatomy-release-reliability.md).

- Ориентиры движения актёра с локальной записи: [необязательный MediaPipe-инструмент](docs/anatomy-mediapipe-reference.md). Он не импортирует картинки в видео и не заменяет проверки хвата.
