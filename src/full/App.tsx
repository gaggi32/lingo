import { useCallback, useEffect, useMemo, useState } from "react";
import { CogIcon } from "../components/CogIcon";
import { Presence } from "../components/motion/Presence";
import { useGlide } from "../components/motion/useGlide";
import Workbench from "./Workbench";
import History from "./History";
import SettingsPanel from "./Settings";
import UsageMeter from "./UsageMeter";
import WhatsNew, { ReleaseEntries } from "./WhatsNew";
import {
  errorText,
  getSettings,
  installUpdate,
  openDownloadPage,
  saveSettings,
} from "../lib/api";
import {
  missedEntries,
  planWhatsNew,
  type ChangelogEntry,
} from "../lib/changelog";
import { notifySettingsChanged } from "../lib/events";
import { RELEASES } from "../lib/releases";
import { acceleratorToKeys } from "../lib/shortcut";
import { carryOverStayOnTop } from "../lib/topmost";
import { dailyCheck, installLabel, type KnownUpdate } from "../lib/updates";
import {
  ClockIcon,
  LanguagesIcon,
  SettingsIcon,
} from "../components/icons";
import type { HistoryEntry, Settings } from "../lib/types";

type View = "translate" | "history" | "settings";

const NAV: { id: View; label: string; Icon: typeof LanguagesIcon }[] = [
  { id: "translate", label: "Translate", Icon: LanguagesIcon },
  { id: "history", label: "History", Icon: ClockIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
];

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [view, setViewNow] = useState<View>("translate");
  /** The side the current view came in from; none for the first one. */
  const [from, setFrom] = useState<"left" | "right" | undefined>();
  const nav = useGlide<HTMLUListElement>();
  /** The settings cog's one-tooth turn on hover is running. */
  const [cogTurning, setCogTurning] = useState(false);
  const [loadError, setLoadError] = useState("");
  /** Set when History hands a row back to the translator to work on. */
  const [handoff, setHandoff] = useState<HistoryEntry | null>(null);
  /** A newer release on GitHub, from the once-a-day check. */
  const [newer, setNewer] = useState<KnownUpdate | null>(null);
  /** The notes of every release it brings, folded open under the sidebar notice. */
  const [notesOpen, setNotesOpen] = useState(false);
  const newerNotes = useMemo(() => missedEntries(newer?.missed), [newer]);
  /** CHANGELOG.md entries since the version last seen, until "Got it". */
  const [news, setNews] = useState<{ entries: ChangelogEntry[]; more: boolean } | null>(null);

  /**
   * Save and tell the other window. Rust is the single source of truth here —
   * it returns the settings it actually persisted, which is what we adopt.
   */
  const save = useCallback(async (next: Settings) => {
    const saved = await saveSettings(next);
    setSettings(saved);
    await notifySettingsChanged();
    return saved;
  }, []);

  /**
   * Record the running version as seen. In settings.json, never localStorage,
   * which WebView2 loses the latest writes of when the tray app is killed.
   */
  const markSeen = useCallback(
    async (current: Settings) => {
      try {
        await save({ ...current, lastSeenVersion: __APP_VERSION__ });
      } catch (e) {
        console.error("Couldn't remember the version seen:", e);
      }
    },
    [save],
  );

  useEffect(() => {
    getSettings()
      .then(carryOverStayOnTop)
      .then((s) => {
        setSettings(s);
        const plan = planWhatsNew(RELEASES, s.lastSeenVersion, __APP_VERSION__);
        if (plan.kind === "show") setNews(plan);
        // A fresh install, or an update from before the card: no history.
        if (plan.kind === "remember") void markSeen(s);
      })
      .catch((e) => setLoadError(errorText(e)));
  }, [markSeen]);

  /** While the update downloads: percent, or -1 while the size is unknown. */
  const [installing, setInstalling] = useState<number | null>(null);
  const [installError, setInstallError] = useState(false);

  const checkUpdates = settings?.checkUpdates ?? false;
  useEffect(() => {
    if (!checkUpdates) {
      setNewer(null);
      return;
    }
    let live = true;
    void dailyCheck(__APP_VERSION__).then((v) => live && setNewer(v));
    return () => {
      live = false;
    };
  }, [checkUpdates]);

  const setView = (next: View) => {
    if (next === view) return;
    const at = (id: View) => NAV.findIndex((n) => n.id === id);
    setFrom(at(next) > at(view) ? "right" : "left");
    setViewNow(next);
  };

  const openInTranslator = (entry: HistoryEntry) => {
    setHandoff(entry);
    setView("translate");
  };

  if (loadError) {
    return (
      <div className="app-bg flex h-screen items-center justify-center p-8 text-center">
        <p className="max-w-sm text-[14px] text-rose-600 dark:text-rose-400">
          Lingo could not read its settings: {loadError}
        </p>
      </div>
    );
  }

  if (!settings) {
    return <div className="app-bg h-screen w-screen" />;
  }

  return (
    <div className="app-bg flex h-screen w-screen overflow-hidden text-slate-900 dark:text-slate-100">
      {/* ---- Rail ---------------------------------------------------------- */}
      <nav className="flex w-[212px] shrink-0 flex-col border-r border-slate-900/[0.07] px-3 py-4 dark:border-white/[0.07]">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          {/* The mark echoes the pop-up's accent spine. */}
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-iris-600 text-white dark:bg-iris-500">
            <LanguagesIcon className="text-[16px]" />
          </span>
          <div className="leading-tight">
            <p className="text-[14px] font-medium">Lingo</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              via Google Cloud
            </p>
          </div>
        </div>

        <ul ref={nav.box} className="relative space-y-0.5">
          <span
            ref={nav.mark}
            aria-hidden
            className="fx-mark rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]"
          />
          {NAV.map(({ id, label, Icon }) => (
            <li key={id}>
              <button
                type="button"
                data-on={view === id}
                aria-current={view === id ? "page" : undefined}
                onClick={() => setView(id)}
                onPointerEnter={id === "settings" ? () => setCogTurning(true) : undefined}
                className={[
                  "no-press relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors",
                  view === id
                    ? "text-slate-900 dark:text-slate-50 [&>svg]:text-iris-600 dark:[&>svg]:text-iris-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100",
                ].join(" ")}
              >
                {id === "settings" ? (
                  // Turns one tooth on hover (index.css, .cog-turn).
                  <CogIcon
                    className={`text-[16px]${cogTurning ? " cog-turn" : ""}`}
                    onAnimationEnd={() => setCogTurning(false)}
                  />
                ) : (
                  <Icon className="text-[16px]" />
                )}
                {label}
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-auto space-y-3 px-1 pt-4">
          {newer && (
            <div className="accent-soft fx-appear w-full rounded-lg px-2.5 py-2 text-[12px] leading-snug">
              <p className="font-medium">
                {installError
                  ? "Could not install it here."
                  : `Lingo ${newer.version} is out.`}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <button
                  type="button"
                  disabled={installing !== null}
                  onClick={() => {
                    setInstalling(-1);
                    setInstallError(false);
                    // Restarts the app when done: only a failure comes back.
                    installUpdate(setInstalling).catch(() => {
                      setInstalling(null);
                      setInstallError(true);
                    });
                  }}
                  className="font-medium underline-offset-2 hover:underline disabled:opacity-60"
                >
                  {installLabel(newer.version, installing)}
                </button>
                <button
                  type="button"
                  onClick={() => void openDownloadPage()}
                  className="text-iris-600/80 underline-offset-2 hover:underline dark:text-iris-300/80"
                >
                  Download
                </button>
                {newerNotes.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={notesOpen}
                    aria-controls="update-notes"
                    onClick={() => setNotesOpen((v) => !v)}
                    className="text-iris-600/80 underline-offset-2 hover:underline dark:text-iris-300/80"
                  >
                    {notesOpen ? "Hide what's new" : "What's new"}
                  </button>
                )}
              </div>
              <Presence
                when={notesOpen && newerNotes.length > 0}
                motion="fold"
                id="update-notes"
              >
                <div className="tidy-scroll mt-2 max-h-64 overflow-y-auto border-t border-iris-500/15 pr-1 pt-1.5">
                  <ReleaseEntries entries={newerNotes} compact />
                </div>
              </Presence>
            </div>
          )}

          <UsageMeter />

          <p className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
            <span>Pop-up</span>
            {acceleratorToKeys(settings.hotkey).map((k) => (
              <kbd
                key={k}
                className="rounded border border-slate-900/[0.12] px-1 py-px font-sans text-[10px] dark:border-white/[0.14]"
              >
                {k}
              </kbd>
            ))}
          </p>
        </div>
      </nav>

      {/* ---- Content ------------------------------------------------------- */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Presence when={news} motion="fold" className="shrink-0">
          {(n) => (
            <WhatsNew
              version={__APP_VERSION__}
              entries={n.entries}
              more={n.more}
              onDone={() => {
                setNews(null);
                void markSeen(settings);
              }}
            />
          )}
        </Presence>
        {/* Keyed, so each view comes in from the side it lies on. */}
        <div key={view} data-from={from} className="fx-screen min-h-0 flex-1">
          {view === "translate" && (
            <Workbench
              settings={settings}
              save={save}
              handoff={handoff}
              onHandoffUsed={() => setHandoff(null)}
              onOpenSettings={() => setView("settings")}
            />
          )}
          {view === "history" && <History onOpen={openInTranslator} />}
          {view === "settings" && (
            <SettingsPanel settings={settings} save={save} />
          )}
        </div>
      </main>
    </div>
  );
}
