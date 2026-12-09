# Видимый хват и плечи в Wasat Anatomy

Совпадение IK-точки с рукоятью — только техническая проверка координат. В ролике зритель должен видеть, **где плечо соединяется с рукой, куда повёрнуто предплечье и какая поверхность кисти держит какой участок предмета**. Нужно проверять силуэт, опору и перекрытия на самом MP4, включая фазу нагрузки. Не маскируй неудачную позу подписью, стрелкой, крупным передним пальцем или новым зумом.

Независимый агент: [anatomy-pose-contact-reviewer](../.claude/agents/anatomy-pose-contact-reviewer.md). Он смотрит действие в движении при 360×640 без подписей ролей, затем сверяет кадры при полном размере. Он не автор ролика. Если необходимая рука или стык скрыты и на утверждённых ракурсах не видны, проверка не пройдена.

## План

Включи `poseContactQA:{required:true}` в визуальном реестре (темы без физического взаимодействия не блокируются). Включена также [базовая проверка безликих актёров](anatomy-faceless-qa.md). В каждой записи `scenes[sceneId].facelessActors` с `mode:"contact"` проверь один и тот же `action`: `before,contact,result,prop,hold,hands`. `result` показывает нагрузку или другой видимый итог хвата, а не конец монтажного перехода.

Дополнительные поля актёра:

```json
{
  "poseContact": {
    "strategy": "two-angles",
    "fullFigureFrame": 27,
    "releaseFrame": 108,
    "views": [
      {
        "id": "main",
        "kind": "angle",
        "frame": 40,
        "orientation": "three-quarter-left",
        "areas": ["left-shoulder", "right-shoulder", "left-forearm", "right-forearm", "left-grip", "right-grip", "layer-order"]
      },
      {
        "id": "side",
        "kind": "angle",
        "frame": 71,
        "orientation": "profile-left",
        "areas": ["left-forearm", "left-grip", "layer-order"]
      }
    ]
  }
}
```

Кадры плана локальные. `releaseFrame:null` означает, что отпускание **не показывается**, а не что его забыли проверить. Два угла должны совпасть хотя бы на одном наблюдаемом хвате, при этом суммарно покрывают оба плеча до локтей, оба предплечья и все запланированные кисти. Поддерживаемые углы: `front | rear | profile-left | profile-right | three-quarter-left | three-quarter-right | overhead | low-front`.

Если вторую камеру не показывает смонтированный ролик, укажи `strategy:"closeups"` и `reason`, почему выбранные вставки доказывают геометрию. Нужны отдельно запланированные крупные планы плеч/рук и самой точки хвата с перекрытиями во время контакта или нагрузки. Один кроп отдалённого кадра не принимается вместо двух поверхностей и проверяемых стыков.

## Отчёт к точному экспорту

Используется общий `reviews/anatomy-style.json` с проверенным `sha256` и отдельным `reviewer`. Добавь верхнее поле `poseContactQA:{width:360,height:640,labelsHidden:true}` и для каждого актёра `scenes[].poseContactActors[]`. Кадры в отчёте **абсолютные**.

- `{id,prop,fullFigure,phases,motion,views,noDetachedArm,noFloatingGrip,noPenetration,contactStability}`. `fullFigure:{frame,observed,entireFigure:true,attachedArms:true,supported:true,noPenetration:true,stance}`. Опора описывается конкретно, даже если ног не видно в последующем разрезе.
- `phases:{before,contact,loaded,releaseShown,release?}`, каждая показанная фаза `{frame,observed}` с отдельным наблюдением. `motion:{from,through,observed}` подтверждает непрерывный просмотр от подготовки до нагрузки или видимого отпускания, не подборку стоп-кадров.
- `views:[{id,frame,kind,orientation?,sameRenderedProp:true,visibleGeometry,areas,grips}]`. Каждая территория в `areas`: `{area,visible:true,clear:true,observed}`; для плеча добавь `continuityClear:true` (стык по контуру от плеча к локтю), для предплечья — `orientationClear:true` (как линия идёт от локтя к запястью), для порядка слоёв — `geometryProvesDepth:true` (какая граница рисуется перед другой).
- Для каждой видимой кисти в `grips`: `{side,point,frame,depth,surface,foreground,background,observed,depthObserved,handShapeReadable:true,surfaceContact:true,noPenetration:true}`. `depth` равен `near` или `far` для двух рук, `single` для одной. `foreground/background` — `fingers|palm` и `handle|surface` в наблюдаемом порядке. `surface` называет конкретную грань или площадку, не просто весь предмет. В описании отмечается результат перекрытия, а не предположение, что невидимый палец должен быть на месте.

`checkPoseContactPlan` и `checkPoseContactReview` проверяют полноту заявленного действия и отчёта. Это не симулятор, не распознавание поз по пикселям и не обещание, что пользователь не увидит иной дефект. Независимый просмотр кадра нельзя заменить тестом IK.

```sh
node scripts/selftest-anatomy-pose-contact-qa.mjs
```
