import type { Language } from "./types";

export interface ChangelogEntry {
  version: string;
  date: string;
  changes: Record<Language, string[]>;
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.4.1",
    date: "01.01.2027",
    changes: {
      ru: [
        "Графики статистики анимируются при открытии и при переключении диапазона 7/30 дней: столбцы вырастают, линия тренда рисуется, кольцо цели заполняется, почасовые столбцы и полосы активности появляются с задержкой.",
        "Размер бутылки и дневной лимит воды теперь можно вводить вручную в миллилитрах, без выбора только из готовых вариантов."
      ],
      en: [
        "Statistics charts animate on open and when switching the 7/30 day range: bars grow, the trend line draws in, the goal ring fills, and hourly bars and activity bars appear with a stagger.",
        "Bottle volume and daily water limit can now be typed manually in millilitres instead of picking only from presets."
      ]
    }
  },
  {
    version: "0.4.0",
    date: "01.01.2027",
    changes: {
      ru: [
        "Приложение теперь само скачивает и устанавливает обновления: Windows — через тихий установщик, Linux AppImage — заменой файла, Android — через системный установщик APK.",
        "Перед установкой проверяется SHA-256 обновления, а установщик запускается только для ссылок из релизов RemindMe.",
        "В заголовке приложения название RemindMe больше не скрывается при небольшом сужении окна — оно остаётся видимым, пока действительно есть место.",
        "Обновлён диалог обновления: кнопка показывает загрузку и установку."
      ],
      en: [
        "The app now downloads and installs updates itself: Windows uses the silent installer, Linux AppImage replaces the file, and Android opens the system APK installer.",
        "Updates are verified with SHA-256 before installation and only links from RemindMe releases are allowed.",
        "The RemindMe name in the header no longer disappears at slightly narrow widths; it stays visible while there is room.",
        "Updated the update dialog: the button shows download and installation progress."
      ]
    }
  },
  {
    version: "0.3.9",
    date: "01.01.2027",
    changes: {
      ru: [
        "Обучение: карточки больше не обрезаются справа, второй слайд без бейджа «Без лимита», статусы выровнены по центру, практика без лишнего бейджа и с одинаковыми квадратами, пятый слайд повторяет кнопки шапки, шестой показывает мини-графики статистики.",
        "Статистика переработана: кольцо цели, график воды с линией цели и среднего, тренд активности, распределение по часам и карточка лучшего дня.",
        "Добавлены экспорт и импорт статистики в JSON с адаптацией под мобильные.",
        "Улучшена мобильная адаптация диалога статистики."
      ],
      en: [
        "Tutorial: cards no longer clip on the right, slide 2 drops the No limit badge, statuses are vertically centered, practice has no extra badge and uses matching squares, slide 5 mirrors the header buttons, slide 6 shows mini statistics charts.",
        "Statistics redesigned: goal ring, water chart with goal and average lines, activity trend, hourly distribution and best-day card.",
        "Added statistics export and import as JSON with mobile support.",
        "Improved mobile adaptation of the statistics dialog."
      ]
    }
  },
  {
    version: "0.3.8",
    date: "08.12.2026",
    changes: {
      ru: [
        "В обучение добавлена страница про статистику и Pro-ключи.",
        "Кнопка статистики перенесена в шапку, слева от кнопки паузы.",
        "В свёрнутом уведомлении больше не срезается нижняя грань карточки.",
        "Кнопка «Сделал/Выпил» скрыта, когда таймер не находится в практике.",
        "Кнопка «+5 мин» оставляет в шторке отложенный таймер, а не переключает на следующий.",
        "Обводка таймера снова уменьшается в состоянии «Отложено».",
        "В список изменений и статистику добавлено mask-затухание при прокрутке; бейдж «Pro активен» убран."
      ],
      en: [
        "Added a statistics and Pro-key page to the tutorial.",
        "Moved the statistics button to the header, left of the pause button.",
        "The collapsed notification no longer clips the bottom edge of its card.",
        "The Done/Drink button is hidden when the timer is not in a practice session.",
        "The +5 min button keeps the snoozed timer in the shade instead of jumping to the next one.",
        "The timer ring shrinks again in the Snoozed state.",
        "Added mask fades to the changelog and statistics scroll areas; removed the Pro active badge."
      ]
    }
  },
  {
    version: "0.3.7",
    date: "08.12.2026",
    changes: {
      ru: [
        "Добавлена Pro-статистика с графиками воды, серией дней, активностью и распределением по часам.",
        "Добавлена система офлайн-ключей: ключ подписан Ed25519, проверяется на устройстве и открывает статистику.",
        "На мобильных вернулись настройки уведомлений и разрешений: статус уведомлений, батарея и точные будильники.",
        "В свёрнутом уведомлении теперь виден таймер, а развёрнутая карточка получила стабильную вёрстку кнопок."
      ],
      en: [
        "Added Pro statistics with water charts, streaks, activity insights and hourly distribution.",
        "Added an offline key system: Ed25519-signed keys are verified on the device and unlock statistics.",
        "Mobile notification and permission settings are back: notification status, battery and exact alarms.",
        "The collapsed notification now shows the timer, and the expanded card has stable button layout."
      ]
    }
  },
  {
    version: "0.3.6",
    date: "08.12.2026",
    changes: {
      ru: [
        "На Android появился foreground service: таймеры продолжают идти в фоне, а в шторке показывается живой отсчёт, прогресс воды и кнопки «Выпил», «Отложить» и «Пауза».",
        "Добавлены точные будильники AlarmManager, восстановление сервиса после перезагрузки и однократный запрос отключения оптимизации батареи.",
        "Добавлены виджет на главный экран и плитка в быстрых настройках с управлением таймерами.",
        "Кнопки в шторке и виджете применяют действие к приложению, даже если оно свёрнуто."
      ],
      en: [
        "Android now has a foreground service: timers keep running in the background, while the shade shows a live countdown, water progress and Drink, Snooze and Pause buttons.",
        "Added AlarmManager exact alarms, service restoration after reboot and a one-time battery optimization prompt.",
        "Added a home-screen widget and a Quick Settings tile for controlling timers.",
        "Shade and widget buttons apply the action to the app even when it is in the background."
      ]
    }
  },
  {
    version: "0.3.5",
    date: "08.12.2026",
    changes: {
      ru: [
        "На Android таймер снова идёт: мобильный тикер больше не зависит от проверки видимости окна, которая не работает на телефонах.",
        "Иконка Android-приложения обновлена в стиле десктопной иконки.",
        "Верхний хедер на мобильных окрашивает область статус-бара и камеры в цвет приложения.",
        "Настройки и диалоги больше не заходят под статус-бар и навигационную панель."
      ],
      en: [
        "The timer works on Android again: the mobile ticker no longer depends on a window-visibility check that is unsupported on phones.",
        "The Android app icon now matches the desktop icon style.",
        "The mobile header paints the status-bar and camera-cutout area in the app color.",
        "Settings and dialogs no longer extend under the status bar or navigation bar."
      ]
    }
  },
  {
    version: "0.3.4",
    date: "08.12.2026",
    changes: {
      ru: [
        "Проверка обновлений больше не зависит от GitHub API с ограничением запросов: приложение сначала читает лёгкий манифест update.json.",
        "Автоматическая и ручная проверка снова работают даже после исчерпания лимита GitHub API.",
        "GitHub API остаётся только запасным источником, если манифест недоступен.",
        "Добавлена бета-версия для Android (arm64 APK): мобильный интерфейс, запрос разрешения на уведомления и открытие ссылок через системный браузер."
      ],
      en: [
        "Update checks no longer depend on the rate-limited GitHub API: the app reads a lightweight update.json manifest first.",
        "Automatic and manual checks work again even after the GitHub API rate limit is exhausted.",
        "The GitHub API remains only as a fallback when the manifest is unreachable.",
        "Added an Android beta (arm64 APK): mobile layout, notification permission request and system-browser links."
      ]
    }
  },
  {
    version: "0.3.3",
    date: "07.12.2026",
    changes: {
      ru: [
        "Заголовок приложения теперь растягивается на всю ширину окна, а контент остаётся по центру.",
        "Элементы заголовка адаптируются при сужении окна: скрываются подписи, кнопки остаются доступными.",
        "Кнопки свернуть и скрыть в трей работают через надёжные команды приложения."
      ],
      en: [
        "The app titlebar now stretches across the full window width while content stays centered.",
        "Titlebar controls adapt when the window narrows: labels hide and icon buttons remain available.",
        "Minimize and hide-to-tray buttons now use reliable app commands."
      ]
    }
  },
  {
    version: "0.3.2",
    date: "07.12.2026",
    changes: {
      ru: [
        "Полностью кастомный установщик на Tauri вместо NSIS: тёмный интерфейс, выбор языка, ярлыки и встроенный деинсталлятор.",
        "Установщик задаёт язык первого запуска приложения.",
        "Основное окно получило кастомный заголовок без системной рамки с кнопками свернуть и скрыть.",
        "Заголовок приложения адаптируется к изменению ширины окна."
      ],
      en: [
        "A fully custom Tauri installer replaces NSIS: dark UI, language selection, shortcuts and a built-in uninstaller.",
        "The installer sets the app language on first launch.",
        "The main window now has a custom frameless titlebar with minimize and hide controls.",
        "The app titlebar adapts to window width changes."
      ]
    }
  },
  {
    version: "0.3.1",
    date: "07.12.2026",
    changes: {
      ru: [
        "Полностью переработан установщик Windows: тёмные страницы в стиле приложения, брендированные изображения и выбор языка.",
        "Иконка приложения и установщика обновлена: часы в тёмной рамке без лишних значков.",
        "Установщик ставит приложение в профиль пользователя и создаёт ярлык в меню «Пуск».",
        "Исправлен цвет текста и галочек на финальной странице установщика.",
        "Для Linux публикуются пакеты .deb и .AppImage."
      ],
      en: [
        "The Windows installer is fully redesigned: dark app-styled pages, branded artwork and language selection.",
        "The app and installer icon is updated: a clock in a dark frame without extra badges.",
        "The installer places the app in the user profile and creates a Start Menu shortcut.",
        "The finish page text and checkbox colors are fixed.",
        "Linux .deb and .AppImage packages are published."
      ]
    }
  },
  {
    version: "0.3.0",
    date: "07.12.2026",
    changes: {
      ru: [
        "Русский и английский интерфейс с переключателем языка.",
        "Тёмный брендированный установщик Windows с выбором языка и иконкой приложения.",
        "Адаптация сборки и поведения под Linux.",
        "Для Linux публикуются пакеты .deb и .AppImage.",
        "Результат проверки обновлений показывается во всплывающем попапе.",
        "Плавная пульсация таймера перед срабатыванием.",
        "Практика завершается автоматически по истечении времени.",
        "Кастомные выпадающие меню и выборы времени начала и конца рабочего дня.",
        "Выбранный пункт в меню бутылки подсвечивается без галочки.",
        "Дроверы и выбор времени плавно открываются и закрываются.",
        "В списках часов и минут есть mask-затухание сверху и снизу.",
        "Обводка иконки плавно уменьшается и во время основного таймера.",
        "Попап проверки обновлений плавно закрывается.",
        "Слайды обучения движутся внутри блока с mask-затуханием по краям.",
        "Прокрутка использует только mask-затухание без blur.",
        "Обновлённое обучение: вода, рабочий день, статусы и практика."
      ],
      en: [
        "Russian and English interface with a language switch.",
        "Dark branded Windows installer with language selection and the app icon.",
        "Linux build and behavior adaptation.",
        "Linux .deb and .AppImage packages are published.",
        "Update check results appear in a floating popup.",
        "Gentle timer pulse as the deadline approaches.",
        "Practice finishes automatically when its time runs out.",
        "Custom dropdowns and themed time pickers for workday start and end.",
        "The selected bottle option is highlighted without a checkmark.",
        "Dropdowns and time pickers open and close smoothly.",
        "Hour and minute lists use mask fade at the top and bottom.",
        "The icon outline now shrinks during the main timer as well.",
        "The update-check popup closes smoothly.",
        "Guide slides move inside the block with edge mask fade.",
        "Scroll now uses mask fade without blur.",
        "Updated guide covering water, the workday, statuses and practice."
      ]
    }
  },
  {
    version: "0.2.0",
    date: "07.12.2026",
    changes: {
      ru: [
        "Проверка обновлений при запуске и вручную.",
        "Окно обновления с версией и списком изменений.",
        "Рабочий день для воды: фиксированное начало или запуск приложения.",
        "Распределение объёма бутылки до конца рабочего дня.",
        "Необязательный дневной лимит и напоминание наполнить бутылку.",
        "Прогноз времени, когда закончится бутылка или будет выпита норма.",
        "Квадратная обводка статуса, уменьшающаяся во время практики.",
        "Туториал по цветам статусов.",
        "Три тёмные темы, blur и mask-затухание при прокрутке.",
        "Плавное закрытие модальных окон."
      ],
      en: [
        "Update checks on startup and on demand.",
        "Update dialog with version and release notes.",
        "Water workday: fixed start or app launch.",
        "Bottle volume spread across the workday.",
        "Optional daily limit and refill reminders.",
        "Estimated finish time for the bottle or daily goal.",
        "Square status outline that shrinks during practice.",
        "Guide to status colors.",
        "Three dark themes, blur and scroll mask fade.",
        "Smooth modal closing."
      ]
    }
  },
  {
    version: "0.1.0",
    date: "06.12.2026",
    changes: {
      ru: [
        "Первый публичный релиз для Windows x64.",
        "Таймеры воды, разминки и отдыха глаз.",
        "Нативные уведомления, звук, трей и always-on-top.",
        "Пауза, snooze и сохранение настроек."
      ],
      en: [
        "First public release for Windows x64.",
        "Water, stretch and eye-rest timers.",
        "Native notifications, sound, tray and always-on-top.",
        "Pause, snooze and saved settings."
      ]
    }
  }
];
