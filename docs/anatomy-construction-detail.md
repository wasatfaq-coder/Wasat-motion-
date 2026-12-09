# Обязательный допуск детализации Anatomy

Механизм должен выглядеть собранным и показывать причину и результат, даже если его придумали для метафоры. Наличие деталей в SVG, красивый кадр и зелёный геометрический тест проверяют разные вещи.

## До рендера

В `visual-register.json` включено `constructionDetail.required: true`. В каждой сцене с таймлайна добавьте `constructionDetail: {version: 1, parts, handoff}`.

- Для каждой физической детали: `layer` из `visualLayers`, постоянный `part`, `form` (`thread`, `handle`, `gear`, `hinge`, `guide`, `optic` или `other`), `purpose`, `geometry`, фактические `modelParts` из той же Assembly, что рисует сцену, и `mount: {relation, target?, constraint}`. Можно сгруппировать однотипные болты, но в `modelParts` перечисляются все их имена. Имя в `target` имеет формат `layer/part`. Каждое крепление должно вести к опоре, а не к себе или по кругу. Реально скрытые детали перечисляются в `hidden: [{layer, name, why}]`.
- У движущейся детали: `dynamic: true`, имя реального `event`, `before`, `motion`, `after`. Если объём строится на каждом кадре, а не хранится в статической сборке, `modelParts` может быть пустым только с таким привязанным событием. Применяется отдельная проверка движения и контакта, а не одна картинка.
- У метафоры: `concept` и `limit`, у каждой детали `mapping` и `without`. Если воображаемый механизм с винтом, этот винт всё равно должен отличаться от стопки шайб. Рукоятка сидит на оси, у шестерён видно зацепление, у петли видно или можно подтвердить ось, у линзы есть опора, а не рисунок крепления.
- На переходе `handoff: {kind: 'new'|'same'|'remount', from?, why, carry?}`. Для `same` и `remount` перечислите `carry: [{from, to, cue}]`: постоянные имена деталей в соседних сценах и сохраняемый видимый признак. Незаметная подмена предмета после склейки не проходит. Плоской сцене нужны пустой `parts` и честное `flatReason`.

Штатный аудит сопоставляет эту ведомость с загруженными из `*.parts.ts` сборками. Пропущенная и несуществующая деталь, неверная опора, движение вне событий и метафора без назначения детали блокируют допуск. Сборку и вычислительные проверки геометрии, зазоров и движения это не заменяет.

## После рендера

Независимый проверяющий сохраняет `content/reviews/construction-detail.json` для **точного MP4**: `version: 1`, `sha256`, `status: "pass"`, `reviewer: {name, kind, independent: true}`, `phoneWidth: 360`, `phoneHeight: 640`, пустой `openFindings`. По каждой сцене:

1. `reviewFrom`, `reviewThrough`, `framesReviewed` должны покрывать весь диапазон без пропусков. `observation` объясняет, что было видно.
2. По всем деталям `parts`: `layer`, `part`, `mountTarget` (либо `null`), `mountRelation`, `close: {frame, observed}`, `connectionSeen` и подтверждения `formReadable`, `supportReadable`, `noFalseGap`, `noUnintendedPenetration`. Дополнительно: `continuousHelix`, `axisAligned` и `riseReadable` для резьбы (подъём витка виден и не выглядит кольцом); `axisAligned`, `endConnectionVisible` и `gripDistinctFromLever` для ручки (рукоятка читается отдельно от рычага); `toothContactVisible` и `axisAligned` для шестерён; `axisAligned` и `jointVisible` для петли; `guidedTravel` и `jointVisible` для направляющей; `supportVisible` и `trueAttachment` для оптической насадки.
3. Для движения: отдельные `before`, `action`, `after` с абсолютными кадрами и наблюдениями, `motionPhysicallyConsistent: true`. Для передачи детали: `handoffMatches`, `handoffSeen`. Для метафоры: `meaningSeen` и `whatRemovalLoses` каждой детали, `mutedCauseReadable`, `analogyLimitClear`, `retelling` всей сцены без звука. Подтвердите `hidden` именами и наблюдением; для плоской сцены `noBuiltVolume` и `flatEvidence`.

Если крепление закрыто ракурсом, покажите его в другом плане или разрезе. Не записывайте «проверено», когда устройство не читается. При переработке сцены пересчитайте SHA и перепроверьте новый файл. Отчёт проверяет полноту и согласованность свидетельств, а не распознаёт резьбу или петлю сам. Любая пропущенная сцена, деталь, кадр или незакрытое замечание блокирует `master` и строгий `check-reference-release`. Диагностика отдельно не даёт разрешения публиковать.
