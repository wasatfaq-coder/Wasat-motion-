# Один набор Wasat Motion для Dot и ChatGPT

Обе среды используют один репозиторий и одни проверки. Режим `host` работает через JSON-файлы: модель, уже открывшая тему, пишет структурированный черновик или отдаёт точный MP4 отдельному проверяющему. Отдельный API-ключ, профиль Claude и установка `claude` для этого режима не нужны. Это не автоматический вызов второго экземпляра ChatGPT.

| Среда | Что можно сделать |
| --- | --- |
| Dot или ChatGPT Work с доступом к проекту и терминалу | Запустить единый процесс ниже. Для MP4 нужен рабочий Remotion/Chromium и FFmpeg; для независимой оценки нужен отдельный проверяющий с доступом к клипу. |
| Обычный чат без рабочей среды | Прочитать правила, согласовать тему, подготовить замысел и JSON. Не подтверждает запись в репозиторий, рендер или просмотр файла, которого не было. |
| Claude Code | Тот же основной режим; `--provider claude` явно включает необязательный старый адаптер. |

## Запуск в рабочей среде

1. Открой этот репозиторий и установи зависимости командой `npm ci`. Проверь среду через `npm run doctor:wasat`. Для рендера и проверки MP4 среда должна запускать `ffmpeg`, `ffprobe`, Chromium и локальный сервер Remotion. `npm run build` проверяет сборку, но не заменяет проверочный рендер.
2. Дай задачу «Новая тема: … в стиле Wasat Anatomy» и согласуй площадку и длительность. Используй только действительный `scope-approval.json` этой темы.
3. Подготовь запрос, ответь в текущем чате с доступом к рабочей папке и передай JSON обратно в компилятор:

```sh
npm run author:anatomy -- --scope projects/SLUG/content/scope-approval.json --out out/author-request
npm run author:anatomy -- --scope projects/SLUG/content/scope-approval.json --host-response out/author-response.json --out out/anatomy-draft
# Для рендера добавь --render и выбери новую папку --out.
```

Первый вызов сохраняет `author-request.json` и статус `host-author-required`; он не рисует сцену. Ответ имеет форму `{ "version": 1, "scopeFingerprint": "точное значение из запроса", "draft": { … } }`. Компилятор снова проверяет согласование, связывает ответ с той же темой и не позволяет ответу изменить аудиторию, потолок длительности или роль автора. При неисправном браузере сохраняются исходные props, план и `render-status.json`; такой результат не является MP4.

4. Для отдельного разбора точного файла без референса:

```sh
npm run review:motion -- out/my.preview.mp4 --provider host --out out/advisory
# После реального просмотра отдельным проверяющим:
npm run review:motion -- out/my.preview.mp4 --out out/advisory --accept out/advisory-notes.json
```

Передай проверяющему `motion-expert-request.json` и сам MP4. Отчёт сохраняет `videoSha256`, `evidence` (`frame-sheets` или `full-playback`), `summary`, `strengths` и `findings` с полями `area`, `at`, `priority`, `problem`, `change`, `verify`. Допустимые `area`: `focus`, `causality`, `motion`, `framing`, `detail`, `pacing`, `captions`; `priority`: `blocker`, `major`, `polish`. При пустых `findings` нужен `noFindingsReason`. Другой хеш или таймкод вне этого ролика отклоняется; контактные листы сами по себе не доказывают плавность. Если второго проверяющего нет, оставь `use-in-session-agent`, не заполняй его выводы за него.

Команда советов не заменяет [независимый просмотр без озвучки](anatomy-auto-stage.md) и [допуск к финальному выпуску](anatomy-release-reliability.md).
