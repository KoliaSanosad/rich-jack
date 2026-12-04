# Triton — визуальные ассеты и атрибуция

Файлы ассетов находятся в `src/games/triton/assets/`. Семь SVG Game-icons.net распространяются по CC BY 3.0; авторы, ссылка на Game-icons.net и ссылка на лицензию показываются на экране «Правила / Об игре». Шрифт Russo One распространяется по SIL Open Font License 1.1. Портрет Посейдона основан на изображении, предоставленном владельцем: удалён однотонный фон и силуэт перекрашен в золото. Это не ассет Game-icons.net и не CC BY.

## Символы

| Символ | Локальный файл | Автор | Страница ассета | Лицензия |
|---|---|---|---|---|
| Жемчужина, белый перламутр | `src/games/triton/assets/pearl.svg` | Delapouite | [Oyster pearl](https://game-icons.net/1x1/delapouite/oyster-pearl.html) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Сирена, розовый | `src/games/triton/assets/mermaid.svg` | Delapouite | [Mermaid](https://game-icons.net/1x1/delapouite/mermaid.html) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Кракен, фиолетовый | `src/games/triton/assets/kraken-tentacle.svg` | Delapouite | [Kraken tentacle](https://game-icons.net/1x1/delapouite/kraken-tentacle.html) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Тритон, золотой | `src/games/triton/assets/trident.svg` | Lorc | [Trident](https://game-icons.net/1x1/lorc/trident.html) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Волна, бирюзовый | `src/games/triton/assets/waves.svg` | Lorc | [Waves](https://game-icons.net/1x1/lorc/waves.html) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Раковина, оранжевый | `src/games/triton/assets/nautilus-shell.svg` | Faithtoken | [Nautilus shell](https://game-icons.net/1x1/faithtoken/nautilus-shell.html) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| J, Q, K, A, голубые оттенки | `src/games/triton/assets/russo-one-cyrillic-400-normal.woff2` | Jovanny Lemonad, [Google Fonts: Russo One](https://fonts.google.com/specimen/Russo+One) | — | SIL Open Font License 1.1; копия лицензии — `src/games/triton/assets/OFL-russo-one.txt` |

## Портреты героев

| Герой | Локальный файл | Автор / происхождение | Страница или лицензия |
|---|---|---|---|
| Сирена, розовый неоновый круг | `src/games/triton/assets/mermaid.svg` | Delapouite | [Mermaid · CC BY 3.0](https://game-icons.net/1x1/delapouite/mermaid.html) |
| Кракен, фиолетовый неоновый круг | `src/games/triton/assets/octopus.svg` | Lorc | [Octopus · CC BY 3.0](https://game-icons.net/1x1/lorc/octopus.html) |
| Тритон / Посейдон, золотой неоновый круг | `src/games/triton/assets/poseidon-portrait.png` | Изображение предоставлено владельцем; фон удалён, силуэт перекрашен в золото | Пользовательское изображение; сторонняя лицензия не заявляется |

Проверена и отклонена `Triton head` от Lorc: страница описывает её как лягушкоподобного водного монстра, а не морского бога. Повторный поиск по Poseidon, Neptune и sea god не дал подходящего портрета на Game-icons.net. Предыдущий ручной SVG-портрет Посейдона заменён предоставленным владельцем изображением и больше не используется в превью. Иконка `Siren` от Skoll — тревожная лампа на автомобиле, поэтому не используется. Ранее найденный `Siren.svg` с OpenGameArt отклонён владельцем из-за чуждого стиля, рамки игральной карты и надписей.

CC BY 3.0 допускает коммерческое использование и адаптацию при надлежащей атрибуции: указать автора, дать ссылку на лицензию и отметить изменения, если они внесены. Оригинальные SVG Game-icons.net сохранены локально; в автономном HTML-превью иконки встроены inline и окрашиваются через `currentColor`. Игровой экран показывает имена авторов, ссылку на Game-icons.net, ссылку на CC BY 3.0 и описание перекраски. Портрет Посейдона — переработка пользовательского изображения, а не лицензированный символ Game-icons.net.

## Фон игрового экрана

| Элемент | Локальный файл | Автор / происхождение | Лицензия |
|---|---|---|---|
| Разбитый галеон на скале, раскрытый сундук с сокровищами, дорожка монет, амфоры, якорь | `src/games/triton/assets/deep-wreck.svg` | Собственная графика проекта | Сторонних источников нет, атрибуция не требуется |
| Морское дно переднего плана: песок с бликами, скалы, кораллы, веер, губки, ламинария, звезда, ракушки | `src/games/triton/assets/reef.svg` | Собственная графика проекта | Сторонних источников нет, атрибуция не требуется |
| Косяки мелких рыб и акула (рисуются кодом на canvas) | `src/games/triton/sea-life.js` | Собственный код проекта | Сторонних источников нет, атрибуция не требуется |

`fish-school.svg` и `fish-big.svg` от прежней версии фона больше не подключены: рыб и акулу теперь рисует `sea-life.js`. Файлы оставлены в папке до решения владельца, удалять ли их.

Остальные слои подводной сцены — толща воды, лучи от поверхности, пузыри и виньетка — собраны средствами CSS в `src/games/triton/game.css` и внешних ассетов не используют. Как визуальный ориентир при рисовании корабля использовался public-domain силуэт `Tilted Shipwreck Black Silhouette` (freesvg.org, SVG ID 153894, CC0, опубликован OpenClipart): https://freesvg.org/1554503108 . Сам файл в репозиторий не добавлялся, формы не копировались — по нему сверялась только пластика силуэта. В третьей итерации (2026-12-04) композиция корабля, сокровищ и дна сверялась с типичными стоковыми сценами «sunken ship + treasure» и public-domain клипартами сундуков на freesvg.org (например, SVG ID 28853 и 94148, CC0) — только как ориентир по композиции: крен корпуса, корпус в песке, сломанная мачта, пробоина, раскрытый сундук как единственное тёплое пятно. Ничего из них в репозиторий не добавлялось. Готовая арт-картинка из интернета не бралась: нужного набора (пиратский корабль, сундук, косяки рыб) в стоках с подходящей лицензией нет, а изображение без явной лицензии в репозиторий не добавляется.
