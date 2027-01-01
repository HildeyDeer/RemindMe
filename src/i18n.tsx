import {
  createContext,
  useContext,
  useMemo,
  type ReactNode
} from "react";

import type { Language } from "./types";

const ru = {
  "app.loading": "Загружаем расписание",
  "app.loadFailed": "Не удалось загрузить",
  "app.backendUnavailable": "Бэкенд приложения недоступен.",
  "app.retry": "Повторить",
  "app.pause": "Пауза",
  "app.resume": "Продолжить",
  "app.openSettings": "Открыть настройки",
  "app.settings": "Настройки",
  "app.minimize": "Свернуть окно",
  "app.closeWindow": "Скрыть в трей",
  "app.statusPaused": "Общая пауза. Оставшееся время сохранено.",
  "app.statusAllDisabled": "Все напоминания выключены.",
  "app.statusAllSuspended": "Все таймеры приостановлены.",
  "app.hideError": "Скрыть сообщение об ошибке",
  "app.remindersAria": "Напоминания",
  "app.footerHint": "Закрытие окна скрывает приложение в трей.",
  "app.checkUpdates": "Проверить обновления",
  "app.stats": "Статистика",
  "app.checkingUpdates": "Проверяю…",
  "app.versionAria": "Версия {version} и история изменений",
  "app.languageAria": "Язык интерфейса",
  "app.languageRu": "RU",
  "app.languageEn": "EN",

  "common.close": "Закрыть",
  "common.cancel": "Отмена",
  "common.save": "Сохранить",
  "common.saving": "Сохраняем…",
  "common.done": "Готово",
  "common.next": "Далее",
  "common.back": "Назад",
  "common.minShort": "мин",

  "reminder.water": "Вода",
  "reminder.stretch": "Разминка",
  "reminder.eyes": "Глаза",
  "hint.water": "Порция воды и короткая пауза",
  "hint.stretch": "Две минуты движения",
  "hint.eyes": "Двадцать секунд вдаль",
  "status.active": "активен",
  "status.snoozed": "отложен",
  "status.paused": "на паузе",
  "status.disabled": "выключен",
  "status.practice": "Практика идёт",
  "status.until": "До {time}",
  "interval.approx": "примерно каждые {minutes} мин",
  "interval.every": "каждые {minutes} мин",
  "interval.workday": "по рабочему дню",
  "action.disable": "Выключить",
  "action.enable": "Включить",
  "action.enableAria": "Включить напоминание «{label}»",
  "water.goal": "Цель {amount}",
  "water.bottle": "Бутылка {amount}",
  "water.consumed": "выпито {ml} мл",
  "water.refillDue": "Пора наполнить бутылку",
  "water.finished": "Норма воды выполнена",
  "water.remainingToday": "Осталось {ml} мл · до {time}",
  "water.remainingTomorrow": "Осталось {ml} мл · завтра до {time}",
  "water.remainingDate": "Осталось {ml} мл · {date} до {time}",
  "practice.label": "Практика",
  "practice.done": "Готово",
  "action.pauseTimer": "Поставить на паузу, сохранив время",
  "action.resumeTimer": "Продолжить таймер",
  "action.globalPauseFirst": "Сначала снимите общую паузу",
  "action.resetTimer": "Сбросить таймер",
  "action.snooze": "Отложить {minutes} мин",
  "aria.pauseTimer": "Поставить на паузу",
  "aria.resumeTimer": "Продолжить таймер",

  "settings.title": "Настройки",
  "settings.close": "Закрыть настройки",
  "settings.theme": "Тема",
  "settings.themeAria": "Цветовая тема",
  "theme.graphite": "Графит",
  "theme.forest": "Хвоя",
  "theme.plum": "Слива",
  "settings.reminders": "Напоминания",
  "settings.waterHint": "Объём бутылки распределяется по рабочему дню",
  "settings.stretchHint": "2 минуты движения каждые 45 минут",
  "settings.eyesHint": "20 секунд вдаль каждые 20 минут",
  "settings.remindersHint":
    "Интервалы и практики — общие ориентиры, а не персональная медицинская рекомендация.",
  "settings.enableAria": "Включить: {label}",
  "settings.interval": "Интервал",
  "settings.bottle": "Бутылка",
  "settings.bottleAria": "Объём бутылки",
  "settings.portion": "Порция: {ml} мл · примерно {count} {word}",
  "settings.start": "Начало",
  "settings.startFixed": "фиксированное",
  "settings.startApp": "с запуска",
  "settings.startAria": "Время начала рабочего дня",
  "settings.end": "Конец",
  "settings.endAria": "Время окончания рабочего дня",
  "settings.dailyLimit": "Дневной лимит",
  "settings.limitAria": "Дневной лимит воды",
  "settings.noLimit": "Без лимита",
  "settings.limitExplanation":
    "С лимитом: приложение будет напоминать наполнить бутылку, пока не выполнена дневная цель.",
  "settings.noLimitExplanation":
    "Без лимита: объём бутылки растянется до конца рабочего дня.",
  "settings.behavior": "Поведение",
  "settings.mobilePermissions": "Уведомления и разрешения",
  "settings.notificationsPermission": "Уведомления",
  "settings.notificationsAllowed": "Разрешены",
  "settings.notificationsBlocked": "Выключены",
  "settings.allowNotifications": "Разрешить",
  "settings.batteryPermission": "Фоновая работа",
  "settings.batteryOk": "Без ограничений",
  "settings.batteryOptimized": "Оптимизируется",
  "settings.exactAlarms": "Точные будильники",
  "settings.exactAllowed": "Разрешены",
  "settings.exactBlocked": "Не разрешены",
  "settings.openSettings": "Настройки",
  "settings.alwaysOnTop": "Окно поверх других",
  "settings.alwaysOnTopHint": "Оставлять RemindMe поверх остальных окон",
  "settings.nativeNotifications": "Системные уведомления",
  "settings.nativeNotificationsHint": "Нативные уведомления Windows, macOS и Linux",
  "settings.sound": "Звук",
  "settings.soundHint": "Короткий сигнал вместе с напоминанием",
  "settings.showWindow": "Показывать окно",
  "settings.showWindowHint": "Поднимать RemindMe при срабатывании",
  "settings.startMinimized": "Запускать свёрнутым",
  "settings.startMinimizedHint": "Применится при следующем запуске",
  "settings.tutorialOnStart": "Обучение при запуске",
  "settings.tutorialOnStartHint": "Показывать короткий тур после старта приложения",
  "settings.tutorial": "Обучение",
  "settings.tutorialHint": "Посмотреть подсказки ещё раз",
  "settings.open": "Открыть",
  "settings.snoozeDefault": "Отложить по умолчанию",
  "settings.snoozeHint": "Сколько минут ждать после кнопки «Отложить»",
  "settings.footnote":
    "Основа рекомендаций: правило 20–20–20 для глаз, регулярные микроперерывы для движения и ориентир 200 мл воды за один подход. Учитывайте своё состояние, нагрузку и рекомендации врача.",
  "settings.errorInterval": "Укажите целое число от {min} до {max}",
  "settings.errorSnooze": "Укажите целое число от {min} до {max}",
  "settings.errorBottle": "Объём должен быть от {min} до {max} мл",
  "settings.errorWorkday": "Конец рабочего дня должен быть позже начала",
  "settings.errorLimit": "Дневной лимит должен быть от 100 до 10 000 мл",
  "sips.one": "глоток",
  "sips.few": "глотка",
  "sips.many": "глотков",

  "tutorial.kicker": "Обучение · {page} из {total}",
  "tutorial.close": "Закрыть обучение",
  "tutorial.optout": "Больше не показывать",
  "tutorial.needToShow": "Показывать при запуске",
  "tutorial.page1.title": "Три напоминания",
  "tutorial.page1.text":
    "Вода, разминка и отдых глаз. Переключатель включает карточку, «Пауза» останавливает все таймеры, а «Отложить» переносит один сигнал.",
  "tutorial.page2.title": "Вода и рабочий день",
  "tutorial.page2.text":
    "Бутылка распределяется до конца рабочего дня. Начало можно привязать к запуску приложения или к фиксированному времени. Дневной лимит добавляет напоминания наполнить бутылку.",
  "tutorial.page3.title": "Статусы",
  "tutorial.page3.text":
    "Цвет обводки подсказывает состояние: активен, на паузе, отложен или выключен. Во время практики обводка уменьшается вместе с таймером.",
  "tutorial.page4.title": "Практика завершится сама",
  "tutorial.page4.text":
    "Когда время практики истекло, она закрывается автоматически, даже если не нажать «Готово». Вода при этом учитывается как выпитая.",
  "tutorial.page5.title": "Настройте под себя",
  "tutorial.page5.text":
    "В настройках меняются тема, язык, звук, уведомления и поведение окна. Там же можно открыть это обучение снова или отключить его при запуске.",
  "tutorial.page6.title": "Статистика и Pro",
  "tutorial.page6.text":
    "Кнопка статистики в шапке открывает графики воды, серии дней и активности. Подробные графики открываются ключом Pro; ключ проверяется офлайн и хранится на устройстве.",
  "tutorial.stats.streak": "Серия",
  "tutorial.stats.goal": "Цель",
  "tutorial.stats.activity": "Практики",

  "changelog.kicker": "Версия {version}",
  "changelog.check": "Проверить обновления",
  "changelog.close": "Закрыть",

  "update.kicker": "Обновление приложения",
  "update.title": "Доступно обновление",
  "update.postpone": "Отложить",
  "update.action": "Обновить",
  "update.downloading": "Скачиваю обновление…",
  "update.installing": "Устанавливаю…",
  "update.installStarted": "Обновление скачано. Завершаю установку…",
  "update.installFailed": "Не удалось установить обновление автоматически",
  "update.manual": "Открываю страницу загрузки…",
  "update.upToDate": "Установлена последняя версия.",
  "update.checkFailed": "Не удалось проверить обновления.",
  "update.rateLimited": "GitHub временно ограничил проверку обновлений",
  "update.httpError": "GitHub вернул ошибку {status}",
  "update.closeToast": "Закрыть уведомление",

  "dialog.close": "Закрыть"
} as const;

