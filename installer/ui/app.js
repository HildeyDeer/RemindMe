const translations = {
  ru: {
    heroInstall: "Установка RemindMe",
    heroUninstall: "Удаление RemindMe",
    tagline: "Напоминания о здоровье для рабочего дня",
    installTitle: "Установить RemindMe",
    updateTitle: "Обновить RemindMe",
    installHint: "Приложение будет установлено для текущего пользователя.",
    updateHint: "Будет установлена новая версия поверх текущей.",
    versionLabel: "Версия",
    locationLabel: "Папка установки",
    desktopLabel: "Создать ярлык на рабочем столе",
    install: "Установить",
    update: "Обновить",
    installing: "Устанавливаем…",
    installed: "RemindMe установлен.",
    uninstallLink: "Удалить RemindMe",
    doneTitle: "Готово",
    doneText: "RemindMe успешно установлен.",
    removedTitle: "RemindMe удалён",
    removedText: "Приложение и ярлыки удалены.",
    launchLabel: "Запустить RemindMe",
    close: "Закрыть",
    uninstallTitle: "Удалить RemindMe?",
    uninstallText: "Приложение и ярлыки будут удалены. Настройки можно сохранить или удалить.",
    deleteDataLabel: "Удалить настройки и данные приложения",
    cancel: "Отмена",
    remove: "Удалить",
    removing: "Удаляем…",
    removedStatus: "RemindMe удалён.",
    actionFailed: "Не удалось выполнить действие.",
    installFailed: "Не удалось установить RemindMe.",
    uninstallFailed: "Не удалось удалить RemindMe.",
    minimize: "Свернуть",
    closeWindow: "Закрыть",
    language: "Язык",
    appVersion: "Версия"
  },
  en: {
    heroInstall: "Install RemindMe",
    heroUninstall: "Remove RemindMe",
    tagline: "Health reminders for your workday",
    installTitle: "Install RemindMe",
    updateTitle: "Update RemindMe",
    installHint: "The app will be installed for the current user.",
    updateHint: "A new version will replace the current installation.",
    versionLabel: "Version",
    locationLabel: "Install location",
    desktopLabel: "Create a desktop shortcut",
    install: "Install",
    update: "Update",
    installing: "Installing…",
    installed: "RemindMe is installed.",
    uninstallLink: "Uninstall RemindMe",
    doneTitle: "Done",
    doneText: "RemindMe was installed successfully.",
    removedTitle: "RemindMe removed",
    removedText: "The app and shortcuts were removed.",
    launchLabel: "Launch RemindMe",
    close: "Close",
    uninstallTitle: "Remove RemindMe?",
    uninstallText: "The app and shortcuts will be removed. You can keep or delete its settings.",
    deleteDataLabel: "Delete app settings and data",
    cancel: "Cancel",
    remove: "Remove",
    removing: "Removing…",
    removedStatus: "RemindMe was removed.",
    actionFailed: "The action could not be completed.",
    installFailed: "Could not install RemindMe.",
    uninstallFailed: "Could not remove RemindMe.",
    minimize: "Minimize",
    closeWindow: "Close",
    language: "Language",
    appVersion: "Version"
  }
};

const el = (id) => document.getElementById(id);
const invoke = window.__TAURI__?.core?.invoke;
const appWindow = window.__TAURI__?.window?.getCurrentWindow?.();

let language = readLanguage();
let state = null;
let view = "install";
let busy = false;
let removed = false;

function readLanguage() {
  try {
    const saved = localStorage.getItem("remindme.installer.lang");
    if (saved === "ru" || saved === "en") {
      return saved;
    }
  } catch {
    // Ignore unavailable storage.
  }
  return navigator.language.toLowerCase().startsWith("en") ? "en" : "ru";
}

function saveLanguage() {
  try {
    localStorage.setItem("remindme.installer.lang", language);
  } catch {
    // Ignore unavailable storage.
  }
}

function t(key) {
  return translations[language][key] ?? key;
}

function formatError(reason, fallbackKey) {
  const fallback = t(fallbackKey);
  if (!reason) {
    return fallback;
  }
  if (typeof reason === "string") {
    return `${fallback} ${reason}`;
  }
  return `${fallback} ${String(reason)}`;
}

function setStatus(node, text, isError = false) {
  node.textContent = text;
  node.classList.toggle("error", isError);
}

function setBusy(value) {
  busy = value;
  el("installButton").disabled = value;
  el("uninstallLink").disabled = value;
  el("confirmUninstall").disabled = value;
  el("cancelUninstall").disabled = value;
  el("desktopShortcut").disabled = value;
  el("deleteData").disabled = value;
}

