import { useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectModal } from '@mysten/dapp-kit-react/ui';
import React, { Suspense, lazy, type ComponentRef, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { BookOpen, Flame, Gamepad2, Home, Loader2, User } from 'lucide-react';
import type {
  CharacterId,
  CosmeticSlot,
  CustomCharacterColors,
  GameModeId,
  LevelCompletionMetrics,
  LevelId,
  NavTab,
  PlayerProgressDoc,
  RosterCharacterId,
  RunSummary,
  SaveSyncStatus,
  YetiColorId,
  YetiObject,
} from './types';
import { LandingHero } from './components/LandingHero';
import { ScreenGuard } from './components/ScreenGuard';
import { composeTape, readTape, writeTape } from './data/tapes';
import { takeCues } from './lib/tapePlayer';
import { SharedTape } from './components/FrostTape';
import { WalletMenu } from './components/WalletMenu';
import { WALLET_ERROR_EVENT, explainWalletError } from './dapp-kit';
import { WalletPrompt } from './components/WalletPrompt';
import { useMobileViewportPrefs } from './components/MobilePlayGate';
import {
  authenticateWithSuiWallet,
  buyUpgrade,
  clearWalletSession,
  fetchCloudProgress,
  hasPendingSaves,
  saveTapeCloud,
  saveProfileCloud,
  savePrefsCloud,
  createDefaultPlayerProgress,
  flushPendingLevelSaves,
  getSessionToken,
  getSessionWallet,
  hasMeaningfulGuestProgress,
  loadGuestProgress,
  restoreSession,
  signOut,
  startDeviceSession,
  saveSelectedYetiCloud,
  submitLevelComplete,
  submitRun,
  unlockCharacterCloud,
} from './lib/progressionClient';
import type { GearKind } from './data/journey';
import { setWeaponChoices, type WeaponChoices } from './data/weapons';
import { setPlayerTrail } from './lib/stickmanRenderer';
import { PREFS_CHANGED, PREF_KEYS, localPrefs, notePrefsChanged, prefsMeta, setPrefsMeta, storePrefs } from './lib/prefsSync';
import { PLAYABLE_GAME_MODES, getGameModeSpec } from './data/gameCatalog';
import { getTodayUtcDateString, isLevelUnlocked, migrateGameModeId, toProgressionGameKey } from './data/levelConfigs';
import { GamesHub } from './components/GamesHub';
import { ProfilePanel } from './components/PlayerProfile';
import { HeroPortrait } from './components/HeroPortrait';
import { profileColor, type ProfileDraft } from './data/profile';
import { BADGES, badgeEarned, earnedBadges, type OwnedBadge } from './data/badges';
import { loadBadges, mintBadge } from './lib/badgeMint';
import { BadgeShelf } from './components/BadgeShelf';
import { currentStreak, readJourney, type RunReport, type RunStats } from './data/journey';
import { toRosterCharacterId } from './data/characterRoster';
import {
  JourneyContext, challengeUrl, nextLevelFor, readChallenge, readSharedTape, tapeUrl, type JourneyApi, type QuickStart,
} from './lib/journeyContext';
import {
  anchorGameDataOnChain,
  loadWalletProfile,
  type SuiWalletInfo,
} from './lib/blockchain';

// Loaded after the landing page, which needs none of them
const views = {
  Arcade2DStage: () => import('./components/Arcade2DStage').then((m) => ({ default: m.Arcade2DStage })),
  StickmanArcadeCanvas: () => import('./components/StickmanArcadeCanvas').then((m) => ({ default: m.StickmanArcadeCanvas })),
  MyYetiView: () => import('./components/MyYetiView').then((m) => ({ default: m.MyYetiView })),
  DocsAndMoveView: () => import('./components/DocsAndMoveView').then((m) => ({ default: m.DocsAndMoveView })),
};
const Arcade2DStage = lazy(views.Arcade2DStage);
const StickmanArcadeCanvas = lazy(views.StickmanArcadeCanvas);
const MyYetiView = lazy(views.MyYetiView);
const DocsAndMoveView = lazy(views.DocsAndMoveView);

const STORAGE_ADDR_KEY = 'yeti_flurry_owner_address';
const STORAGE_COLOR_KEY = 'yeti_flurry_colorway';
const STORAGE_CHAR_KEY = 'yeti_flurry_character';
const STORAGE_CUSTOM_COLORS_KEY = 'yeti_flurry_custom_colors';
const STORAGE_MODE_KEY = 'yeti_flurry_last_game';
const STORAGE_REMINDER_KEY = 'frosti_wallet_reminder';
/** Guests see the reminder card at most once a day, and a line on every third result. */
const REMINDER_GAP_MS = 24 * 60 * 60 * 1000;
const REMINDER_RUNS = 3;

function readReminder(): { at: number; runs: number } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_REMINDER_KEY) ?? '{}');
    return { at: Number(saved.at) || 0, runs: Number(saved.runs) || 0 };
  } catch {
    return { at: 0, runs: 0 };
  }
}

function writeReminder(change: Partial<{ at: number; runs: number }>): void {
  try {
    localStorage.setItem(STORAGE_REMINDER_KEY, JSON.stringify({ ...readReminder(), ...change }));
  } catch {
    // Storage is full or blocked; the reminder just shows again
  }
}

/** Each page has its own address, so Back moves through the site instead of leaving it. */
const PAGES: Record<NavTab, string> = { home: '', games: '#games', arena: '#play', yeti: '#heroes', docs: '#guide' };
const tabFromAddress = (): NavTab => (Object.keys(PAGES) as NavTab[]).find((tab) => PAGES[tab] === window.location.hash) ?? 'home';

/** What to tell the player when progress has just earned a badge. */
function newBadges(before: PlayerProgressDoc, after: PlayerProgressDoc): string | null {
  const had = earnedBadges(before);
  const fresh = BADGES.filter((b) => !had.includes(b.id) && badgeEarned(b, after));
  if (fresh.length === 0) return null;
  return `Badge earned: ${fresh.map((b) => b.name).join(', ')}. Mint it on the Heroes page.`;
}