export type TranslationKey = keyof typeof ru;

const en: Record<TranslationKey, string> = {
  "app.loading": "Loading schedule",
  "app.loadFailed": "Couldn’t load",
  "app.backendUnavailable": "The app backend is unavailable.",
  "app.retry": "Retry",
  "app.pause": "Pause",
  "app.resume": "Resume",
  "app.openSettings": "Open settings",
  "app.settings": "Settings",
  "app.minimize": "Minimize window",
  "app.closeWindow": "Hide to tray",
  "app.statusPaused": "Global pause. Remaining time is saved.",
  "app.statusAllDisabled": "All reminders are off.",
  "app.statusAllSuspended": "All timers are paused.",
  "app.hideError": "Dismiss error",
  "app.remindersAria": "Reminders",
  "app.footerHint": "Closing the window keeps the app in the tray.",
  "app.checkUpdates": "Check for updates",
  "app.stats": "Statistics",
  "app.checkingUpdates": "Checking…",
  "app.versionAria": "Version {version} and changelog",
  "app.languageAria": "Interface language",
  "app.languageRu": "RU",
  "app.languageEn": "EN",

  "common.close": "Close",
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.saving": "Saving…",
  "common.done": "Done",
  "common.next": "Next",
  "common.back": "Back",
  "common.minShort": "min",

  "reminder.water": "Water",
  "reminder.stretch": "Stretch",
  "reminder.eyes": "Eyes",
  "hint.water": "A sip of water and a short pause",
  "hint.stretch": "Two minutes of movement",
  "hint.eyes": "Twenty seconds looking away",
  "status.active": "active",
  "status.snoozed": "snoozed",
  "status.paused": "paused",
  "status.disabled": "off",
  "status.practice": "Practice in progress",
  "status.until": "Until {time}",
  "interval.approx": "about every {minutes} min",
  "interval.every": "every {minutes} min",
  "interval.workday": "across the workday",
  "action.disable": "Turn off",
  "action.enable": "Turn on",
  "action.enableAria": "Turn on the “{label}” reminder",
  "water.goal": "Goal {amount}",
  "water.bottle": "Bottle {amount}",
  "water.consumed": "{ml} ml drunk",
  "water.refillDue": "Time to refill",
  "water.finished": "Water goal complete",
  "water.remainingToday": "{ml} ml left · until {time}",
  "water.remainingTomorrow": "{ml} ml left · tomorrow until {time}",
  "water.remainingDate": "{ml} ml left · {date} until {time}",
  "practice.label": "Practice",
  "practice.done": "Done",
  "action.pauseTimer": "Pause and keep the remaining time",
  "action.resumeTimer": "Resume timer",
  "action.globalPauseFirst": "Turn off the global pause first",
  "action.resetTimer": "Reset timer",
  "action.snooze": "Snooze {minutes} min",
  "aria.pauseTimer": "Pause timer",
  "aria.resumeTimer": "Resume timer",

  "settings.title": "Settings",
  "settings.close": "Close settings",
  "settings.theme": "Theme",
  "settings.themeAria": "Color theme",
  "theme.graphite": "Graphite",
  "theme.forest": "Forest",
  "theme.plum": "Plum",
  "settings.reminders": "Reminders",
  "settings.waterHint": "Bottle volume is spread across the workday",
  "settings.stretchHint": "2 minutes of movement every 45 minutes",
  "settings.eyesHint": "20 seconds looking away every 20 minutes",
  "settings.remindersHint":
    "Intervals and practices are general guidance, not personal medical advice.",
  "settings.enableAria": "Enable: {label}",
  "settings.interval": "Interval",
  "settings.bottle": "Bottle",
  "settings.bottleAria": "Bottle volume",
  "settings.portion": "Portion: {ml} ml · about {count} {word}",
  "settings.start": "Start",
  "settings.startFixed": "Fixed time",
  "settings.startApp": "App launch",
  "settings.startAria": "Workday start time",
  "settings.end": "End",
  "settings.endAria": "Workday end time",
  "settings.dailyLimit": "Daily limit",
  "settings.limitAria": "Daily water limit",
  "settings.noLimit": "No limit",
  "settings.limitExplanation":
    "With a limit, the app reminds you to refill the bottle until the daily goal is met.",
  "settings.noLimitExplanation":
    "Without a limit, the bottle volume is spread across the workday.",
  "settings.behavior": "Behavior",
  "settings.mobilePermissions": "Notifications & permissions",
  "settings.notificationsPermission": "Notifications",
  "settings.notificationsAllowed": "Allowed",
  "settings.notificationsBlocked": "Disabled",
  "settings.allowNotifications": "Allow",
  "settings.batteryPermission": "Background work",
  "settings.batteryOk": "Unrestricted",
  "settings.batteryOptimized": "Optimized",
  "settings.exactAlarms": "Exact alarms",
  "settings.exactAllowed": "Allowed",
  "settings.exactBlocked": "Not allowed",
  "settings.openSettings": "Settings",
  "settings.alwaysOnTop": "Always on top",
  "settings.alwaysOnTopHint": "Keep RemindMe above other windows",
  "settings.nativeNotifications": "System notifications",
  "settings.nativeNotificationsHint": "Native notifications on Windows, macOS and Linux",
  "settings.sound": "Sound",
  "settings.soundHint": "A short signal together with a reminder",
  "settings.showWindow": "Show window",
  "settings.showWindowHint": "Bring RemindMe forward when a reminder fires",
  "settings.startMinimized": "Start minimized",
  "settings.startMinimizedHint": "Applies on the next launch",
  "settings.tutorialOnStart": "Show guide on startup",
  "settings.tutorialOnStartHint": "Show the short tour after the app starts",
  "settings.tutorial": "Guide",
  "settings.tutorialHint": "View the tips again",
  "settings.open": "Open",
  "settings.snoozeDefault": "Default snooze",
  "settings.snoozeHint": "How long to wait after pressing “Snooze”",
  "settings.footnote":
    "The recommendations are based on the 20–20–20 rule for eyes, regular movement breaks, and roughly 200 ml of water per session. Consider your own condition, workload and medical advice.",
  "settings.errorInterval": "Enter a whole number from {min} to {max}",
  "settings.errorSnooze": "Enter a whole number from {min} to {max}",
  "settings.errorBottle": "Volume must be between {min} and {max} ml",
  "settings.errorWorkday": "Workday end must be later than start",
  "settings.errorLimit": "Daily limit must be between 100 and 10,000 ml",
  "sips.one": "sip",
  "sips.few": "sips",
  "sips.many": "sips",

  "tutorial.kicker": "Guide · {page} of {total}",
  "tutorial.close": "Close guide",
  "tutorial.optout": "Don’t show again",
  "tutorial.needToShow": "Show on startup",
  "tutorial.page1.title": "Three reminders",
  "tutorial.page1.text":
    "Water, movement and eye rest. The switch enables a card, “Pause” stops every timer, and “Snooze” moves a single signal.",
  "tutorial.page2.title": "Water and the workday",
  "tutorial.page2.text":
    "Your bottle is spread across the workday. The start can follow app launch or a fixed time. A daily limit adds refill reminders.",
  "tutorial.page3.title": "Statuses",
  "tutorial.page3.text":
    "The outline color shows the state: active, paused, snoozed or off. During practice it shrinks together with the timer.",
  "tutorial.page4.title": "Practice finishes itself",
  "tutorial.page4.text":
    "When practice time runs out, it closes automatically even without pressing “Done”. Water is counted as drunk.",
  "tutorial.page5.title": "Make it yours",
  "tutorial.page5.text":
    "Settings let you change the theme, language, sound, notifications and window behavior. You can also reopen this guide or turn it off on startup.",
  "tutorial.page6.title": "Statistics and Pro",
  "tutorial.page6.text":
    "The statistics button in the header opens water, streak and activity charts. Detailed charts are unlocked with a Pro key; the key is verified offline and stored on the device.",
  "tutorial.stats.streak": "Streak",
  "tutorial.stats.goal": "Goal",
  "tutorial.stats.activity": "Practices",

  "changelog.kicker": "Version {version}",
  "changelog.check": "Check for updates",
  "changelog.close": "Close",

  "update.kicker": "App update",
  "update.title": "Update available",
  "update.postpone": "Later",
  "update.action": "Update",
  "update.downloading": "Downloading update…",
  "update.installing": "Installing…",
  "update.installStarted": "Update downloaded. Finishing installation…",
  "update.installFailed": "Could not install the update automatically",
  "update.manual": "Opening the download page…",
  "update.upToDate": "You’re on the latest version.",
  "update.checkFailed": "Couldn’t check for updates.",
  "update.rateLimited": "GitHub temporarily rate-limited update checks",
  "update.httpError": "GitHub returned error {status}",
  "update.closeToast": "Dismiss notification",

  "dialog.close": "Close"
};

