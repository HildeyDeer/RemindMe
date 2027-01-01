# RemindMe

[English](#english) · [Русский](#русский)

---

## English

**RemindMe** is a compact desktop health reminder for Windows, macOS and Linux.
It lives in the system tray and helps you take short breaks during work:

- drink water;
- stand up and stretch;
- rest your eyes.

The current version is **0.4.1**.
Repository: <https://github.com/HildeyDeer/RemindMe>

### Features

- Three reminder types: water, stretch and eye rest.
- Per-reminder enable/disable switches.
- Global pause and resume with preserved remaining time.
- Individual pause for each timer.
- Snooze from 1 to 1440 minutes (5 by default without affecting the main interval).
- Reset a single timer.
- Short practice session after each reminder with a countdown.
- Square status outline around the icon that shrinks during the main countdown and during practice.
- Gentle pulse of the main timer in the last minute.
- Automatic practice completion when its time runs out, even without pressing “Done”.
- Water workday: fixed start or app launch, configurable end time and optional daily limit.
- Bottle volume is spread across the remaining workday; refill reminders are shown when a daily limit is set.
- Russian and English interface with a language switch in the header.
- Localized notifications, tray menu and window title.
- Version button with changelog and update checks that avoid GitHub API rate limits.
- Built-in updater: downloads, verifies SHA-256 and installs updates itself.
- Android arm64 APK (beta).
- Manual update-check results appear in a floating popup instead of shifting the layout.
- Six-page guide covering reminders, water/workday, statuses, practice, settings and statistics.
- Three dark themes: Graphite, Forest and Plum.
- Native notifications, sound, tray behavior and always-on-top.
- Minimized start and close-to-tray behavior.
- Custom themed dropdowns and time pickers with animated opening and closing.
- Scroll areas use mask fade without blur.
- Frameless app window with a custom dark titlebar that stretches with the window while content stays centered.
- Fully custom Tauri installer with dark UI, RU/EN selector, optional desktop shortcut and built-in uninstaller.
- Linux build verification in GitHub Actions.

### How it works

#### Reminders and statuses

The Rust backend owns all timer state. React only renders snapshots and sends
commands. The status outline tells you what is happening:

- **green** — active and scheduled;
- **grey** — paused, remaining time preserved;
- **amber** — snoozed;
- **muted** — disabled.

The square outline also shows progress. It shrinks smoothly during the main
countdown, resets when the next cycle starts, and shrinks again during practice.

Snooze only moves the current signal. The regular interval is not changed. A
global pause stops every timer and preserves the remaining time. Individual
pause works independently and survives a global resume until you resume it
explicitly. After sleep or hibernation the app does not replay missed
notifications; it fires once and schedules the next cycle from the current time.

#### Water and the workday

Water settings include:

- bottle volume;
- workday start: fixed time or app launch;
- workday end;
- optional daily water limit.

Without a daily limit the bottle volume is the daily target. With a limit (for
example 2 L), the whole limit is spread across the workday and the app reminds
you to refill the bottle when there is not enough water left for the next
portion. If the app is launched after a fixed start time, only the remaining part
of the workday is used. The water interval is calculated automatically from the
remaining volume and remaining time; there is no separate water interval field.

Each practice completion counts one portion. The daily plan resets on the next
calendar day. If a practice is not confirmed, it still finishes automatically and
the water portion is counted.

#### Practice sessions

- Water practice: 60 seconds.
- Stretch practice: 120 seconds.
- Eye practice: 20 seconds.

The practice card shows a countdown and a “Done” button. If time runs out, the
practice closes automatically and the related water portion is recorded.

#### Language

The language switch sits in the header between Pause and Settings. The choice is
saved and applies to the interface, reminder labels, practice instructions,
notifications, tray menu and window title. Russian is the default; English is
available everywhere.

#### Updates

The app checks the latest public release on startup and on demand. The
footer shows the current version; clicking it opens the changelog. A manual check
shows its result in a small toast. If a newer release exists, an update dialog
shows the version transition and release notes. “Update” opens the release page
in the system browser. Update checks read the `update.json` manifest on the
`main` branch first, so they do not depend on the rate-limited GitHub API. The
public GitHub API is used only as a fallback. When the manifest provides a
SHA-256 checksum, the app downloads and installs the update itself: the silent
installer on Windows, AppImage replacement on Linux and the system APK installer
on Android.

#### Pro statistics and keys

The **Statistics** button opens water, streak and activity charts. Detailed
statistics are unlocked by an offline Pro key. Keys are signed with Ed25519 and
verified locally; only the public key is embedded in the app.

To issue keys, keep the private key outside the repository (for example
`%USERPROFILE%\.remindme\license-private.pem`) and run:

```bash
node scripts/license-keygen.mjs <license-id>
```

The command prints a key that can be pasted into the Statistics dialog. Never
commit the private key.

#### Guide

The six-page guide is shown on startup by default. It explains the three cards,
water and the workday, status colors, automatic practice completion and settings.
You can reopen it from Settings or disable it on startup.

### Defaults

- water — every 60 minutes, about 200 ml per portion;
- stretch — every 45 minutes;
- eyes — every 20 minutes, disabled by default;
- snooze — 5 minutes;
- bottle — 0.5 L;
- water workday — 10:00–18:00;
- daily water limit — not set;
- sound and native notifications — enabled;
- show window on reminder — enabled;
- always-on-top — disabled;
- minimized start — disabled;
- guide on startup — enabled;
- theme — Graphite;
- language — Russian.

### Tech stack

- **Tauri 2** desktop shell.
- **Rust** backend: timers, pause/snooze state, water planning, tray and notifications.
- **React + TypeScript + Vite** frontend.
- Typed custom i18n layer without an extra i18n dependency.
- CSS themes and SVG icons without a UI component library.

### Project structure

```text
src/
  App.tsx                    layout, language switch, dialogs
  i18n.tsx                   RU/EN dictionaries and formatting helpers
  types.ts                   DTOs matching Rust structures
  update.ts                  GitHub release check
  hooks/useAppState.ts       state loading and events
  hooks/useUpdateChecker.ts  auto/manual update check state
  components/
    ReminderCard.tsx         card, timer, ring and practice
    SettingsPanel.tsx        settings form and validation
    Tutorial.tsx             5-page guide
    SelectMenu.tsx           themed dropdowns
    TimePicker.tsx           themed HH/MM picker
    Toast.tsx                animated update-check popup
    ScrollRegion.tsx         scroll mask fade
    DialogFrame.tsx          shared modal shell
    ChangelogDialog.tsx
    UpdateDialog.tsx
    Icons.tsx
  styles.css                 themes, animations and responsive layout

src-tauri/
  src/state.rs               timer state machine, water plan, tests
  src/core.rs                commands, commits and persistence
  src/settings.rs            settings, language and validation
  src/timer.rs               tokio timer tasks
  src/tray.rs                localized tray menu
  src/notifications.rs       native notifications
  src/sound.rs               cross-platform sound fallback
  src/external.rs            safe opening of release links
  tauri.conf.json
  capabilities/default.json

installer/
  src/main.rs                install, update, uninstall and shortcuts
  ui/                        custom dark installer interface
  build.ps1                  builds the app and the installer
  payload/                   generated embedded app executable
```

### Development

Requirements:

- Rust stable;
- Node.js 20.19+;
- Tauri prerequisites for your platform.

#### Windows

- Windows 10/11.
- WebView2 Runtime.
- Visual Studio Build Tools with **Desktop development with C++** and the Windows SDK.

If `link.exe` is missing, install the MSVC v143 toolchain and Windows SDK from
Visual Studio Installer.

#### macOS

```bash
xcode-select --install
```

Rust stable and Node.js are also required.

#### Linux

Debian/Ubuntu:

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
  libdbus-1-dev
```

Fedora:

```bash
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file \
  libxdo-devel libappindicator-gtk3-devel librsvg2-devel dbus-devel
```

The tray uses AppIndicator on Linux, notifications need a running notification
daemon, and links are opened with `xdg-open`. The Linux build is checked by the
GitHub Actions workflow in `.github/workflows/ci.yml`.

#### Run

```bash
npm install
npm run tauri dev
```

`npm run dev` starts only the Vite frontend. Use `npm run tauri dev` for Tauri
commands and events.

#### Build

macOS/Linux application bundles:

```bash
npm run tauri build
```

Windows app + custom installer:

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1
```

Output:

- Windows: `release/RemindMe_<version>_x64-setup.exe`
- macOS: `.dmg` / `.app`
- Linux: `.deb` / `.AppImage` / `.rpm`, depending on the target.

#### Android

Prerequisites: JDK 17, Android SDK platform/build-tools, NDK 27.2 and the
`aarch64-linux-android` Rust target. Set `ANDROID_HOME`, `NDK_HOME` and
`JAVA_HOME`, then run:

```bash
npx tauri android build --apk -t aarch64
```

The Android project lives in `src-tauri/gen/android`. Release builds are signed
automatically when `src-tauri/gen/android/keystore.properties` exists. Keep that
file and its keystore private; future APK updates must be signed with the same
key.

#### Release downloads

Windows and Linux builds are published on GitHub Releases. Installers are
platform-specific:

- Windows: `RemindMe_*_x64-setup.exe`;
- Linux x64: `RemindMe_*_amd64.AppImage` or `RemindMe_*_amd64.deb`;
- Android arm64: `RemindMe_*_arm64.apk`.

The Windows `.exe` does not run on Linux. Use the AppImage, the `.deb` package,
or build from source.

AppImage:

```bash
chmod +x RemindMe_0.4.1_amd64.AppImage
./RemindMe_0.4.1_amd64.AppImage
```

Debian/Ubuntu `.deb`:

```bash
sudo apt install ./RemindMe_0.4.1_amd64.deb
```

Android: copy the APK to the device, allow installation from unknown sources
and open it. The APK is signed with a self-signed release key, so future
versions must be signed with the same key to install over it. Android support
is a beta: a foreground service keeps timers running and shows a live
notification with Drink/Snooze/Pause actions. The build also includes a home
screen widget, a Quick Settings tile, reboot restoration and a one-time battery
optimization prompt.

#### Windows installer

RemindMe uses a fully custom Tauri installer instead of NSIS. It has the same
dark theme as the app, a custom frameless titlebar, RU/EN language selection,
an optional desktop shortcut, install/update detection and a built-in
uninstaller. It installs per-user into `%LOCALAPPDATA%\RemindMe` and creates a
Start Menu shortcut.

Build the app and installer from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1
```

The ready installer is written to `release/RemindMe_<version>_x64-setup.exe`.
The installer UI and Rust installation logic live in `installer/`.

### Tests and checks

```bash
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

The Rust side is covered by 22 tests, including scheduling, pause/resume,
snooze, water portions, refill reminders, automatic practice completion,
settings migration and English reminder text.

### Data

Settings and the water plan are stored in the Tauri store:

- Windows: `%APPDATA%\com.remindme.desktop\`
- macOS: `~/Library/Application Support/com.remindme.desktop/`
- Linux: `~/.local/share/com.remindme.desktop/`

The primary file is `remindme-settings.json`. It contains the settings and the
current water plan.

### Platform notes

- Linux tray behavior depends on the desktop environment and AppIndicator.
- Linux notifications require a notification daemon.
- Sound falls back to `canberra-gtk-play`, `paplay` or `aplay` on Linux.
- GitHub API rate limits no longer block normal update checks; the app reads the
  raw `update.json` manifest first.
- Android notifications need the `POST_NOTIFICATIONS` permission granted on
  first launch.
- A foreground service keeps the Android timer alive and shows the interactive
  notification; Android may still kill the process in extreme battery modes, but
  the next alarm and reboot receiver restore it.
- The Android APK is arm64-only and signed with a self-signed key; it is not
  distributed through Google Play.
- The Windows installer is not code-signed in this repository; the browser
  download is opened for manual installation.

---

## Русский

**RemindMe** — компактное настольное приложение для Windows, macOS и Linux,
которое помогает делать короткие паузы во время работы:

- напоминает выпить воды;
- предлагает встать и размяться;
- по желанию напоминает об отдыхе глаз.

Приложение живёт в системном трее и не зависит от активности окна. Текущая
версия — **0.4.1**.  
Репозиторий: <https://github.com/HildeyDeer/RemindMe>

### Возможности

- Три типа напоминаний: вода, разминка и отдых глаз.
- Отдельное включение и выключение каждого типа.
- Глобальная пауза и продолжение с сохранением остатка.
- Индивидуальная пауза каждого таймера.
- Snooze от 1 до 1440 минут; по умолчанию 5 минут, основной интервал не меняется.
- Сброс одного таймера.
- Короткая практика после напоминания с обратным отсчётом.
- Квадратная обводка статуса вокруг иконки, которая плавно уменьшается и во
  время основного таймера, и во время практики.
- Мягкая пульсация основного таймера в последнюю минуту.
- Автоматическое завершение практики по истечении времени, даже без кнопки
  «Готово».
- Рабочий день для воды: фиксированное начало или запуск приложения,
  настраиваемый конец и необязательный дневной лимит.
- Объём бутылки распределяется по оставшейся части рабочего дня; при дневном
  лимите появляются напоминания наполнить бутылку.
- Русский и английский интерфейс с переключателем языка в шапке.
- Локализованные уведомления, меню трея и заголовок окна.
- Кнопка версии с changelog и проверкой обновлений без лимитов GitHub API.
- Встроенное обновление: само скачивает, проверяет SHA-256 и устанавливает обновление.
- APK для Android arm64 (бета).
- Результат ручной проверки обновлений показывается во всплывающем попапе и не
  ломает вёрстку.
- Обучение из 6 страниц: напоминания, вода и рабочий день, статусы, практика,
  настройки и статистика.
- Три тёмные темы: «Графит», «Хвоя», «Слива».
- Нативные уведомления, звук, работа в трее и always-on-top.
- Запуск свёрнутым и закрытие в трей.
- Кастомные тематические выпадающие меню и выборы времени с анимацией открытия
  и закрытия.
- В прокручиваемых областях используется mask-затухание без blur.
- Кастомное окно приложения с тёмным заголовком, который растягивается по ширине, а контент остаётся по центру.
- Полностью кастомный установщик Tauri: тёмный интерфейс, выбор языка, ярлык и встроенный деинсталлятор.
- Linux-сборка дополнительно проверяется в GitHub Actions.

### Как это работает

#### Напоминания и статусы

Вся логика таймеров находится в Rust. React только отображает состояние и
отправляет команды. Цвет квадратной обводки показывает состояние:

- **зелёный** — таймер активен и запланирован;
- **серый** — пауза, оставшееся время сохранено;
- **янтарный** — напоминание отложено;
- **приглушённый** — напоминание выключено.

Обводка также показывает прогресс: плавно уменьшается во время основного
отсчёта, сбрасывается на новом цикле и снова уменьшается во время практики.

Snooze переносит только текущий сигнал и не меняет регулярный интервал.
Глобальная пауза останавливает все таймеры и сохраняет остаток. Индивидуальная
пауза переживает глобальное продолжение, пока её не снимут явно. После сна или
гибернации приложение не проигрывает пропущенные уведомления очередью:
срабатывает один раз, а следующий цикл считается от текущего времени.

#### Вода и рабочий день

В настройках воды задаются:

- объём бутылки;
- начало рабочего дня: фиксированное время или запуск приложения;
- конец рабочего дня;
- необязательный дневной лимит воды.

Без дневного лимита целью является объём бутылки. С лимитом (например, 2 л)
весь лимит распределяется по рабочему дню, а приложение напоминает наполнить
бутылку, когда в ней не хватает воды на следующую порцию. Если приложение
запущено позже фиксированного начала, распределяется только оставшаяся часть
рабочего дня. Интервал воды рассчитывается автоматически из оставшегося объёма
и времени; отдельного поля интервала воды нет.

Каждое завершение практики засчитывает одну порцию. Дневной план сбрасывается
на следующий календарный день. Если практику не подтвердили, она всё равно
завершается автоматически, а порция воды учитывается.

#### Практики

- Вода — 60 секунд.
- Разминка — 120 секунд.
- Глаза — 20 секунд.

В карточке практики есть обратный отсчёт и кнопка «Готово». Когда время
заканчивается, практика закрывается сама, а порция воды записывается.

#### Язык

Переключатель языка находится в шапке между «Паузой» и настройками. Выбор
сохраняется и применяется к интерфейсу, названиям карточек, текстам практик,
уведомлениям, меню трея и заголовку окна. По умолчанию используется русский;
английский доступен во всех основных сценариях.

#### Обновления

Приложение проверяет последний публичный релиз при запуске и вручную. Версия
показана в правом нижнем углу; по нажатию открывается changelog. Результат
ручной проверки появляется в небольшом всплывающем попапе. Если доступна новая
версия, открывается диалог с переходом версий и release notes. Кнопка
«Обновить» открывает страницу релиза в системном браузере. Сначала приложение
читает манифест `update.json` в ветке `main`, поэтому проверка не зависит от
лимитов GitHub API. Публичный GitHub API используется только как запасной
источник. Если в манифесте указан SHA-256, приложение само скачивает и
устанавливает обновление: тихий установщик в Windows, замена AppImage в Linux и
системный установщик APK в Android.

#### Pro-статистика и ключи

Кнопка **«Статистика»** открывает графики воды, серии дней и активности.
Подробная статистика открывается офлайн-ключом Pro. Ключи подписаны Ed25519 и
проверяются на устройстве; в приложение встроен только публичный ключ.

Для выпуска ключей храните приватный ключ вне репозитория (например,
`%USERPROFILE%\.remindme\license-private.pem`) и запускайте:

```bash
node scripts/license-keygen.mjs <id-лицензии>
```

Команда выводит ключ, который можно вставить в диалоге статистики. Никогда не
коммитьте приватный ключ.

#### Обучение

Обучение из 6 страниц показывается при запуске по умолчанию. Оно объясняет три
карточки, воду и рабочий день, цвета статусов, автоматическое завершение
практики, настройки и статистику. Его можно открыть повторно из настроек или отключить
показ при запуске.

### Значения по умолчанию

- вода — каждые 60 минут, порция около 200 мл;
- разминка — каждые 45 минут;
- глаза — каждые 20 минут, по умолчанию выключены;
- snooze — 5 минут;
- бутылка — 0,5 л;
- рабочий день воды — 10:00–18:00;
- дневной лимит воды — не задан;
- звук и системные уведомления — включены;
- показывать окно при срабатывании — включено;
- always-on-top — выключено;
- запуск свёрнутым — выключен;
- обучение при запуске — включено;
- тема — «Графит»;
- язык — русский.

### Стек

- **Tauri 2** как настольная оболочка.
- **Rust** — таймеры, паузы, snooze, планирование воды, трей и уведомления.
- **React + TypeScript + Vite** — интерфейс.
- Собственный типизированный i18n-слой без дополнительной зависимости.
- CSS-темы и SVG-иконки без UI-библиотеки.

### Структура проекта

```text
src/
  App.tsx                    компоновка, переключение языка, диалоги
  i18n.tsx                   словари RU/EN и форматирование
  types.ts                   DTO, совпадающие с Rust-структурами
  update.ts                  проверка релизов GitHub
  hooks/useAppState.ts       загрузка состояния и события
  hooks/useUpdateChecker.ts  авто/ручная проверка обновлений
  components/
    ReminderCard.tsx         карточка, таймер, обводка и практика
    SettingsPanel.tsx        настройки и валидация
    Tutorial.tsx             обучение из 6 страниц
    SelectMenu.tsx           тематические выпадающие меню
    TimePicker.tsx           тематический выбор HH:MM
    Toast.tsx                анимированный попап проверки обновлений
    ScrollRegion.tsx         mask-затухание при прокрутке
    DialogFrame.tsx          общая оболочка модалок
    ChangelogDialog.tsx
    UpdateDialog.tsx
    Icons.tsx
  styles.css                 темы, анимации и адаптивная вёрстка

src-tauri/
  src/state.rs               состояние таймеров, план воды, тесты
  src/core.rs                команды, сохранение состояния
  src/settings.rs            настройки, язык и валидация
  src/timer.rs               задачи tokio
  src/tray.rs                локализованное меню трея
  src/notifications.rs       системные уведомления
  src/sound.rs               звук с fallback для платформ
  src/external.rs            безопасное открытие ссылок релиза
  tauri.conf.json
  capabilities/default.json

installer/
  src/main.rs                установка, обновление, удаление и ярлыки
  ui/                        тёмный интерфейс установщика
  build.ps1                  сборка приложения и установщика
  payload/                   встроенный исполняемый файл приложения
```

### Разработка

Требования:

- Rust stable;
- Node.js 20.19+;
- системные зависимости Tauri для вашей платформы.

#### Windows

- Windows 10/11.
- WebView2 Runtime.
- Visual Studio Build Tools с компонентом **Desktop development with C++** и
  Windows SDK.

Если отсутствует `link.exe`, установите MSVC v143 и Windows SDK через Visual
Studio Installer.

#### macOS

```bash
xcode-select --install
```

Также нужны Rust stable и Node.js.

#### Linux

Debian/Ubuntu:

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
  libdbus-1-dev
```

Fedora:

```bash
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file \
  libxdo-devel libappindicator-gtk3-devel librsvg2-devel dbus-devel
```

На Linux трей использует AppIndicator, уведомления — системный notification
daemon, а ссылки открываются через `xdg-open`. Linux-сборка проверяется в
GitHub Actions (`.github/workflows/ci.yml`).

#### Запуск

```bash
npm install
npm run tauri dev
```

`npm run dev` запускает только Vite-фронтенд. Для команд Tauri и событий нужен
`npm run tauri dev`.

#### Сборка

Сборки приложения для macOS/Linux:

```bash
npm run tauri build
```

Windows-приложение и кастомный установщик:

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1
```

Результат:

- Windows: `release/RemindMe_<version>_x64-setup.exe`
- macOS: `.dmg` / `.app`
- Linux: `.deb` / `.AppImage` / `.rpm` — в зависимости от цели.

#### Android

Нужны JDK 17, Android SDK platform/build-tools, NDK 27.2 и Rust-цель
`aarch64-linux-android`. Задайте `ANDROID_HOME`, `NDK_HOME` и `JAVA_HOME`,
затем выполните:

```bash
npx tauri android build --apk -t aarch64
```

Android-проект находится в `src-tauri/gen/android`. Релизные сборки подписываются
автоматически, если существует `src-tauri/gen/android/keystore.properties`.
Храните этот файл и keystore в тайне; следующие APK должны быть подписаны тем же
ключом.

#### Загрузка релиза

Сборки для Windows и Linux публикуются в GitHub Releases. Установщики
платформозависимые:

- Windows: `RemindMe_*_x64-setup.exe`;
- Linux x64: `RemindMe_*_amd64.AppImage` или `RemindMe_*_amd64.deb`;
- Android arm64: `RemindMe_*_arm64.apk`.

Windows-`.exe` на Linux не запускается. Нужен AppImage, `.deb` или сборка из
исходников.

AppImage:

```bash
chmod +x RemindMe_0.4.1_amd64.AppImage
./RemindMe_0.4.1_amd64.AppImage
```

Debian/Ubuntu `.deb`:

```bash
sudo apt install ./RemindMe_0.4.1_amd64.deb
```

Android: скопируйте APK на устройство, разрешите установку из неизвестных
источников и откройте файл. APK подписан собственным релизным ключом, поэтому
следующие версии должны быть подписаны тем же ключом, чтобы установиться поверх.
Поддержка Android находится в бете: foreground service держит таймеры в фоне и
показывает живое уведомление с кнопками «Выпил», «Отложить» и «Пауза». В сборку
также входят виджет на главный экран, плитка быстрых настроек, восстановление
после перезагрузки и однократный запрос отключения оптимизации батареи.

#### Установщик Windows

RemindMe использует полностью кастомный установщик на Tauri вместо NSIS. У него
та же тёмная тема, что и у приложения: собственный заголовок без системной
рамки, выбор языка русский/английский, опциональный ярлык на рабочем столе,
определение установки/обновления и встроенный деинсталлятор. Установка идёт
для текущего пользователя в `%LOCALAPPDATA%\RemindMe`, создаётся ярлык в меню
«Пуск».

Сборка приложения и установщика из корня репозитория:

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1
```

Готовый установщик появится в `release/RemindMe_<version>_x64-setup.exe`.
Интерфейс и логика установки находятся в `installer/`.

### Тесты и проверки

```bash
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

Rust-часть покрыта 22 тестами: расписание, пауза/resume, snooze, порции воды,
напоминания о наполнении бутылки, автоматическое завершение практики, миграция
настроек и английские тексты напоминаний.

### Данные

Настройки и план воды хранятся в Tauri store:

- Windows: `%APPDATA%\com.remindme.desktop\`
- macOS: `~/Library/Application Support/com.remindme.desktop/`
- Linux: `~/.local/share/com.remindme.desktop/`

Основной файл — `remindme-settings.json`. В нём находятся настройки и текущий
план воды.

### Особенности платформ

- Поведение трея на Linux зависит от окружения и AppIndicator.
- Для уведомлений на Linux нужен работающий notification daemon.
- Звук на Linux использует fallback: `canberra-gtk-play`, `paplay` или `aplay`.
- GitHub API больше не блокирует обычную проверку обновлений: приложение сначала
  читает манифест `update.json`.
- На Android нужно разрешить уведомления (`POST_NOTIFICATIONS`) при первом запуске.
- Foreground service держит Android-таймер активным и показывает интерактивное
  уведомление; в экстремальных режимах экономии Android всё ещё может остановить
  процесс, но следующий будильник и boot-receiver восстановят его.
- APK для Android собран только для arm64 и подписан собственным ключом; он не
  распространяется через Google Play.
- Установщик Windows в этом репозитории не подписан кодом; для установки
  открывается страница загрузки релиза в браузере.
