import { useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { ConnectButton } from '@mysten/dapp-kit-react/ui';
import { Transaction } from '@mysten/sui/transactions';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { BookOpen, Gamepad2, Home, Trophy, User } from 'lucide-react';
import type {
  CharacterId,
  CosmeticSlot,
  CustomCharacterColors,
  GameModeId,
  LeaderboardEntry,
  LevelCompletionMetrics,
  MapId,
  NavTab,
  PlayerProgressDoc,
  RunSummary,
  SaveSyncStatus,
  WellImpactState,
  YetiColorId,
  YetiObject,
} from './types';
import { LandingHero3D } from './components/LandingHero3D';
import { YetiArenaCanvas } from './components/YetiArenaCanvas';
import { SnowDrifterRacing3D } from './components/SnowDrifterRacing3D';
import { StickmanArcadeCanvas } from './components/StickmanArcadeCanvas';
import { FrostwellQuest3D } from './components/FrostwellQuest3D';
import { MyYetiView } from './components/MyYetiView';
import { LeaderboardWellView } from './components/LeaderboardWellView';
import { DocsAndMoveView } from './components/DocsAndMoveView';
import { useMobileViewportPrefs } from './components/MobilePlayGate';
import {
  authenticateWithSuiWallet,
  clearWalletSession,
  createDefaultPlayerProgress,
  flushPendingLevelSaves,
  getSessionWallet,
  loadGuestProgress,
  saveFrostwellProgress,
  saveSelectedYetiCloud,
  submitLevelComplete,
  unlockCharacterCloud,
} from './lib/progressionClient';
import { GAME_MODES, getGameModeSpec } from './data/gameCatalog';
import { migrateGameModeId } from './data/levelConfigs';
import {
  anchorGameDataOnChain,
  fetchSuiTestnetWalletInfo,
  PLAYER_PROFILE_PACKAGE_ID,
  type SuiTestnetWalletInfo,
} from './lib/blockchain';

const STORAGE_ADDR_KEY = 'yeti_flurry_owner_address';
const STORAGE_COLOR_KEY = 'yeti_flurry_colorway';
const STORAGE_CHAR_KEY = 'yeti_flurry_character';
const STORAGE_CUSTOM_COLORS_KEY = 'yeti_flurry_custom_colors';

export default function App() {
  const dAppKit = useDAppKit();
  const walletConnection = useWalletConnection();
  const { isMobileDevice } = useMobileViewportPrefs();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [isGamePlaying, setIsGamePlaying] = useState(false);
  const [autoLaunchMode, setAutoLaunchMode] = useState<'launcher' | 'choose_map' | 'tunnel' | null>(null);
  const [selectedGameMode, setSelectedGameMode] = useState<GameModeId>('frostwell_quest');
  const [selectedMapId, setSelectedMapId] = useState<MapId>('glacier_well');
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
  const [walletInfo, setWalletInfo] = useState<SuiTestnetWalletInfo | null>(null);
  const [progressDoc, setProgressDoc] = useState<PlayerProgressDoc>(
    () => loadGuestProgress() || createDefaultPlayerProgress('guest')
  );
  const [saveStatus, setSaveStatus] = useState<SaveSyncStatus>('guest');
  const [walletSignedIn, setWalletSignedIn] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [wellImpact, setWellImpact] = useState<WellImpactState>({
    totalDropsCollected: 2740,
    dropsPerWellMilestone: 1000,
    wellsFunded: 2,
    activeContributors: 148,
  });
  const [toast, setToast] = useState<string | null>(null);
  const bootstrappedWalletRef = useRef<string | null>(null);
  const progressDocRef = useRef(progressDoc);
  progressDocRef.current = progressDoc;
  const bootstrapPayloadRef = useRef({
    yeti,
    selectedCharacterId,
    selectedColorway,
    customColors,
  });
  bootstrapPayloadRef.current = {
    yeti,
    selectedCharacterId,
    selectedColorway,
    customColors,
  };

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
    try {
      const { player, mergedGuestCount } = await authenticateWithSuiWallet(addr, dAppKit);
      setProgressDoc(player);
      setWalletSignedIn(true);
      setSaveStatus('saved');
      if (mergedGuestCount > 0) {
        showToast(`Cloud save synced! Merged ${mergedGuestCount} guest level clears.`);
      } else {
        showToast('Signed in to cloud progression save.');
      }
    } catch (err) {
      setSaveStatus('guest');
      showToast(err instanceof Error ? err.message : 'Signature cancelled — playing in guest mode.');
    } finally {
      setAuthBusy(false);
    }
  }, [dAppKit, showToast, walletConnection.account?.address]);

  const handleRetrySync = useCallback(async () => {
    if (!walletSignedIn) {
      if (walletConnection.account?.address) {
        await handleSignCloudSave();
      }
      return;
    }
    setSaveStatus('saving');
    const latest = await flushPendingLevelSaves();
    if (latest) {
      setProgressDoc(latest);
      setSaveStatus('saved');
      showToast('Offline progress synced to cloud.');
    } else {
      setSaveStatus(navigator.onLine ? 'saved' : 'offline');
    }
  }, [handleSignCloudSave, showToast, walletConnection.account?.address, walletSignedIn]);

  const handleLevelComplete = useCallback(
    async (metrics: LevelCompletionMetrics): Promise<{ coinsEarned: number; unlockedNext: string | null }> => {
      setSaveStatus(walletSignedIn ? 'saving' : 'guest');
      const result = await submitLevelComplete(progressDocRef.current, {
        ...metrics,
        playerName: yeti?.name || 'Lofi Cub',
      });
      setProgressDoc(result.player);
      if (result.syncedToCloud) {
        setSaveStatus('saved');
      } else if (result.offlineQueued) {
        setSaveStatus('offline');
      } else {
        setSaveStatus(walletSignedIn ? 'idle' : 'guest');
      }
      if (result.newAchievements.length > 0) {
        showToast(`Achievement unlocked: ${result.newAchievements[0]}!`);
      }
      return { coinsEarned: result.coinsEarned, unlockedNext: result.unlockedNext };
    },
    [showToast, walletSignedIn, yeti?.name]
  );

  const handleSaveFrostwell = useCallback(
    async (
      frostwellState: import('./types').FrostwellSaveState,
      coinsDelta = 0
    ): Promise<void> => {
      setSaveStatus(walletSignedIn ? 'saving' : 'guest');
      const result = await saveFrostwellProgress(
        progressDocRef.current,
        frostwellState,
        coinsDelta
      );
      setProgressDoc(result.player);
      setSaveStatus(result.syncedToCloud ? 'saved' : walletSignedIn ? 'idle' : 'guest');
    },
    [walletSignedIn]
  );

  useEffect(() => {
    const onOnline = () => {
      if (getSessionWallet()) {
        void handleRetrySync();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [handleRetrySync]);

  useEffect(() => {
    const walletAddress = walletConnection.account?.address;
    if (!walletAddress) {
      bootstrappedWalletRef.current = null;
      setWalletInfo(null);
      clearWalletSession();
      setWalletSignedIn(false);
      setSaveStatus('guest');
      setProgressDoc(loadGuestProgress() || createDefaultPlayerProgress('guest'));
      return;
    }
    if (bootstrappedWalletRef.current === walletAddress) return;
    bootstrappedWalletRef.current = walletAddress;
    if (getSessionWallet() !== walletAddress.toLowerCase()) {
      clearWalletSession();
      setWalletSignedIn(false);
    }

    let cancelled = false;
    const bootstrapWallet = async () => {
      const info = await fetchSuiTestnetWalletInfo(walletAddress);
      if (cancelled) return;
      setWalletInfo(info);

      if (!PLAYER_PROFILE_PACKAGE_ID || info.profileObjects.length > 0) {
        return;
      }

      const {
        yeti: currentYeti,
        selectedCharacterId: currentCharId,
        selectedColorway: currentColorway,
        customColors: currentCustomColors,
      } = bootstrapPayloadRef.current;

      try {
        const walrus = await anchorGameDataOnChain({
          yeti: currentYeti || {
            objectId: '0xpending',
            ownerAddress: walletAddress,
            name: `Hero ${walletAddress.slice(0, 6)}`,
            authMethod: 'Sui Wallet',
            characterId: currentCharId,
            colorway: currentColorway,
            customColors: currentCustomColors,
            stage: 'Frost Cub',
            level: 1,
            xp: 0,
            frostGems: 40,
            wellDropsContributed: 0,
            highScore: 0,
            runsCompleted: 0,
            version: 1,
            mapsPlayed: ['glacier_well'],
            totalHits: 0,
            cratesSmashed: 0,
            tasksCompleted: 0,
            unlockedCosmetics: ['hat_goggles', 'scarf_lofi', 'outfit_hoodie', 'trail_powder'],
            equipped: {
              hat: 'hat_goggles',
              scarf: 'scarf_lofi',
              outfit: 'outfit_hoodie',
              trail: 'trail_powder',
            },
            claimedQuests: [],
            recentPtbs: [],
          },
          interactiveWalletSign: false,
        });
        if (cancelled) return;

        const transaction = new Transaction();
        transaction.moveCall({
          target: `${PLAYER_PROFILE_PACKAGE_ID}::player_profile::create_profile`,
          arguments: [
            transaction.pure.string(currentYeti?.name || `Hero ${walletAddress.slice(0, 6)}`),
            transaction.pure.string(currentCharId),
            transaction.pure.string(currentColorway),
            transaction.pure.string(JSON.stringify(currentCustomColors || {})),
            transaction.pure.string(currentYeti?.equipped.hat || 'hat_goggles'),
            transaction.pure.string(currentYeti?.equipped.scarf || 'scarf_lofi'),
            transaction.pure.string(currentYeti?.equipped.outfit || 'outfit_hoodie'),
            transaction.pure.string(currentYeti?.equipped.trail || 'trail_powder'),
            transaction.pure.string(walrus.walrusBlobId),
            transaction.pure.string(walrus.walrusUrl),
            transaction.object('0x6'),
          ],
        });
        const result = await dAppKit.signAndExecuteTransaction({ transaction });
        if (cancelled) return;
        if ('FailedTransaction' in result && result.FailedTransaction) {
          throw new Error(
            result.FailedTransaction.status?.error?.message || 'Profile transaction failed'
          );
        }
        const refreshed = await fetchSuiTestnetWalletInfo(walletAddress);
        if (cancelled) return;
        setWalletInfo(refreshed);
        showToast('On-chain PlayerProfile created on Sui & Walrus');
      } catch (error) {
        if (!cancelled) {
          showToast(error instanceof Error ? error.message : 'Could not initialize on-chain profile');
        }
      }
    };

    void bootstrapWallet();
    return () => {
      cancelled = true;
    };
  }, [dAppKit, showToast, walletConnection.account?.address]);

  const loadGlobalState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = await res.json();
        setLeaderboard(data.leaderboard || []);
        if (data.wellImpact) setWellImpact(data.wellImpact);
      }
    } catch {
      // Keep optimistic fallback
    }
  }, []);

  useEffect(() => {
    loadGlobalState();
    const savedAddress = localStorage.getItem(STORAGE_ADDR_KEY);
    if (savedAddress) {
      fetch(`/api/yeti/${encodeURIComponent(savedAddress)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.yeti) {
            setYeti(data.yeti);
            if (data.yeti.colorway) setSelectedColorway(data.yeti.colorway);
            if (data.yeti.characterId) setSelectedCharacterId(data.yeti.characterId);
            if (data.yeti.customColors) setCustomColors(data.yeti.customColors);
          }
        })
        .catch(() => {});
    }
  }, [loadGlobalState]);

  useEffect(() => {
    if (!wellImpact.blessingUntil || wellImpact.blessingUntil <= Date.now()) return;
    const msLeft = Math.max(200, wellImpact.blessingUntil - Date.now() + 250);
    const id = window.setTimeout(() => {
      loadGlobalState();
    }, msLeft);
    return () => clearTimeout(id);
  }, [wellImpact.blessingUntil, loadGlobalState]);

  const launchArena = useCallback(
    (mode: 'launcher' | 'choose_map' | 'tunnel', mapId?: MapId, gameMode?: GameModeId) => {
      if (mapId) setSelectedMapId(mapId);
      if (gameMode) setSelectedGameMode(gameMode);
      setAutoLaunchMode(mode);
      setActiveTab('arena');
    },
    []
  );

  useEffect(() => {
    if (activeTab !== 'arena') {
      setIsGamePlaying(false);
    }
  }, [activeTab]);

  const hideMobileChrome = activeTab === 'arena' && isGamePlaying && isMobileDevice;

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
          walletInfo?.profileObjects[0]?.objectId || targetYeti.blockchain?.profileObjectId,
        interactiveWalletSign,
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
      return result;
    },
    [dAppKit, walletConnection.account?.address, walletInfo?.profileObjects]
  );

  const handleChangeCharacter = useCallback(
    async (characterId: CharacterId) => {
      setSelectedCharacterId(characterId);
      localStorage.setItem(STORAGE_CHAR_KEY, characterId);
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
    localStorage.setItem(STORAGE_ADDR_KEY, data.yeti.ownerAddress);
    localStorage.setItem(STORAGE_CHAR_KEY, data.yeti.characterId || characterId);
    localStorage.setItem(STORAGE_COLOR_KEY, data.yeti.colorway || colorway);
    if (data.yeti.customColors) {
      localStorage.setItem(STORAGE_CUSTOM_COLORS_KEY, JSON.stringify(data.yeti.customColors));
    }
    setYeti(data.yeti);
    setSelectedCharacterId(data.yeti.characterId || characterId);
    setSelectedColorway(data.yeti.colorway);
    setCustomColors(data.yeti.customColors);
    showToast(`Minted ${data.yeti.name} on Sui & archived to Walrus`);
    loadGlobalState();
    void persistBlockchainSnapshot(data.yeti, false).catch(() => {});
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
    showToast(`Equipped ${slot} item & updated state root`);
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
    showToast('Quest reward claimed on Sui!');
  };

  const handleSyncBlockchain = async () => {
    if (!yeti) return;
    try {
      const result = await persistBlockchainSnapshot(yeti, true);
      if (walletConnection.account?.address) {
        void fetchSuiTestnetWalletInfo(walletConnection.account.address).then(setWalletInfo);
      }
      showToast(
        result.txDigest
          ? 'Profile synced on Sui Testnet & Walrus!'
          : result.walletSignature
          ? 'Signed state root & archived to Walrus!'
          : 'Player snapshot anchored on Walrus!'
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
        playerName: yeti ? yeti.name : 'Arctic Guest',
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
      if (data.wellImpact) setWellImpact(data.wellImpact);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      showToast(`Settled +${summary.wellDrops} Drops & anchored run hash`);
    }
  };

  const handleShareRun = async (summary: RunSummary) => {
    const name = yeti?.name || 'Lofi Cub';
    const modeLabel = getGameModeSpec(summary.gameMode).name;
    const text = `Scored ${summary.score} pts and gathered ${summary.wellDrops} Glacial Drops in ${modeLabel} on Yeti Flurry Rush! (${name})`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Share card text copied to clipboard');
    } catch {
      showToast('Score ready to share: ' + summary.score + ' pts');
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#081322] text-slate-100 flex flex-col overflow-x-hidden ${
        hideMobileChrome ? 'overflow-hidden h-[100dvh]' : ''
      }`}
    >
      {/* Top Bar: Mobile shows ONLY logo + compact Connect Wallet; Desktop keeps 3-zone header */}
      {!hideMobileChrome && (
        <header
          className={`z-30 transition-colors duration-200 ${
            activeTab === 'home'
              ? 'fixed top-0 inset-x-0 bg-[#061120]/85 md:bg-transparent md:bg-gradient-to-b md:from-[#061120]/75 md:via-[#061120]/30 md:to-transparent backdrop-blur-md md:backdrop-blur-[3px] border-b border-white/10'
              : 'sticky top-0 border-b border-slate-800/90 bg-[#0A1728]/92 backdrop-blur-md'
          }`}
        >
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 md:gap-8 px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:py-3.5">
            {/* Zone 1: Pixel Forge 3D Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="title-3d-game-sm text-base min-[380px]:text-lg sm:text-2xl hover:text-sky-200 transition-colors whitespace-nowrap shrink-0 text-left py-1 min-h-[44px] md:min-h-0 flex items-center cursor-pointer"
            >
              Yeti Flurry Rush
            </button>

            {/* Zone 2: Desktop-only single-line Navigation Links (mobile uses bottom tab bar) */}
            <nav className="hidden md:flex items-center gap-6 md:gap-7 text-sm font-semibold tracking-wide">
              {(
                [
                  { key: 'arena', label: 'Play Arena' },
                  { key: 'yeti', label: 'Characters & Chain' },
                  { key: 'leaderboard', label: 'Leaderboard' },
                  { key: 'docs', label: 'Game & Move' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    activeTab === item.key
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
            <div className="flex items-center gap-2 shrink-0 max-w-[52%] md:max-w-none">
              <div className="scale-[0.88] origin-right md:scale-100">
                <ConnectButton />
              </div>
              <button
                type="button"
                onClick={() =>
                  activeTab === 'home' ? launchArena('launcher') : setActiveTab('yeti')
                }
                className="hidden md:inline-flex rounded-lg bg-sky-500 px-4 py-2 text-xs font-bold tracking-wide text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.28)] hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {activeTab === 'home'
                  ? 'Launch Game'
                  : yeti
                  ? `${yeti.name} · Lv ${yeti.level}`
                  : 'Create Hero'}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Full-Bleed 3D Landing Page OR Contained App Views */}
      {activeTab === 'home' ? (
        <main className="flex-1">
          <LandingHero3D
            yeti={yeti}
            onLaunchGame={() => launchArena('launcher')}
            onLaunchMode={(gm) => launchArena('choose_map', undefined, gm)}
            onLaunchTunnel={(mapId) => launchArena('tunnel', mapId, 'shooting')}
            onOpenMyYeti={() => setActiveTab('yeti')}
          />
        </main>
      ) : (
        <main
          className={
            hideMobileChrome
              ? 'w-full flex-1 min-h-0 p-0 overflow-hidden flex flex-col'
              : 'mx-auto w-full max-w-[1200px] flex-1 px-2.5 sm:px-6 py-2.5 sm:py-5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-5'
          }
        >
          {activeTab === 'arena' && (
            <div className={hideMobileChrome ? 'flex-1 min-h-0 flex flex-col' : 'space-y-2.5 sm:space-y-3'}>
              {/* Game Picker: Snap-scroll strip on mobile, full ribbon on desktop; hidden during mobile gameplay */}
              {!hideMobileChrome && (
                <div className="flex items-center gap-1.5 rounded-xl arcade-hud px-2 py-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory">
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    aria-label="Back to Home"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white transition-colors whitespace-nowrap shrink-0 snap-start cursor-pointer"
                  >
                    <Home className="h-4 w-4 text-sky-400" />
                    <span className="hidden md:inline">Home</span>
                  </button>

                  {GAME_MODES.map((gm) => {
                    const isActive = selectedGameMode === gm.id;
                    const is2D = gm.dimension === '2D';
                    return (
                      <button
                        key={gm.id}
                        type="button"
                        onClick={() => {
                          setSelectedGameMode(gm.id);
                          setAutoLaunchMode('choose_map');
                        }}
                        className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-bold tracking-wide transition-all whitespace-nowrap shrink-0 snap-start cursor-pointer ${
                          isActive
                            ? is2D
                              ? 'bg-amber-400 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                              : 'bg-sky-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.35)]'
                            : is2D
                            ? 'border border-amber-500/25 bg-[#081527] text-amber-200/85 hover:border-amber-400 hover:text-amber-100'
                            : 'border border-sky-500/25 bg-[#081527] text-sky-100/85 hover:border-sky-400 hover:text-white'
                        }`}
                      >
                        {gm.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              {getGameModeSpec(selectedGameMode).dimension === '2D' ? (
                <StickmanArcadeCanvas
                  yeti={yeti}
                  playerName={yeti?.name || 'Lofi Cub'}
                  selectedGameMode={selectedGameMode}
                  onChangeGameMode={setSelectedGameMode}
                  selectedMapId={selectedMapId}
                  onChangeMapId={setSelectedMapId}
                  selectedCharacterId={yeti?.characterId || selectedCharacterId}
                  selectedColorway={selectedColorway}
                  customColors={yeti?.customColors || customColors}
                  onChangeColorway={handleChangeColorway}
                  autoLaunchMode={autoLaunchMode}
                  onAutoLaunchHandled={() => setAutoLaunchMode(null)}
                  onMintPrompt={() => setActiveTab('yeti')}
                  onRecordRun={handleRecordRun}
                  onShareRun={handleShareRun}
                  onReturnHome={() => setActiveTab('home')}
                  onPlayingStateChange={setIsGamePlaying}
                  progressDoc={progressDoc}
                  saveStatus={saveStatus}
                  onRetrySync={() => void handleRetrySync()}
                  onLevelComplete={handleLevelComplete}
                />
              ) : selectedGameMode === 'car_racing' ? (
                <SnowDrifterRacing3D
                  yeti={yeti}
                  playerName={yeti?.name || 'Lofi Cub'}
                  selectedGameMode={selectedGameMode}
                  onChangeGameMode={setSelectedGameMode}
                  selectedMapId={selectedMapId}
                  onChangeMapId={setSelectedMapId}
                  selectedCharacterId={yeti?.characterId || selectedCharacterId}
                  selectedColorway={selectedColorway}
                  customColors={yeti?.customColors || customColors}
                  onChangeColorway={handleChangeColorway}
                  autoLaunchMode={autoLaunchMode}
                  onAutoLaunchHandled={() => setAutoLaunchMode(null)}
                  onMintPrompt={() => setActiveTab('yeti')}
                  onRecordRun={handleRecordRun}
                  onShareRun={handleShareRun}
                  onReturnHome={() => setActiveTab('home')}
                  onPlayingStateChange={setIsGamePlaying}
                  progressDoc={progressDoc}
                  saveStatus={saveStatus}
                  onRetrySync={() => void handleRetrySync()}
                  onLevelComplete={handleLevelComplete}
                />
              ) : selectedGameMode === 'frostwell_quest' ? (
                <FrostwellQuest3D
                  yeti={yeti}
                  playerName={yeti?.name || 'Lofi Cub'}
                  selectedCharacterId={yeti?.characterId || selectedCharacterId}
                  selectedColorway={selectedColorway}
                  customColors={yeti?.customColors || customColors}
                  progressDoc={progressDoc}
                  saveStatus={saveStatus}
                  onSaveFrostwell={handleSaveFrostwell}
                  onRetrySync={() => void handleRetrySync()}
                  onReturnHome={() => setActiveTab('home')}
                  onOpenCharacters={() => setActiveTab('yeti')}
                  onPlayingStateChange={setIsGamePlaying}
                />
              ) : (
                <YetiArenaCanvas
                  yeti={yeti}
                  playerName={yeti?.name || 'Lofi Cub'}
                  selectedGameMode={selectedGameMode}
                  onChangeGameMode={setSelectedGameMode}
                  selectedMapId={selectedMapId}
                  onChangeMapId={setSelectedMapId}
                  selectedCharacterId={yeti?.characterId || selectedCharacterId}
                  selectedColorway={selectedColorway}
                  customColors={yeti?.customColors || customColors}
                  onChangeColorway={handleChangeColorway}
                  wellImpact={wellImpact}
                  onWellImpactUpdate={setWellImpact}
                  autoLaunchMode={autoLaunchMode}
                  onAutoLaunchHandled={() => setAutoLaunchMode(null)}
                  onMintPrompt={() => setActiveTab('yeti')}
                  onRecordRun={handleRecordRun}
                  onShareRun={handleShareRun}
                  onReturnHome={() => setActiveTab('home')}
                  onPlayingStateChange={setIsGamePlaying}
                  progressDoc={progressDoc}
                  saveStatus={saveStatus}
                  onRetrySync={() => void handleRetrySync()}
                  onLevelComplete={handleLevelComplete}
                />
              )}
            </div>
          )}

          {activeTab === 'yeti' && (
            <MyYetiView
              yeti={yeti}
              selectedCharacterId={yeti?.characterId || selectedCharacterId}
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
              walletAddress={walletConnection.account?.address}
              walletInfo={walletInfo}
              onMintYeti={handleMintYeti}
              onEvolve={handleEvolve}
              onCosmeticAction={handleCosmeticAction}
              onClaimQuest={handleClaimQuest}
              onSyncBlockchain={handleSyncBlockchain}
              onGoToArena={() => launchArena('launcher')}
              progressDoc={progressDoc}
              saveStatus={saveStatus}
              walletSignedIn={walletSignedIn}
              authBusy={authBusy}
              onSignCloudSave={() => void handleSignCloudSave()}
              onRetrySync={() => void handleRetrySync()}
              onUnlockCharacter={async (charId, method) => {
                const res = await unlockCharacterCloud(progressDocRef.current, charId, method);
                if (res.ok && res.player) {
                  setProgressDoc(res.player);
                  showToast(`Unlocked ${charId.replace('_', ' ')}!`);
                }
                return { ok: res.ok, error: res.error };
              }}
            />
          )}

          {activeTab === 'leaderboard' && (
            <LeaderboardWellView
              leaderboard={leaderboard}
              wellImpact={wellImpact}
            />
          )}

          {activeTab === 'docs' && <DocsAndMoveView />}
        </main>
      )}

      {/* Quiet Footer (hidden on mobile during gameplay) */}
      {!hideMobileChrome && (
        <footer className="border-t border-slate-800/80 py-5 px-6 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-5 text-center text-xs text-slate-500">
          Yeti Flurry Rush · Fan-made, not affiliated with Sui or referenced projects.
        </footer>
      )}

      {/* Fixed Bottom Tab Bar on Mobile (hidden while in-game) */}
      {!hideMobileChrome && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-sky-400/20 bg-[#071324]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-4 items-center">
            {(
              [
                { key: 'arena', label: 'Play', Icon: Gamepad2 },
                { key: 'yeti', label: 'Heroes', Icon: User },
                { key: 'leaderboard', label: 'Ranks', Icon: Trophy },
                { key: 'docs', label: 'Guide', Icon: BookOpen },
              ] as const
            ).map(({ key, label, Icon }) => {
              const isActive = activeTab === key;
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
  );
}
