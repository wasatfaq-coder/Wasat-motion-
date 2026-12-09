# Wasat Motion

Вертикальные моушн-эксплейнеры для Shorts на Remotion в стиле Anatomy.

- Правила: `MASTER_PROMPT_FINAL.md` (v3.0), по разделам — `docs/rules/INDEX.md`, журнал — `docs/CHANGELOG.md`, шпаргалка стиля — `styles/anatomy/STYLE.md`.
- Новая тема: «Новая тема: … Формат: как работает / почему мы / история / в цифрах / понятие и вера» → `node scripts/new-topic.mjs <slug> "<Тема>" --format how|why|history|numbers|faith`.
- Продолжить тему: «Продолжи тему <slug>».
- Проверки: `node scripts/audit.mjs --topic <slug> --quick` после правки, `node scripts/pregate.mjs <slug>` на СТОПе.

## Первый ролик Anatomy

После `npm ci` запусти `npm run dev` и открой композицию `AnatomyStorySeries`. В ней видны постановка вопроса, результат опыта и переход между сценами. Для своей темы создай проект командой выше. Команда `npm run plan:anatomy -- --help` перечислит доступные способы подачи.

Для проверки набора запусти `npm test`, `npm run lint` и `npm run build`. Для контрольного вертикального экспорта без озвучки:

```sh
npx remotion render AnatomyStorySeries out/series.mp4
npm run export:short -- --video out/series.mp4 --silent --out out/series-final.mp4
```

Для версии с голосом укажи `--audio narration.wav` вместо `--silent`. Длительность дорожки должна совпадать с видео. Порядок проверки аниматика и сравнения финального ролика с референсами описан в [руководстве по серии](docs/anatomy-production-series.md).

[Сравнительный аудит и пример ролика по JSON](docs/anatomy-toolkit-audit.md)