type Vars = Record<string, string | number>;

export interface I18n {
  language: Language;
  locale: string;
  t: (key: TranslationKey, vars?: Vars) => string;
}

const FALLBACK_LANGUAGE: Language = "ru";

function interpolate(template: string, vars?: Vars): string {
  if (!vars) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match
  );
}

export function translate(
  language: Language,
  key: TranslationKey,
  vars?: Vars
): string {
  const dictionary = language === "en" ? en : ru;
  return interpolate(dictionary[key] ?? ru[key] ?? key, vars);
}

export function createI18n(language: Language): I18n {
  return {
    language,
    locale: language === "ru" ? "ru-RU" : "en-US",
    t: (key, vars) => translate(language, key, vars)
  };
}

const I18nContext = createContext<I18n>(createI18n(FALLBACK_LANGUAGE));

export function I18nProvider({
  language,
  children
}: {
  language: Language;
  children: ReactNode;
}) {
  const value = useMemo(() => createI18n(language), [language]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}

export function formatClock(timestamp: number, language: Language): string {
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(timestamp));
}

export function formatShortDate(timestamp: number, language: Language): string {
  return new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-US", {
    day: "2-digit",
    month: "2-digit"
  }).format(new Date(timestamp));
}

export function formatVolume(milliliters: number, language: Language): string {
  const liters = milliliters / 1_000;
  const formatted = new Intl.NumberFormat(
    language === "ru" ? "ru-RU" : "en-US",
    { maximumFractionDigits: 2 }
  ).format(liters);
  return language === "ru" ? `${formatted} л` : `${formatted} L`;
}

export function sipWord(
  language: Language,
  count: number,
  t: (key: TranslationKey) => string
): string {
  if (language === "en") {
    return count === 1 ? t("sips.one") : t("sips.many");
  }
  if (count % 10 === 1 && count % 100 !== 11) {
    return t("sips.one");
  }
  if ([2, 3, 4].includes(count % 10) && !(count % 100 >= 12 && count % 100 <= 14)) {
    return t("sips.few");
  }
  return t("sips.many");
}
