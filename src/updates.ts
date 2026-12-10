import { app, dialog, type BrowserWindow } from "electron";
import electronUpdater from "electron-updater";

const { autoUpdater } = electronUpdater;
const recheckInterval = 4 * 60 * 60 * 1000;

const text = {
  en: {
    title: "Update ready",
    message: (version: string) => `StudyFlow ${version} has been downloaded.`,
    detail:
      "Restart now to finish the update, or keep working and it will be installed when you close StudyFlow. Your courses and progress are kept.",
    restart: "Restart now",
    later: "Later",
  },
  sk: {
    title: "Aktualizácia je pripravená",
    message: (version: string) => `StudyFlow ${version} je stiahnutý.`,
    detail:
      "Reštartuj teraz a dokonči aktualizáciu, alebo pokračuj v práci a nainštaluje sa pri zatvorení StudyFlow. Kurzy a pokrok zostanú zachované.",
    restart: "Reštartovať teraz",
    later: "Neskôr",
  },
};

/**
 * Checks GitHub Releases for a newer version, downloads it in the background
 * and installs it on the next quit (or immediately if the user agrees).
 * Only active in the installed app; development and test runs never update.
 */
export function startAutoUpdates(
  window: () => BrowserWindow | undefined,
  language: () => string,
) {
  if (!app.isPackaged || process.env.STUDYFLOW_DISABLE_UPDATES) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = console;
  let prompted = false;
  autoUpdater.on("error", (error) =>
    console.warn("Update check failed:", error.message),
  );
  autoUpdater.on("update-downloaded", async ({ version }) => {
    if (prompted) return;
    prompted = true;
    const copy = language() === "sk" ? text.sk : text.en;
    const target = window();
    const options = {
      type: "info" as const,
      title: copy.title,
      message: copy.message(version),
      detail: copy.detail,
      buttons: [copy.restart, copy.later],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    };
    const { response } =
      target && !target.isDestroyed()
        ? await dialog.showMessageBox(target, options)
        : await dialog.showMessageBox(options);
    // Quitting runs the normal before-quit/quit handlers, so the database closes cleanly.
    if (response === 0)
      setImmediate(() => autoUpdater.quitAndInstall(true, true));
  });
  // Failures are already reported by the "error" listener above.
  const check = () => autoUpdater.checkForUpdates().catch(() => undefined);
  void check();
  setInterval(check, recheckInterval).unref();
}