function render() {
  const tr = translations[language];
  document.documentElement.lang = language;

  document.querySelectorAll("#languageSwitch button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.lang === language);
    button.setAttribute("aria-pressed", String(button.dataset.lang === language));
  });

  el("heroTitle").textContent =
    view === "uninstall" || state?.uninstallMode ? tr.heroUninstall : tr.heroInstall;
  el("heroTagline").textContent = tr.tagline;
  el("versionLabel").textContent = tr.versionLabel;
  el("locationLabel").textContent = tr.locationLabel;
  el("desktopLabel").textContent = tr.desktopLabel;
  el("uninstallLink").textContent = tr.uninstallLink;
  el("doneTitle").textContent = removed ? tr.removedTitle : tr.doneTitle;
  el("doneText").textContent = removed ? tr.removedText : tr.doneText;
  el("launchLabel").textContent = tr.launchLabel;
  el("doneButton").textContent = removed ? tr.close : tr.doneTitle;
  el("uninstallTitle").textContent = tr.uninstallTitle;
  el("uninstallText").textContent = tr.uninstallText;
  el("deleteDataLabel").textContent = tr.deleteDataLabel;
  el("cancelUninstall").textContent = tr.cancel;
  el("confirmUninstall").textContent = tr.remove;

  if (state) {
    el("versionValue").textContent = `v${state.installerVersion}`;
    el("locationValue").textContent = state.installDir;
    el("locationValue").title = state.installDir;
    el("installTitle").textContent = state.installed ? tr.updateTitle : tr.installTitle;
    el("installHint").textContent = state.installed ? tr.updateHint : tr.installHint;
    el("installButton").textContent = state.installed ? tr.update : tr.install;
    el("uninstallLink").hidden = !state.installed || view !== "install";
    el("uninstallLink").textContent = tr.uninstallLink;
  }

  el("installView").hidden = view !== "install";
  el("doneView").hidden = view !== "done";
  el("uninstallView").hidden = view !== "uninstall";

  el("launchCheckbox").closest(".checkbox-row").hidden = removed;

  if (view === "uninstall") {
    el("deleteDataRow").hidden = removed;
    el("cancelUninstall").hidden = removed;
    el("confirmUninstall").hidden = removed;
    if (removed) {
      el("doneButton").hidden = false;
    }
  } else {
    el("doneButton").hidden = false;
  }

  if (view === "uninstall" && removed) {
    el("uninstallTitle").textContent = tr.removedTitle;
    el("uninstallText").textContent = tr.removedText;
    el("uninstallStatus").textContent = tr.removedStatus;
    el("confirmUninstall").hidden = true;
    el("cancelUninstall").hidden = false;
    el("cancelUninstall").textContent = tr.close;
  }
}

function showError(target, reason, fallbackKey) {
  setStatus(el(target), formatError(reason, fallbackKey), true);
}

async function install() {
  if (busy) {
    return;
  }
  setBusy(true);
  setStatus(el("status"), t("installing"));
  el("progress").hidden = false;

  try {
    await invoke("install", {
      language,
      desktopShortcut: el("desktopShortcut").checked
    });
    state.installed = true;
    state.version = state.installerVersion;
    removed = false;
    setStatus(el("status"), t("installed"));
    view = "done";
  } catch (reason) {
    showError("status", reason, "installFailed");
  } finally {
    setBusy(false);
    el("progress").hidden = true;
    render();
  }
}

async function uninstallApp() {
  if (busy) {
    return;
  }
  setBusy(true);
  setStatus(el("uninstallStatus"), t("removing"));
  el("uninstallProgress").hidden = false;

  try {
    await invoke("uninstall", { deleteData: el("deleteData").checked });
    state.installed = false;
    removed = true;
    setStatus(el("uninstallStatus"), t("removedStatus"));
  } catch (reason) {
    showError("uninstallStatus", reason, "uninstallFailed");
  } finally {
    setBusy(false);
    el("uninstallProgress").hidden = true;
    render();
  }
}

async function finish() {
  if (busy) {
    return;
  }
  if (removed) {
    closeWindow();
    return;
  }

  if (el("launchCheckbox").checked) {
    try {
      await invoke("launch_app");
    } catch (reason) {
      showError("status", reason, "actionFailed");
    }
  }
  closeWindow();
}

function closeWindow() {
  if (removed && invoke) {
    invoke("finish_uninstall").catch(() => {
      if (appWindow) {
        appWindow.close();
      }
    });
    return;
  }
  if (appWindow) {
    appWindow.close();
  }
}

function minimizeWindow() {
  if (appWindow) {
    appWindow.minimize();
  }
}

function setLanguage(next) {
  if (language === next) {
    return;
  }
  language = next;
  saveLanguage();
  render();
}

function showUninstall() {
  view = "uninstall";
  removed = false;
  setStatus(el("uninstallStatus"), "");
  render();
}

function cancelUninstall() {
  if (busy) {
    return;
  }
  if (removed || state?.uninstallMode) {
    closeWindow();
    return;
  }
  view = "install";
  removed = false;
  render();
}

el("installButton").addEventListener("click", install);
el("uninstallLink").addEventListener("click", showUninstall);
el("confirmUninstall").addEventListener("click", uninstallApp);
el("cancelUninstall").addEventListener("click", cancelUninstall);
el("doneButton").addEventListener("click", finish);
el("closeButton").addEventListener("click", closeWindow);
el("minimizeButton").addEventListener("click", minimizeWindow);

document.querySelectorAll("#languageSwitch button").forEach((button) => {
  button.addEventListener("click", () => setLanguage(button.dataset.lang));
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && view === "uninstall" && !busy) {
    cancelUninstall();
  }
});

async function init() {
  render();
  if (!invoke) {
    showError("status", "Tauri API is unavailable", "installFailed");
    setBusy(true);
    return;
  }
  try {
    state = await invoke("installer_state");
    view = state.uninstallMode ? "uninstall" : "install";
    removed = false;
    render();
  } catch (reason) {
    showError("status", reason, "actionFailed");
  }
}

init();
