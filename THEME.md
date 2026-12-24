# Контракт для дизайна (ChatGPT, Design Lead)

Твои файлы: `css/style.css`, `js/theme.js`, `assets/*`. Остальное менять не нужно.

## HTML

- JS ищет элементы только по `data-js` и `data-field`. Классы, порядок и вложенность можно менять, декоративные элементы можно добавлять где угодно в `index.html`.
- Декор поверх карты: `aria-hidden="true"` и `pointer-events: none`, иначе он перехватит мышь.
- У `.stage` обязателен `touch-action: none`. Размер canvas задаёт CSS, JS подстраивается сам.
- JS меняет текст кнопок Pause/Resume и Replay/Stop. Для иконок стилизуй их через CSS (`::before`, `mask`), а не вставляй SVG внутрь этих двух кнопок.

| Где | Атрибут | Значения |
|---|---|---|
| `body` | `data-state` | `idle`, `loading`, `ready`, `error` |
| `body` | `data-view` | `home`, `system`: что сейчас на экране. При загрузке и ошибке не меняется |
| `body` | `data-mode` | `atlas`, `cosmos` |
| `body` | `data-tool` | `pan`, `comet` |
| `body` | `data-paused` | `true`, `false` |
| `.card` | `data-open`, `data-kind` | `true`/`false`, `star`/`planet` |
| `.toast` | `data-open` | `true`, `false` |
| `.stage` | `data-cursor` | пусто, `pointer`, `grabbing` |

`.modes__button` и две кнопки `.controls` используют `aria-pressed`.

## Функции theme.js

Сигнатура у всех одна: `(ctx, object, time, view)`. `time` в **секундах** (дробное число), стоит на паузе. Состояние `ctx` сохраняется до вызова и восстанавливается после, так что `globalAlpha`, тени и `globalCompositeOperation` сбрасывать не нужно.

Порядок отрисовки: `drawBackground(scene)`, `drawOrbit(planet)`, `drawBelt(belt)`, `drawStar(star)`, `drawPlanet(planet)` и его `drawMoon(moon)`, `drawComet(comet)`, `drawLabel(planet)`, `drawAim(aim)`.

К согласованным пяти добавлены `drawBelt`, `drawMoon`, `drawLabel` (только для hovered/selected) и `drawAim`. Ненужную можно удалить. Если функция упадёт с ошибкой, она отключится, ошибка будет в консоли, сайт продолжит работать.

### Координаты

- `drawBackground`: экранные CSS-пиксели, от `0,0` до `view.width, view.height`.
- Остальные: мировые единицы, звезда в `0,0`, ось Y вниз. Камера уже применена.
- Линия толщиной ровно 1 пиксель при любом масштабе: `ctx.lineWidth = 1 / view.zoom`.
- `devicePixelRatio` уже учтён (максимум 2). Для своих offscreen-холстов умножай размер на `view.dpr`.

### view

`width`, `height` (CSS px), `dpr`, `zoom` (пикселей на единицу, 0.08–8), `x`, `y` (центр камеры в мире, для параллакса), `mode`, `reducedMotion`, `paused`, `date` (дата шкалы времени, мс).

### Объекты

Даты (`createdAt`, `pushedAt`): миллисекунды Unix. Углы: радианы. Размеры и расстояния: мировые единицы.

**planet**
- положение: `x`, `y`, `radius` (8–36), `angle` (направление от звезды; свет падает со стороны `angle + π`)
- `drawn`: необязательный нарисованный радиус в мировых единицах. Его задаёт theme.js, если рисует тело крупнее `radius`, и по нему же считается клик (так же у star)
- состояние: `hovered`, `selected`, `appear` (0–1, рождение на шкале времени)
- вид: `color` (hex языка), `seed` (0–1, постоянный для репозитория), `index` (0 = самый свежий пуш)
- данные: `name`, `description` или `null`, `language` или `null`, `stars`, `forks`, `isFork`, `isArchived`, `createdAt`, `pushedAt`, `url` или `null`
- `orbit`: `cx`, `cy`, `a`, `b`, `rotation` (готовые аргументы для `ctx.ellipse`), `e`, `period` (с), `phase`
- `moons`: массив moon

**moon**: `x`, `y`, `radius`, `distance`, `period`, `index`, `planet`

**star**: `x`, `y`, `radius` (30–46), `hovered`, `selected`, `user` (`login`, `name`, `bio`, `avatar`, `followers`, `publicRepos`, `createdAt`)

**belt** (подписчики и репозитории сверх 40): `inner`, `outer`, `extraRepos`, `rocks[]` с `x`, `y`, `radius` (до 220 штук)

**comet**: `x`, `y`, `vx`, `vy` (единиц в секунду), `radius`, `age` (с), `life` (1, в конце плавно до 0), `trail[]` с `x`, `y` (до 90 точек, от старой к новой)

**aim**: `x`, `y`, `vx`, `vy`, `path[]` с `x`, `y` (предсказанная траектория)

**scene**: `user`, `star`, `planets`, `belt`, `comets`, `extent` (радиус системы), `isDemo`

## Производительность

До 40 планет, 200 лун и 220 камней каждый кадр. Туманности, градиенты и текстуры планет рисуй один раз в offscreen-canvas и потом копируй через `drawImage`. `shadowBlur` и `ctx.filter` в Firefox медленные, свечение лучше делать готовым спрайтом с радиальным градиентом.

## Проверка

Открой `http://localhost:8000/?demo`. Там есть архивные репозитории, форк, пустые описания, очень длинное имя, кириллица с эмодзи, репозиторий без языка и от 0 до 48 тысяч звёзд. Проверь оба режима, экран 360 px, клавиатуру и `prefers-reduced-motion`.
