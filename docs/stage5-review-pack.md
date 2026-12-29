# Проверка реального выпуска

Для проверки самого набора используйте [контрольную тему](kit-probe.md). Следующие шаги относятся к отдельному выпуску с согласованным сценарием.

## 1. Собственные эталоны

В `projects/SLUG/content/review-pack.json` укажите сцену пилота, профиль (technical, social, abstract или default), общую пластину стиля и отдельное сопоставление каждой сцены. Пример для одной сцены приведён ниже.

```json
{
  "pilotScene": "scene-01",
  "profile": "technical",
  "styleReference": "AnatomyUniversal-2.png",
  "sceneReferences": {
    "scene-01": {
      "ref": "AnatomyUniversal-2.png",
      "category": "mechanical-linkage",
      "rationale": "У весов сравниваем опору и толщину рычага. Они не показывают ход замка.",
      "isFallback": false
    }
  }
}
```

Каждая пластина должна существовать в `styles/anatomy/refs`. Укажите отдельное обоснование видимого признака и границу сравнения. Добавьте `directing-plan.json` с координатами рабочего предмета на холсте 1080×1920 и моментами действия, результата и удержания. Новые темы включают обязательную проверку событий. Пересоберите отчёт после изменения конфигурации.

## 2. Подготовка пакета

Для немой темы нужны готовые сцены и план пробы `content/reviews/production-preflight.json` с полем `timing`. Сначала выполните `npm run stage:check -- --topic SLUG --timeline-check`. Для рендера пробы и аниматика служит `node scripts/prepare-stage5-review-packs.mjs --topic SLUG`. Флаг `--all` берёт только темы с файлом настроек. Флаг `--sheets-only` обновляет сводный лист без утверждения старых кадров.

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
2. Открыть кадры `projects/SLUG/content/reviews/appearance-frames/*.png`, сводный лист `out/SLUG/appearance-contact-sheet.png` и соответствующие эталоны из `styles/anatomy/refs/`.
3. Перенести `projects/SLUG/content/reviews/appearance.template.json` в `projects/SLUG/content/reviews/appearance.json`, заполнить `predecessorsSha256`, `reviewer` (`independent: true`), конкретные наблюдения и булевы флаги для всех сцен, убрать блок `guide` и проверить:
   ```sh
   npm run stage:appearance -- --topic SLUG
   npm run stage:status -- --topic SLUG
   ```

## 4. Переход на реальную озвучку и пословные субтитры (когда появятся аудиофайлы)

Подготовьте `projects/SLUG/content/voiceover-script.json`. Сохраните оговорки, порядок сцен и точные словесные привязки. Для проверки конкретной темы выполните команду ниже.

```sh
node scripts/voice-sync-pack.mjs --check --topic SLUG
```

Когда реальные MP3-файлы диктора появятся в `public/SLUG/audio/vo/scene-01.mp3 … scene-0N.mp3` (и установлен `whisper.cpp` через `node scripts/install-whisper.mjs`), перевод в озвученный режим выполняется одной командой:
```sh
node scripts/voice-sync-pack.mjs --topic SLUG --apply-voiced
```
Команда автоматически прогонит `transcribe.mjs` → `build-timeline.mjs` → `vo-check.mjs`, обновит `script.json`, `visual-register.json` и `directing-plan.json`, собирает `src/projects/SLUG/data/timeline.json` с пословными субтитрами в той же зоне `y = 262..450`.