export default function App() {
  const dAppKit = useDAppKit();
  const walletConnection = useWalletConnection();
  const { isMobileDevice } = useMobileViewportPrefs();
  const [activeTab, setActiveTab] = useState<NavTab>(tabFromAddress);
  const [isGamePlaying, setIsGamePlaying] = useState(false);
  const [autoLaunchMode, setAutoLaunchMode] = useState<'launcher' | 'choose_map' | 'tunnel' | null>(null);
  const [selectedGameMode, setSelectedGameMode] = useState<GameModeId>(() => {
    const last = localStorage.getItem(STORAGE_MODE_KEY);
    return PLAYABLE_GAME_MODES.find((g) => g.id === last)?.id ?? 'car_racing';
  });
  const [quickStart, setQuickStart] = useState<QuickStart | null>(null);
  const [runReport, setRunReport] = useState<RunReport | null>(null);
  const [challenge] = useState(() => readChallenge(window.location.search));
  const [selectedCharacterId, setSelectedCharacterId] = useState<CharacterId>(() => {
    const saved = localStorage.getItem(STORAGE_CHAR_KEY) as CharacterId | null;
    return saved || 'lofi_yeti';
  });
  const [selectedColorway, setSelectedColorway] = useState<YetiColorId>(() => {
    const saved = localStorage.getItem(STORAGE_COLOR_KEY) as YetiColorId | null;
    return saved || 'classic_lofi';
  });
  const [customColors, setCustomColors] = useState<CustomCharacterColors | undefined>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM_COLORS_KEY);
      return raw ? (JSON.parse(raw) as CustomCharacterColors) : undefined;
    } catch {
      return undefined;
    }
  });
  const [yeti, setYeti] = useState<YetiObject | null>(null);
  const [weapons, setWeapons] = useState<WeaponChoices>(() => localPrefs().weapons);
  // Every game and preview draws from these
  setWeaponChoices(weapons);
  setPlayerTrail(yeti?.equipped.trail || 'trail_powder');
  const chooseWeapon = useCallback((heroId: RosterCharacterId, weaponId: string) => {
    setWeapons((prev) => {
      const next = { ...prev, [heroId]: weaponId };
      localStorage.setItem(PREF_KEYS.weapons, JSON.stringify(next));
      return next;
    });
    notePrefsChanged();
  }, []);
  const [walletInfo, setWalletInfo] = useState<SuiWalletInfo | null>(null);
  const [progressDoc, setProgressDoc] = useState<PlayerProgressDoc>(
    () => loadGuestProgress() || createDefaultPlayerProgress('guest')
  );
  const [saveStatus, setSaveStatus] = useState<SaveSyncStatus>('saving');
  const [walletSignedIn, setWalletSignedIn] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const bootstrappedWalletRef = useRef<string | null>(null);
  const progressDocRef = useRef(progressDoc);
  progressDocRef.current = progressDoc;
  const [profileLoading, setProfileLoading] = useState(false);
  /** Wallet whose saved progress has been looked up. */
  const [readyWallet, setReadyWallet] = useState<string | null>(null);
  /** A game waiting for a returning wallet's progress; no level means the next one. */
  const [pendingPlay, setPendingPlay] = useState<{ mode: GameModeId; level: LevelId | null } | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  // Fetch the rest in the background so opening a game is instant
  useEffect(() => {
    const timer = setTimeout(() => Object.values(views).forEach((load) => void load().catch(() => {})), 1500);
    return () => clearTimeout(timer);
  }, []);
  /** The player just chose a wallet, so sign it in next. */
  const syncNextRef = useRef(false);
  const connectModalRef = useRef<ComponentRef<typeof ConnectModal>>(null);
  const walletAccount = walletConnection.account?.address;
  const reconnecting = walletConnection.status === 'reconnecting' && !walletAccount;
  /** Progress has been looked up for the wallet, or for this browser when there is none. */
  const progressReady = !reconnecting && readyWallet === (walletAccount ?? 'device');
  // Guests play as Lofi; the rest of the crew joins with a wallet
  const hasWallet = Boolean(walletAccount) || walletConnection.status === 'reconnecting';
  const activeHero: CharacterId = hasWallet ? yeti?.characterId || selectedCharacterId : 'lofi_yeti';

  const [reminderOpen, setReminderOpen] = useState(false);
  const [resultReminder, setResultReminder] = useState(false);
  const hasWalletRef = useRef(hasWallet);
  hasWalletRef.current = hasWallet;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleSignCloudSave = useCallback(async () => {
    const addr = walletConnection.account?.address;
    if (!addr) return;
    setAuthBusy(true);
    setWalletError(null);
    try {
      const { player, mergedGuestCount } = await authenticateWithSuiWallet(addr, dAppKit);
      setProgressDoc(player);
      setWalletSignedIn(true);
      setReadyWallet(addr);
      setSaveStatus('saved');
      if (mergedGuestCount > 0) {
        showToast(`Synced. ${mergedGuestCount} levels from this device were added.`);
      } else {
        showToast('Synced. This device now uses your wallet’s save.');
      }
    } catch (err) {
      console.error('Wallet sign-in failed:', err);
      const reason = err instanceof Error && /try again|try signing/i.test(err.message) ? err.message : explainWalletError(err);
      setWalletError(reason);
      showToast(reason);
    } finally {
      setAuthBusy(false);
    }
  }, [dAppKit, showToast, walletConnection.account?.address]);

  const handleRetrySync = useCallback(async () => {
    setSaveStatus('saving');
    if (!getSessionToken()) {
      const address = walletConnection.account?.address;
      const restored = address ? await restoreSession(address) : null;
      const player = restored ?? (await startDeviceSession());
      if (player) setProgressDoc(player);
      setWalletSignedIn(Boolean(restored));
      setSaveStatus(player ? 'saved' : 'offline');
      return;
    }
    const latest = await flushPendingLevelSaves();
    if (latest) {
      setProgressDoc(latest);
      setSaveStatus('saved');
      showToast('Offline progress synced to cloud.');
    } else {
      setSaveStatus(navigator.onLine ? 'saved' : 'offline');
    }
  }, [showToast, walletConnection.account?.address]);

  const profile = progressDoc.journey?.profile;
  const playerName = profile?.name || yeti?.name || 'Lofi Cub';

  const handleLevelComplete = useCallback(
    async (metrics: LevelCompletionMetrics): Promise<{ coinsEarned: number; unlockedNext: string | null }> => {
      // A friend's challenge can open a level ahead of the player's own progress
      if (!isLevelUnlocked(progressDocRef.current, metrics.game, metrics.level)) return { coinsEarned: 0, unlockedNext: null };
      setSaveStatus(getSessionToken() ? 'saving' : 'guest');
      const result = await submitLevelComplete(progressDocRef.current, {
        ...metrics,
        playerName,
      });
      const fresh = newBadges(progressDocRef.current, result.player);
      progressDocRef.current = result.player;
      setProgressDoc(result.player);
      if (result.syncedToCloud) {
        setSaveStatus('saved');
      } else {
        // Kept in the browser until the server can take it
        if (!getSessionWallet()) setWalletSignedIn(false);
        setSaveStatus(result.offlineQueued ? 'offline' : 'guest');
      }
      if (fresh) showToast(fresh);
      return { coinsEarned: result.coinsEarned, unlockedNext: result.unlockedNext };
    },
    [playerName, showToast]
  );

  // Badges the connected wallet holds; null until they are read
  const badgeOwner = walletConnection.account?.address;
  const [badges, setBadges] = useState<{ owner?: string; list: OwnedBadge[] | null; failed: boolean }>({ list: null, failed: false });
  const reloadBadges = useCallback(() => {
    if (!badgeOwner) return;
    setBadges((b) => ({ ...(b.owner === badgeOwner ? b : { owner: badgeOwner, list: null }), failed: false }));
    loadBadges(badgeOwner).then(
      // A badge minted a moment ago may not be readable yet, so what is known stays
      (list) => setBadges((b) => (b.owner === badgeOwner ? { ...b, list: [...list, ...(b.list ?? []).filter((o) => !list.some((n) => n.kind === o.kind))] } : b)),
      () => setBadges((b) => (b.owner === badgeOwner ? { ...b, failed: true } : b))
    );
  }, [badgeOwner]);
  useEffect(reloadBadges, [reloadBadges]);
  const ownedBadges = badges.owner === badgeOwner ? badges.list : null;
  const handleMintBadge = useCallback(async (id: string) => {
    await mintBadge(id, dAppKit);
    setBadges((b) => (b.owner === badgeOwner ? { ...b, list: [...(b.list ?? []), { kind: id, objectId: '', number: 0, mintedAtMs: Date.now() }] } : b));
    showToast(`${BADGES.find((b) => b.id === id)?.name} is in your wallet and on your player card.`);
    window.setTimeout(reloadBadges, 2500);
  }, [badgeOwner, dAppKit, reloadBadges, showToast]);

  const [profileOpen, setProfileOpen] = useState(false);
  const closeProfile = useCallback(() => setProfileOpen(false), []);
  const editProfile = useCallback(() => {
    setProfileOpen(true);
    setActiveTab('yeti');
  }, []);
  useEffect(() => {
    if (activeTab !== 'yeti') setProfileOpen(false);
  }, [activeTab]);
  const handleSaveProfile = useCallback(async (draft: ProfileDraft): Promise<boolean> => {
    const next = await saveProfileCloud(progressDocRef.current, draft);
    if (!next) return false;
    progressDocRef.current = next;
    setProgressDoc(next);
    showToast(`Profile saved. Hey, ${next.journey?.profile?.name ?? draft.name}!`);
    return true;
  }, [showToast]);

  const heroRef = useRef(activeHero);
  heroRef.current = activeHero;
  const [tape, setTape] = useState<string | null>(null);
  const [sharedTape, setSharedTape] = useState(() => readSharedTape(window.location.search));
  const finishRun = useCallback((run: Omit<RunStats, 'hero'>) => {
    const { game, level, won, score } = run;
    setTape(writeTape(composeTape({ game, level, won, score, hero: toRosterCharacterId(heroRef.current) }, takeCues(run.timeSec))));
    if (!hasWalletRef.current) {
      const { runs } = readReminder();
      writeReminder({ runs: runs + 1 });
      setResultReminder(runs % REMINDER_RUNS === 0);
    }
    void submitRun(progressDocRef.current, { ...run, hero: toRosterCharacterId(heroRef.current) }).then(({ player, report }) => {
      const fresh = newBadges(progressDocRef.current, player);
      if (fresh) showToast(fresh);
      progressDocRef.current = player;
      setProgressDoc(player);
      setRunReport(report);
    });
  }, []);
  const closeSharedTape = useCallback(() => setSharedTape(null), []);
  const clearReport = useCallback(() => {
    setRunReport(null);
    setTape(null);
    setResultReminder(false);
  }, []);
  const upgrade = useCallback(async (kind: GearKind) => {
    const next = await buyUpgrade(progressDocRef.current, kind);
    if (!next) {
      showToast('That upgrade did not go through. Try again.');
      return false;
    }
    progressDocRef.current = next;
    setProgressDoc(next);
    return true;
  }, [showToast]);
  const saveTape = useCallback(async (code: string, keep: boolean) => {
    const next = await saveTapeCloud(progressDocRef.current, code, keep);
    if (!next) {
      showToast(keep ? 'That song was not saved. Try again.' : 'That song was not removed. Try again.');
      return;
    }
    progressDocRef.current = next;
    setProgressDoc(next);
    if (keep) showToast('Song kept. Find it on the home page.');
  }, [showToast]);
  const quickStartHandled = useCallback(() => setQuickStart(null), []);

  const startLevel = useCallback((mode: GameModeId, level: LevelId) => {
    setSelectedGameMode(mode);
    setQuickStart({ mode, level, id: Date.now() });
    setActiveTab('arena');
  }, []);

  const openWallets = useCallback(() => {
    syncNextRef.current = true;
    setWalletError(null);
    void connectModalRef.current?.show();
  }, []);

  // Connecting only shares the address, so a wallet the player just picked is asked to sign in as well
  const needsSync = Boolean(walletAccount) && readyWallet === walletAccount && !walletSignedIn;
  useEffect(() => {
    if (!syncNextRef.current || !walletAccount || readyWallet !== walletAccount) return;
    syncNextRef.current = false;
    if (!walletSignedIn) void handleSignCloudSave();
  }, [handleSignCloudSave, readyWallet, walletAccount, walletSignedIn]);

  // Coming back to the game picks up what was earned on another device
  useEffect(() => {
    if (!walletSignedIn || isGamePlaying) return;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      const before = progressDocRef.current;
      try {
        const sent = await flushPendingLevelSaves();
        const latest = hasPendingSaves() ? sent : await fetchCloudProgress();
        // Anything earned meanwhile is newer than this answer
        if (latest && progressDocRef.current === before) setProgressDoc(latest);
        if (latest && !hasPendingSaves()) setSaveStatus('saved');
      } catch {
        // Offline: keep what is on screen
      }
    };
    const onShow = () => void refresh();
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    const timer = setInterval(onShow, 45_000);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, [isGamePlaying, walletSignedIn]);

  // Weapons, colours and controls follow the wallet: the newest change on any device wins
  const [prefsTick, setPrefsTick] = useState(0);
  useEffect(() => {
    const onChange = () => setPrefsTick((n) => n + 1);
    window.addEventListener(PREFS_CHANGED, onChange);
    return () => window.removeEventListener(PREFS_CHANGED, onChange);
  }, []);
  const cloudPrefs = progressDoc.journey?.prefs;
  const hasHero = Boolean(yeti);
  useEffect(() => {
    const owner = getSessionWallet();
    if (!walletSignedIn || !owner || isGamePlaying) return;
    const meta = prefsMeta();
    const foreign = Boolean(meta.owner) && meta.owner !== owner;
    if (cloudPrefs && (foreign || cloudPrefs.at > meta.at)) {
      storePrefs(cloudPrefs, owner);
      setWeapons(cloudPrefs.weapons);
      const mode = PLAYABLE_GAME_MODES.find((g) => g.id === cloudPrefs.game)?.id;
      if (mode) setSelectedGameMode(mode);
      // A named hero already keeps its own look online
      if (!hasHero) {
        setSelectedCharacterId(cloudPrefs.hero);
        setSelectedColorway(cloudPrefs.colorway);
        setCustomColors(cloudPrefs.colors);
      }
      return;
    }
    if (cloudPrefs && cloudPrefs.at === meta.at) return;
    const timer = setTimeout(() => {
      const at = foreign ? Date.now() : prefsMeta().at || Date.now();
      setPrefsMeta(at, owner);
      void savePrefsCloud({ ...localPrefs(), at }).then((next) => {
        const saved = next?.journey?.prefs;
        if (!next || !saved || prefsMeta().at !== at) return;
        setPrefsMeta(saved.at, owner);
        progressDocRef.current = next;
        setProgressDoc(next);
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [cloudPrefs, hasHero, isGamePlaying, prefsTick, walletSignedIn]);

  // The server may have been asleep or out of reach: keep trying quietly
  useEffect(() => {
    if (saveStatus !== 'offline' || isGamePlaying) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void handleRetrySync();
    }, 45_000);
    return () => clearInterval(timer);
  }, [handleRetrySync, isGamePlaying, saveStatus]);

  const shownSaveStatus: SaveSyncStatus = needsSync && saveStatus === 'saved' ? 'unsigned' : saveStatus;
  const onSaveBadge = () => void (shownSaveStatus === 'unsigned' ? handleSignCloudSave() : handleRetrySync());

  // Remind guests between games, once they have something to lose
  const hasProgress = hasMeaningfulGuestProgress(progressDoc);
  useEffect(() => {
    if (hasWallet || !hasProgress || activeTab === 'arena') {
      setReminderOpen(false);
      return;
    }
    if (Date.now() - readReminder().at < REMINDER_GAP_MS) return;
    const timer = setTimeout(() => setReminderOpen(true), 2500);
    return () => clearTimeout(timer);
  }, [activeTab, hasProgress, hasWallet]);

  const closeReminder = useCallback(() => {
    writeReminder({ at: Date.now() });
    setReminderOpen(false);
  }, []);

  // Swap the wallet window's vague failure screen for the actual reason
  useEffect(() => {
    const onError = (event: Event) => {
      const reason = (event as CustomEvent<string>).detail;
      setWalletError(reason);
      showToast(reason);
      setTimeout(() => void connectModalRef.current?.close(), 150);
    };
    window.addEventListener(WALLET_ERROR_EVENT, onError);
    return () => window.removeEventListener(WALLET_ERROR_EVENT, onError);
  }, [showToast]);

  const playLevel = useCallback((mode: GameModeId, level: LevelId | null) => {
    if (progressReady) {
      startLevel(mode, level ?? nextLevelFor(progressDocRef.current, mode));
      return;
    }
    setSelectedGameMode(mode);
    setPendingPlay({ mode, level });
    setActiveTab('arena');
  }, [progressReady, startLevel]);

  // The wallet window has done its job once an account is connected
  useEffect(() => {
    setWalletError(null);
    if (walletAccount) void connectModalRef.current?.close();
  }, [walletAccount]);

  // Start the waiting game once progress is in, or after a few seconds regardless
  useEffect(() => {
    if (!pendingPlay) return;
    if (activeTab !== 'arena' || pendingPlay.mode !== selectedGameMode) {
      setPendingPlay(null);
      return;
    }
    const start = () => {
      setPendingPlay(null);
      startLevel(pendingPlay.mode, pendingPlay.level ?? nextLevelFor(progressDocRef.current, pendingPlay.mode));
    };
    if (progressReady) {
      start();
      return;
    }
    const timer = setTimeout(start, 4000);
    return () => clearTimeout(timer);
  }, [activeTab, pendingPlay, progressReady, selectedGameMode, startLevel]);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_MODE_KEY) === selectedGameMode) return;
    localStorage.setItem(STORAGE_MODE_KEY, selectedGameMode);
    notePrefsChanged();
  }, [selectedGameMode]);

  // The link has been read; a refresh should not bring the challenge back
  useEffect(() => {
    if (/[?&](beat|tape)=/.test(window.location.search)) window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  }, []);

  const shareLink = useCallback(async (text: string, url: string, copied: string) => {
    try {
      if (navigator.share && isMobileDevice) await navigator.share({ title: 'Frosti', text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        showToast(copied);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) showToast('Could not copy the link. Try again.');
    }
  }, [isMobileDevice, showToast]);

  const shareChallenge = useCallback(async (mode: GameModeId, level: LevelId, score: number) => {
    const url = challengeUrl({ mode, level, score, name: playerName });
    await shareLink(`I scored ${score.toLocaleString()} in ${getGameModeSpec(mode).name}. Beat me!`, url, 'Challenge link copied. Send it to a friend.');
  }, [playerName, shareLink]);

  const shareTape = useCallback((code: string) => {
    void shareLink('I made this song by playing Frosti. Listen:', tapeUrl(code, playerName), 'Song link copied. Send it to a friend.');
  }, [playerName, shareLink]);

  const journeyApi = useMemo<JourneyApi>(
    () => ({ doc: progressDoc, hero: { characterId: activeHero, colorwayId: selectedColorway }, report: runReport, challenge, quickStart, finishRun, clearReport, upgrade, quickStartHandled, shareChallenge, tape, saveTape, shareTape, connectWallet: resultReminder && !hasWallet ? openWallets : null }),
    [activeHero, selectedColorway, challenge, clearReport, finishRun, hasWallet, openWallets, resultReminder, progressDoc, quickStart, quickStartHandled, runReport, saveTape, shareChallenge, shareTape, tape, upgrade]
  );
  const streak = currentStreak(readJourney(progressDoc.journey), getTodayUtcDateString());
  const upNext = { mode: selectedGameMode, level: nextLevelFor(progressDoc, selectedGameMode) };

  useEffect(() => {
    const onOnline = () => {
      void handleRetrySync();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [handleRetrySync]);

  const applyHero = useCallback((hero: YetiObject) => {
    const characterId = hero.characterId || 'lofi_yeti';
    setYeti(hero);
    setSelectedCharacterId(characterId);
    setSelectedColorway(hero.colorway);
    setCustomColors(hero.customColors);
    localStorage.setItem(STORAGE_ADDR_KEY, hero.ownerAddress);
    localStorage.setItem(STORAGE_CHAR_KEY, characterId);
    localStorage.setItem(STORAGE_COLOR_KEY, hero.colorway);
    if (hero.customColors) localStorage.setItem(STORAGE_CUSTOM_COLORS_KEY, JSON.stringify(hero.customColors));
    else localStorage.removeItem(STORAGE_CUSTOM_COLORS_KEY);
  }, []);

  // Connecting a wallet loads its on-chain profile, hero and saved progress
  useEffect(() => {
    const walletAddress = walletConnection.account?.address;
    if (reconnecting) return;
    let cancelled = false;
    const openDeviceSave = async () => {
      const player = await startDeviceSession();
      if (cancelled) return;
      if (player) setProgressDoc(player);
      setSaveStatus(player ? 'saved' : 'offline');
    };
    if (!walletAddress) {
      const previous = bootstrappedWalletRef.current;
      bootstrappedWalletRef.current = null;
      setWalletInfo(null);
      setReadyWallet(null);
      clearWalletSession();
      setWalletSignedIn(false);
      setSaveStatus('saving');
      setProgressDoc(loadGuestProgress() || createDefaultPlayerProgress('guest'));
      if (previous) {
        signOut();
        // The hero belongs to the wallet that just left
        localStorage.removeItem(STORAGE_ADDR_KEY);
        setYeti(null);
      }
      void openDeviceSave().then(() => {
        if (!cancelled) setReadyWallet('device');
      });
      return () => { cancelled = true; };
    }
    if (getSessionWallet() !== walletAddress.toLowerCase()) {
      clearWalletSession();
      setWalletSignedIn(false);
      setSaveStatus('saving');
    }
    setProfileLoading(true);
    const restoring = restoreSession(walletAddress).then(async (player) => {
      if (cancelled) return;
      if (player) {
        setProgressDoc(player);
        setWalletSignedIn(true);
        setSaveStatus('saved');
      } else {
        // Not signed yet: keep saving to this browser's online save
        await openDeviceSave();
        if (cancelled) return;
      }
      setReadyWallet(walletAddress);
    });
    loadWalletProfile(walletAddress)
      .then(({ info, yeti: hero, source }) => {
        if (cancelled) return;
        bootstrappedWalletRef.current = walletAddress;
        setWalletInfo(info);
        if (hero) {
          applyHero(hero);
          showToast(source === 'chain' ? `${hero.name} loaded from Sui` : `Welcome back, ${hero.name}`);
        } else {
          setYeti(null);
          showToast(info.rpcOnline ? 'Wallet connected. Create your hero to start a profile.' : 'Wallet connected, but Sui is not responding.');
        }
      })
      .catch((error) => {
        if (!cancelled) showToast(error instanceof Error ? error.message : 'Could not load this profile. Try again.');
      })
      .finally(async () => {
        await restoring;
        if (cancelled) return;
        setProfileLoading(false);
      });
    return () => {
      cancelled = true;
      setProfileLoading(false);
    };
  }, [applyHero, reconnecting, showToast, walletConnection.account?.address]);

  const launchArena = useCallback(
    (mode: 'launcher' | 'choose_map' | 'tunnel', gameMode?: GameModeId) => {
      if (gameMode) setSelectedGameMode(gameMode);
      setAutoLaunchMode(mode);
      setActiveTab('arena');
    },
    []
  );

  useEffect(() => {
    window.scrollTo(0, 0);
    if (tabFromAddress() !== activeTab) window.history.pushState(null, '', window.location.pathname + PAGES[activeTab]);
  }, [activeTab]);

  useEffect(() => {
    const onBack = () => setActiveTab(tabFromAddress());
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  const openGames = useCallback(() => setActiveTab('games'), []);

  useEffect(() => {
    if (activeTab !== 'arena') {
      setIsGamePlaying(false);
    }
  }, [activeTab]);

  const hideMobileChrome = activeTab === 'arena' && isGamePlaying && isMobileDevice;
  // On a computer the game takes the whole window until the player leaves the level
  const theater = activeTab === 'arena' && isGamePlaying && !isMobileDevice;

  const persistBlockchainSnapshot = useCallback(
    async (targetYeti: YetiObject, interactiveWalletSign: boolean) => {
      const result = await anchorGameDataOnChain({
        yeti: targetYeti,
        walletAddress: walletConnection.account?.address,
        dAppKit: {
          signAndExecuteTransaction: (args) =>
            dAppKit.signAndExecuteTransaction(args) as Promise<Record<string, unknown>>,
          signPersonalMessage: (args) =>
            dAppKit.signPersonalMessage(args) as Promise<{ signature?: string; bytes?: string }>,
        },
        existingProfileObjectId:
          walletInfo?.profileObjects[0]?.objectId,
        interactiveWalletSign,
        packageId: walletInfo?.packageId,
      });

      const syncRes = await fetch('/api/yeti/evolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerAddress: targetYeti.ownerAddress,
          action: 'sync_blockchain',
          blockchain: result,
        }),
      });
      if (syncRes.ok) {
        const syncData = await syncRes.json();
        if (syncData.yeti) setYeti(syncData.yeti);
      }
      if (result.txDigest && walletConnection.account?.address) {
        const { info } = await loadWalletProfile(walletConnection.account.address);
        setWalletInfo(info);
      }
      return result;
    },
    [dAppKit, walletConnection.account?.address, walletInfo?.packageId, walletInfo?.profileObjects]
  );

  const handleChangeCharacter = useCallback(
    async (characterId: CharacterId) => {
      setSelectedCharacterId(characterId);
      localStorage.setItem(STORAGE_CHAR_KEY, characterId);
      notePrefsChanged();
      if (yeti) {
        try {
          const res = await fetch('/api/yeti/evolve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ownerAddress: yeti.ownerAddress,
              action: 'set_character',
              characterId,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.yeti) setYeti(data.yeti);
          }
        } catch {
          // Local preview remains responsive
        }
      }
    },
    [yeti]
  );

  const handleChangeColorway = useCallback(
    async (colorway: YetiColorId) => {
      setSelectedColorway(colorway);
      localStorage.setItem(STORAGE_COLOR_KEY, colorway);
      notePrefsChanged();
      if (yeti) {
        try {
          const res = await fetch('/api/yeti/evolve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ownerAddress: yeti.ownerAddress,
              action: 'set_colorway',
              colorway,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.yeti) setYeti(data.yeti);
          }
        } catch {
          // Local preview remains responsive
        }
      }
    },
    [yeti]
  );

  const handleChangeCustomColors = useCallback(
    async (colors?: CustomCharacterColors) => {
      setCustomColors(colors);
      if (colors) {
        localStorage.setItem(STORAGE_CUSTOM_COLORS_KEY, JSON.stringify(colors));
      } else {
        localStorage.removeItem(STORAGE_CUSTOM_COLORS_KEY);
      }
      notePrefsChanged();
      if (yeti) {
        try {
          const res = await fetch('/api/yeti/evolve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ownerAddress: yeti.ownerAddress,
              action: 'set_custom_colors',
              customColors: colors || {},
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.yeti) setYeti(data.yeti);
          }
        } catch {
          // Local preview remains responsive
        }
      }
    },
    [yeti]
  );

  const handleMintYeti = async (
    yetiName: string,
    authMethod: YetiObject['authMethod'],
    colorway: YetiColorId,
    characterId: CharacterId,
    outfitId: string,
    colors?: CustomCharacterColors
  ) => {
    const res = await fetch('/api/yeti/mint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerAddress: walletConnection.account?.address,
        yetiName,
        authMethod,
        colorway,
        characterId,
        outfit: outfitId,
        customColors: colors,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Mint failed');
    }
    applyHero(data.yeti);
    if (!walletInfo?.configured) {
      showToast(`${data.yeti.name} is ready to play`);
      void persistBlockchainSnapshot(data.yeti, false).catch(() => {});
      return;
    }
    try {
      const result = await persistBlockchainSnapshot(data.yeti, true);
      showToast(result.txDigest ? `${data.yeti.name} is now on Sui` : `${data.yeti.name} is ready to play`);
    } catch (error) {
      showToast(error instanceof Error ? `Saved here, not on Sui: ${error.message}` : 'Saved here, not on Sui yet.');
    }
  };

  const handleEvolve = async () => {
    if (!yeti) return;
    const res = await fetch('/api/yeti/evolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerAddress: yeti.ownerAddress,
        action: 'evolve',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Evolution failed');
    }
    setYeti(data.yeti);
    showToast(`${data.yeti.name} evolved to ${data.yeti.stage}!`);
  };

  const handleCosmeticAction = async (
    action: 'unlock_cosmetic' | 'equip_cosmetic',
    cosmeticId: string,
    slot: CosmeticSlot,
    gemCost: number
  ) => {
    if (!yeti) return;
    const res = await fetch('/api/yeti/evolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerAddress: yeti.ownerAddress,
        action,
        cosmeticId,
        slot,
        gemCost,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Cosmetic transaction failed');
    }
    setYeti(data.yeti);
    showToast(action === 'unlock_cosmetic' ? 'It’s yours. Looking good!' : 'Looking good!');
  };

  const handleClaimQuest = async (questId: string) => {
    if (!yeti) return;
    const res = await fetch('/api/yeti/evolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerAddress: yeti.ownerAddress,
        action: 'claim_quest',
        questId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Quest claim failed');
    }
    setYeti(data.yeti);
    showToast('Quest reward claimed!');
  };

  const handleSyncBlockchain = async () => {
    if (!yeti) return;
    try {
      const result = await persistBlockchainSnapshot(yeti, true);
      showToast(
        result.txDigest
          ? 'Your hero is saved on Sui.'
          : 'Your hero was backed up, but not written to Sui yet.'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Blockchain sync paused');
    }
  };

  const handleRecordRun = async (summary: RunSummary) => {
    const res = await fetch('/api/runs/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerAddress: yeti?.ownerAddress,
        playerName,
        characterId: yeti?.characterId || selectedCharacterId,
        score: summary.score,
        wellDrops: summary.wellDrops,
        frostGems: summary.frostGems,
        survivalSeconds: summary.survivalSeconds,
        mode: summary.mode,
        gameMode: migrateGameModeId(summary.gameMode),
        mapId: summary.mapId,
        hitsLanded: summary.hitsLanded,
        cratesSmashed: summary.cratesSmashed,
        tasksDone: summary.tasksDone,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      if (data.yeti) {
        setYeti(data.yeti);
        void persistBlockchainSnapshot(data.yeti, false).catch(() => {});
      }
      showToast(`Settled +${summary.wellDrops} Drops & anchored run hash`);
    }
  };

  const handleShareRun = async (summary: RunSummary) => {
    const modeLabel = getGameModeSpec(summary.gameMode).name;
    const text = `Scored ${summary.score} pts and gathered ${summary.wellDrops} Glacial Drops in ${modeLabel} on Frosti! (${playerName})`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Share card text copied to clipboard');
    } catch {
      showToast('Score ready to share: ' + summary.score + ' pts');
    }
  };

  return (
    <JourneyContext.Provider value={journeyApi}>
    <div
      className={`min-h-screen bg-[#081322] text-slate-100 flex flex-col ${
        hideMobileChrome ? 'overflow-hidden h-[100dvh]' : 'overflow-x-clip'
      }`}
    >
      {/* Top Bar: Mobile shows ONLY logo + compact Connect Wallet; Desktop keeps 3-zone header */}
      {!hideMobileChrome && !theater && (
        <header
          className={`z-30 transition-colors duration-200 ${
            activeTab === 'home'
              ? 'fixed top-0 inset-x-0 bg-[#164a7d]/92 backdrop-blur-md border-b-2 border-white/80'
              : 'sticky top-0 border-b border-slate-800/90 bg-[#0A1728]/92 backdrop-blur-md'
          }`}
        >
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 lg:gap-8 px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:py-3.5">
            {/* Zone 1: Pixel Forge 3D Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="title-3d-game-sm text-base min-[380px]:text-lg sm:text-2xl hover:text-sky-200 transition-colors whitespace-nowrap shrink-0 text-left py-1 min-h-[44px] md:min-h-0 flex items-center cursor-pointer"
            >
              Frosti
            </button>

            {/* Zone 2: Desktop-only single-line Navigation Links (mobile uses bottom tab bar) */}
            <nav className="hidden md:flex items-center gap-4 lg:gap-7 text-sm font-semibold tracking-wide">
              {(
                [
                  { key: 'games', label: 'Games' },
                  { key: 'yeti', label: 'Heroes' },
                  { key: 'docs', label: 'Guide' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    activeTab === item.key || (item.key === 'games' && activeTab === 'arena')
                      ? 'border-sky-400 text-white'
                      : activeTab === 'home'
                      ? 'border-transparent text-slate-200/90 hover:text-white hover:border-sky-400/60'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {/* Zone 3: Wallet (always visible; compact on mobile) + Desktop-only primary action */}
            <div className="flex items-center gap-2 shrink-0">
              {streak > 0 && (
                <span className="hidden items-center gap-1 text-sm font-bold tabular-nums text-orange-300 lg:inline-flex" title={`${streak} day streak`}>
                  <Flame className="h-4 w-4 fill-current" />
                  {streak}
                </span>
              )}
              <button
                type="button"
                onClick={() => (profile ? setActiveTab('yeti') : editProfile())}
                aria-label={profile ? `Your profile, ${profile.name}` : 'Make your profile'}
                title={profile?.name ?? 'Make your profile'}
                className="hidden min-h-[44px] items-center gap-2 rounded-xl border border-sky-300/50 bg-[#0d2140] py-1 pl-1 pr-1 text-sm font-bold text-white transition-colors hover:border-white md:inline-flex xl:pr-3 cursor-pointer"
              >
                <span className="block h-9 w-9 overflow-hidden rounded-lg" style={{ background: profileColor(profile?.color ?? 'sky') }}>
                  <HeroPortrait characterId={profile?.picture ?? toRosterCharacterId(activeHero)} />
                </span>
                <span className="hidden max-w-[9rem] truncate xl:block">{profile?.name ?? 'Add your name'}</span>
              </button>
              <div>
                {walletAccount ? (
                  <WalletMenu
                    address={walletAccount}
                    accounts={walletConnection.wallet?.accounts.map((a) => a.address) ?? []}
                    onSwitch={(address) => {
                      const account = walletConnection.wallet?.accounts.find((a) => a.address === address);
                      if (!account) return;
                      syncNextRef.current = true;
                      dAppKit.switchAccount({ account });
                    }}
                    onSync={needsSync ? () => void handleSignCloudSave() : undefined}
                    syncing={authBusy}
                    onSaveToSui={yeti && walletInfo?.configured ? () => void handleSyncBlockchain() : undefined}
                    onDisconnect={() => void dAppKit.disconnectWallet().catch(() => setWalletError('Your wallet did not disconnect. Try again.'))}
                  />
                ) : (
                  <button type="button" onClick={openWallets} className="inline-flex min-h-[44px] items-center rounded-xl border border-sky-300/50 bg-[#0d2140] px-4 text-sm font-bold text-white transition-colors hover:bg-sky-400 hover:text-slate-950 whitespace-nowrap cursor-pointer">
                    Connect wallet
                  </button>
                )}
              </div>
              {activeTab !== 'games' && activeTab !== 'arena' && (
                <button
                  type="button"
                  onClick={openGames}
                  className="hidden min-h-[44px] items-center whitespace-nowrap rounded-xl bg-sky-400 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-white lg:inline-flex cursor-pointer"
                >
                  Launch game
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {reminderOpen && (
        <WalletPrompt
          error={walletError}
          onAccept={() => {
            writeReminder({ at: Date.now() });
            openWallets();
          }}
          onDismiss={closeReminder}
        />
      )}

      {/* Full-Bleed Landing Page OR Contained App Views */}
      {activeTab === 'home' ? (
        <main className="flex-1">
          <LandingHero
            yeti={yeti}
            selectedCharacterId={activeHero}
            selectedColorway={selectedColorway}
            hasWallet={hasWallet}
            onPlayNow={openGames}
            onResume={() => playLevel(upNext.mode, null)}
            onAcceptChallenge={() => challenge && playLevel(challenge.mode, challenge.level)}
            upNext={upNext}
            onLaunchMode={(gm) => launchArena('choose_map', gm)}
            onOpenHeroes={() => setActiveTab('yeti')}
            onConnectWallet={openWallets}
            badges={ownedBadges}
            onEditProfile={editProfile}
          />
        </main>
      ) : (
        <main
          className={
            hideMobileChrome
              ? 'w-full flex-1 min-h-0 p-0 overflow-hidden flex flex-col'
              : theater
              ? 'flex w-full flex-1 flex-col justify-center p-3'
              : 'mx-auto w-full max-w-[1200px] flex-1 px-2.5 sm:px-6 py-2.5 sm:py-5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-5'
          }
        >
          <ScreenGuard key={`${activeTab}-${selectedGameMode}`}>
          <Suspense
            fallback={
              <div className="grid min-h-[50svh] flex-1 place-items-center" role="status" aria-label="Loading">
                <Loader2 className="h-10 w-10 animate-spin text-sky-400" />
              </div>
            }
          >
          {activeTab === 'games' && (
            <GamesHub
              doc={progressDoc}
              characterId={activeHero}
              colorwayId={selectedColorway}
              lastPlayed={selectedGameMode}
              onOpen={(mode) => launchArena('choose_map', mode)}
              onContinue={playLevel}
            />
          )}

          {activeTab === 'arena' && (
            <div className={hideMobileChrome ? 'flex-1 min-h-0 flex flex-col' : 'space-y-2.5 sm:space-y-3'}>
              {pendingPlay ? (
                <div className="grid min-h-[50svh] flex-1 place-items-center" role="status" aria-label="Loading your progress">
                  <Loader2 className="h-10 w-10 animate-spin text-sky-400" />
                </div>
              ) : selectedGameMode !== 'stickman_wrestling' && selectedGameMode !== 'stickman_brawl' ? (
                <Arcade2DStage
                  key={selectedGameMode}
                  mode={selectedGameMode}
                  yeti={yeti}
                  playerName={playerName}
                  selectedCharacterId={activeHero}
                  selectedColorway={selectedColorway}
                  customColors={yeti?.customColors || customColors}
                  autoLaunchMode={autoLaunchMode}
                  onAutoLaunchHandled={() => setAutoLaunchMode(null)}
                  onRecordRun={handleRecordRun}
                  onShareRun={handleShareRun}
                  onReturnHome={openGames}
                  onPlayingStateChange={setIsGamePlaying}
                  progressDoc={progressDoc}
                  saveStatus={shownSaveStatus}
                  onRetrySync={onSaveBadge}
                  onLevelComplete={handleLevelComplete}
                />
              ) : (
                <StickmanArcadeCanvas
                  yeti={yeti}
                  playerName={playerName}
                  selectedGameMode={selectedGameMode}
                  onChangeGameMode={setSelectedGameMode}
                  selectedCharacterId={activeHero}
                  selectedColorway={selectedColorway}
                  customColors={yeti?.customColors || customColors}
                  onChangeColorway={handleChangeColorway}
                  autoLaunchMode={autoLaunchMode}
                  onAutoLaunchHandled={() => setAutoLaunchMode(null)}
                  onMintPrompt={() => setActiveTab('yeti')}
                  onRecordRun={handleRecordRun}
                  onShareRun={handleShareRun}
                  onReturnHome={openGames}
                  onPlayingStateChange={setIsGamePlaying}
                  progressDoc={progressDoc}
                  saveStatus={shownSaveStatus}
                  onRetrySync={onSaveBadge}
                  onLevelComplete={handleLevelComplete}
                />
              )}
            </div>
          )}

          {activeTab === 'yeti' && (
            <div className="space-y-4 sm:space-y-6">
            <ProfilePanel
              doc={progressDoc}
              badges={ownedBadges}
              start={{ name: yeti?.name ?? '', picture: toRosterCharacterId(activeHero) }}
              editing={profileOpen}
              onEdit={editProfile}
              onSave={handleSaveProfile}
              onClose={closeProfile}
            />
            <BadgeShelf
              doc={progressDoc}
              owned={ownedBadges}
              failed={badges.failed}
              onReload={reloadBadges}
              walletAddress={walletConnection.account?.address}
              signedIn={walletSignedIn}
              authBusy={authBusy || profileLoading}
              onConnect={openWallets}
              onSignIn={() => void handleSignCloudSave()}
              onMint={handleMintBadge}
            />
            <MyYetiView
              yeti={yeti}
              selectedCharacterId={activeHero}
              onChangeCharacter={async (charId) => {
                await handleChangeCharacter(charId);
                void saveSelectedYetiCloud(charId).then((updated) => {
                  if (updated) setProgressDoc(updated);
                });
              }}
              selectedColorway={selectedColorway}
              onChangeColorway={handleChangeColorway}
              customColors={yeti?.customColors || customColors}
              onChangeCustomColors={handleChangeCustomColors}
              onChooseWeapon={chooseWeapon}
              walletAddress={walletConnection.account?.address}
              onConnectWallet={openWallets}
              onMintYeti={handleMintYeti}
              onEvolve={handleEvolve}
              onCosmeticAction={handleCosmeticAction}
              onClaimQuest={handleClaimQuest}
              onGoToArena={openGames}
              progressDoc={progressDoc}
              saveStatus={shownSaveStatus}
              walletSignedIn={walletSignedIn}
              authBusy={authBusy || profileLoading}
              onSignCloudSave={() => void handleSignCloudSave()}
              onRetrySync={onSaveBadge}
              onUnlockCharacter={async (charId, method) => {
                const res = await unlockCharacterCloud(progressDocRef.current, charId, method);
                if (res.ok && res.player) {
                  setProgressDoc(res.player);
                  showToast(`Unlocked ${charId.replace('_', ' ')}!`);
                }
                return { ok: res.ok, error: res.error };
              }}
            />
            </div>
          )}

          {activeTab === 'docs' && <DocsAndMoveView characterId={activeHero} />}
          </Suspense>
          </ScreenGuard>
        </main>
      )}

      <ConnectModal ref={connectModalRef} />

      {sharedTape && (
        <SharedTape
          {...sharedTape}
          onClose={closeSharedTape}
          onPlay={() => {
            const game = readTape(sharedTape.code)?.game;
            closeSharedTape();
            playLevel(PLAYABLE_GAME_MODES.find((g) => toProgressionGameKey(g.id) === game)?.id ?? selectedGameMode, null);
          }}
        />
      )}

      {/* Quiet Footer (hidden on mobile during gameplay) */}
      {!hideMobileChrome && !theater && (
        <footer className="border-t border-slate-800/80 py-5 px-6 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-5 text-center text-xs text-slate-500">
          Frosti · Fan-made, not affiliated with Sui or referenced projects.
        </footer>
      )}

      {/* Fixed Bottom Tab Bar on Mobile (hidden while in-game) */}
      {!hideMobileChrome && !theater && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-sky-400/20 bg-[#071324]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-3 items-center">
            {(
              [
                { key: 'games', label: 'Games', Icon: Gamepad2 },
                { key: 'yeti', label: 'Heroes', Icon: User },
                { key: 'docs', label: 'Guide', Icon: BookOpen },
              ] as const
            ).map(({ key, label, Icon }) => {
              const isActive = activeTab === key || (key === 'games' && activeTab === 'arena');
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    isActive ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="leading-none">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 left-4 right-4 md:left-auto md:right-5 z-50 rounded-xl border border-sky-500/40 bg-[#0D1C30] px-4 py-2.5 text-xs font-medium text-sky-200 shadow-lg text-center md:text-left"
        >
          {toast}
        </div>
      )}
    </div>
    </JourneyContext.Provider>
  );
}
