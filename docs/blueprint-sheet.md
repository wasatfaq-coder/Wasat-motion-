# Blueprint Sheet: чертёж и контакты до SVG-кода

Любая ИИ-модель (Claude, GPT, Gemini) ошибается в контактах и пропорциях, когда пишет координаты `Assembly` «на глаз».
**`Blueprint Sheet`** решает это: до написания `*.parts.ts` ты фиксируешь общие размеры, опоры (`mount`) и точные координаты точек касания (`contacts`).

## 1. Где хранить временные референсы
- Для **реальных** предметов найди фото / мануал / teardown с минимум **2 разных ракурсов** (например, `front` + `top` или `three-quarter` + `section`).
- Разрешается временно сохранять эти файлы в папку **`.refs-tmp/<slug>/`** (она добавлена в `.gitignore`).
- **Жёсткий запрет:** файлы из `.refs-tmp/` **никогда** не импортируются в `src/`, не копируются в `public/` и не попадают в финальный MP4. Они нужны только для обмера и визуальной сверки рядом с рендером `360×640`.

## 2. Обязательные поля Blueprint Sheet
Хранится в `projects/<slug>/content/blueprints/<object-id>.json` (или экспортируется как `BlueprintSheet` из `src/lib/blueprint-sheet.ts`):

- `objectId`, `kind`: `'real' | 'mechanism'`
- `units`: `'kit'` (единицы комнаты `Assembly`)
- `bounds`: `{ width, depth, height }` — габариты в единицах модели
- `sources`: минимум 1 источник (для `real` — минимум 2 ракурса из фото/чертежей/teardown)
- `parts`: массив `{ id, mount, dimensions: [w, d, h], purpose }` — ровно одна база с `mount: 'ground'`
- `contacts`: массив `{ id, fromPart, toPart, fromPoint: [x,y,z], toPoint: [x,y,z], tolerance, mode }`
  - `mode`: `'seat' | 'slide' | 'hinge' | 'pin' | 'flow'`
  - Все координаты берутся из **единых констант** (не дублируй числа руками в двух местах!).

## 3. Проверка
- В коде: `assertBlueprintContacts(sheet)` (`src/lib/blueprint-sheet.ts`) проверяет, что зазор между `fromPoint` и `toPoint` не превышает `tolerance` (по умолчанию `0.25` ед.).
- В гейте: `validateBlueprintSheet(sheet)` (`scripts/lib/craft-gate.mjs`) проверяет наличие опор, `ground`-станины, ракурсов и отсутствие ссылок на `.refs-tmp/` в исходниках.
- Визуально: после сборки сцены отрендери `360×640` и **`4×` кроп** самого важного стыка — глазами проверь, что деталь опирается, а не висит или врезается.
