# Wasat Motion

Вертикальные моушн-эксплейнеры для Shorts на Remotion в стиле Anatomy.

- [План развития Anatomy](docs/anatomy-roadmap.md) с состоянием компонентов и приоритетами.
- [Одна контрольная тема](docs/kit-probe.md) «Как сигнал открывает проход». Для полного прогона используйте `npm test`, для быстрой проверки без видео — `npm run check:kit`.
- Правила: `MASTER_PROMPT_FINAL.md` (v3.0), по разделам — `docs/rules/INDEX.md`, журнал — `docs/CHANGELOG.md`, шпаргалка стиля — `styles/anatomy/STYLE.md`.
- Новая тема: попроси агент «Новая тема: …» либо вызови `/wasat-video …`. Площадка → рекомендация → явный выбор → подготовка эпизодов. [Порядок и команды](docs/topic-intake.md).
- Продолжить тему: «Продолжи тему <slug>».
- Запуск из Dot и ChatGPT Work: [единый процесс без обязательного Claude Code](docs/run-on-dot-and-chatgpt.md).
- [Проверка событий и раскадровка по кадрам MP4](docs/anatomy-event-review.md) через `npm run review:extended`.
- Проверки: `node scripts/audit.mjs --topic <slug> --quick` после правки, `node scripts/pregate.mjs <slug>` на СТОПе.

- Выпуск: смотри `candidate.mp4`, проверяй его в размере телефона и запускай `npm run release:anatomy -- --topic <slug>`. Только прошедший проверку файл становится `final.mp4`. [Порядок работы](docs/anatomy-release-reliability.md).
- [Кэш видеорендера по сценам](docs/anatomy-scene-render-cache.md): необязательное ускорение для новых тем, без переноса одобрения предыдущего MP4.
- Постановка SVG: [рабочие сцены, перенос объекта между планами и диагностика 360×640](docs/anatomy-explanation-production.md).
- [Постановка отдельных сцен и проверка действия](docs/anatomy-production-staging.md). Один производственный маршрут для новых роликов.
- [Проба сложнейшей сцены](docs/anatomy-production-pilot.md): реальный голос, промежуточные положения и замер до чистового рендера.
- Перед выпуском новой темы: [совпадение кадров при разных режимах рендера](docs/anatomy-frame-determinism.md) и [ведомость исправлений для точного MP4](docs/anatomy-defect-evidence.md).

- [Нелинейный интерактив с выбором раздела](docs/anatomy-interactive.md) для новых тем. Экспорт без изменения видеомаршрута: `npm run export:explorer -- gpu`.

- Ориентиры движения актёра с локальной записи: [необязательный MediaPipe-инструмент](docs/anatomy-mediapipe-reference.md). Он не импортирует картинки в видео и не заменяет проверки хвата.
