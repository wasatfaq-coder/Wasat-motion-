# Пакет этапа 5: независимая оценка аниматиков, внешнего вида и готовность к озвучке

Охват: подготовлены пакеты независимой проверки (аниматики 360×640 без звука с синхронными визуальными субтитрами + 360×640 контрольные кадры внешнего вида) и дикторские пакеты для будущего перехода в озвученный режим. **Мастер-рендер 1080×1920 и `verify:handoff` не выполнялись по запросу.**

## 1. Режим без звука (активный)

В контейнере нет локальных TTS-движков и API-ключей для синтеза речи, поэтому все три выпуска честно сохранены в `audioMode: "silent"` (без синтетических заглушек и фиктивных расшифровок). При этом все три ролика переведены на официальную полосу субтитров регламента v3.0 §10 (`y = 262..450`) с 3 синхронизированными страницами субтитров на каждую сцену (`timeline.json` собран через `scripts/build-timeline.mjs`).

## 2. Сводка артефактов для независимого рецензента

Авторская модель по регламенту (`AGENTS.md`, п. 4–5) **не подписывает** `anatomy-animatic.json` и `appearance.json`. Оба файла должны быть заполнены и подписаны отдельным рецензентом (`reviewer.independent: true`, имя отличается от `Wasat Motion`).

| Тема | 360×640 MP4 аниматика (SHA-256) | Шаблон аниматика | Контрольные PNG 360×640 и эталон | Шаблон внешнего вида (`sourceSha256` / `evidenceSha256`) | Контакт-лист | Directing Audit / Extended QA |
| --- | --- | --- | --- | --- | --- | --- |
| `gpu-how` (54 с, 3240f) | `out/gpu-how/animatic.mp4` (`57d36cf2…4516c62`) | `projects/gpu-how/content/reviews/anatomy-animatic.template.json` | `projects/gpu-how/content/reviews/appearance-frames/` (12 PNG) + `styles/anatomy/refs/AnatomyUniversal-2.png` (посценовые эталоны в `qa-extended.json`) | `projects/gpu-how/content/reviews/appearance.template.json` (`21f16006…` / `6d7efb01…`) | `out/gpu-how/appearance-contact-sheet.png` | 93/100, 0 дефектов · QA PASS (`maxStatic=2.50s`, `repeats=0/15`, `viewCuts=1`, `refs=6/6`) |
| `majority-why` (46 с, 2760f) | `out/majority-why/animatic.mp4` (`5d4c1d50…a631619`) | `projects/majority-why/content/reviews/anatomy-animatic.template.json` | `projects/majority-why/content/reviews/appearance-frames/` (10 PNG) + `styles/anatomy/refs/AnatomyUniversal-2.png` (посценовые эталоны в `qa-extended.json`) | `projects/majority-why/content/reviews/appearance.template.json` (`a0c9f505…` / `5635cd2a…`) | `out/majority-why/appearance-contact-sheet.png` | 100/100, 0 дефектов · QA PASS (`maxStatic=3.00s`, `repeats=0/10`, `viewCuts=0`, `refs=5/5`) |
| `time-why` (54 с, 3240f) | `out/time-why/animatic.mp4` (`ca2bc04a…1365fbc6`) | `projects/time-why/content/reviews/anatomy-animatic.template.json` | `projects/time-why/content/reviews/appearance-frames/` (10 PNG) + `styles/anatomy/refs/AnatomyUniversal-2.png` (посценовые эталоны в `qa-extended.json`) | `projects/time-why/content/reviews/appearance.template.json` (`57b018f7…` / `05719db2…`) | `out/time-why/appearance-contact-sheet.png` | 93/100, 0 дефектов · QA PASS (`maxStatic=2.50s`, `repeats=0/10`, `viewCuts=0`, `refs=5/5`) |

## 3. Порядок действий для независимого рецензента (для каждого `SLUG`)

### Шаг А. Независимая проверка аниматика
1. Посмотреть `out/SLUG/animatic.mp4` в масштабе телефона (360×640) сначала без подсказок, затем сверить по секции `guide` в `projects/SLUG/content/reviews/anatomy-animatic.template.json`.
2. Заполнить копию шаблона (`status: "pass"`, `reviewer: {name, kind, independent: true}`, `cold`, `scenes[].firstLook`, `scenes[].beats`) и сохранить наблюдения в отдельный файл, например `out/SLUG/animatic-notes.json`.
3. Подтвердить и записать официальную квитанцию:
   ```sh
   npm run review:animatic -- --topic SLUG --draft out/SLUG/animatic.mp4 --observations out/SLUG/animatic-notes.json
   ```

### Шаг Б. Независимая проверка внешнего вида (`stage:appearance`)
1. После утверждения `anatomy-animatic.json` получить актуальный `predecessorsSha256` (а также сверить `sourceSha256` и `evidenceSha256`):
   ```sh
   npm run stage:appearance -- --topic SLUG --identity
   ```
2. Открыть кадры `projects/SLUG/content/reviews/appearance-frames/*.png`, сводный лист `out/SLUG/appearance-contact-sheet.png` и эталон `styles/anatomy/refs/AnatomyUniversal-2.png`.
3. Перенести `projects/SLUG/content/reviews/appearance.template.json` в `projects/SLUG/content/reviews/appearance.json`, заполнить `predecessorsSha256`, `reviewer` (`independent: true`), конкретные наблюдения и булевы флаги для всех сцен, убрать блок `guide` и проверить:
   ```sh
   npm run stage:appearance -- --topic SLUG
   npm run stage:status -- --topic SLUG
   ```

## 4. Переход на реальную озвучку и пословные субтитры (когда появятся аудиофайлы)

Для всех трёх тем заранее подготовлены выверенные дикторские сценарии `projects/SLUG/content/voiceover-script.json` (все числа прописью, сохранена оговорка `одна из рабочих гипотез` в `time-why/scene-04`, темп речи проверен) и карты числительных в `projects/SLUG/content/timing.json`.

Проверка готовности пакетов:
```sh
node scripts/voice-sync-pack.mjs --check
```

Когда реальные MP3-файлы диктора появятся в `public/SLUG/audio/vo/scene-01.mp3 … scene-0N.mp3` (и установлен `whisper.cpp` через `node scripts/install-whisper.mjs`), перевод в озвученный режим выполняется одной командой:
```sh
node scripts/voice-sync-pack.mjs --topic SLUG --apply-voiced
```
Команда автоматически прогонит `transcribe.mjs` → `build-timeline.mjs` → `vo-check.mjs`, обновит `script.json`, `visual-register.json` и `src/projects/SLUG/data/timeline.json` с пословными субтитрами в той же зоне `y = 262..450`.
