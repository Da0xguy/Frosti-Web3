import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BookOpen,
  Compass,
  Flame,
  Hammer,
  Moon,
  Package,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type {
  CharacterId,
  CustomCharacterColors,
  FrostwellSaveState,
  PlayerProgressDoc,
  SaveSyncStatus,
  YetiColorId,
  YetiObject,
} from '../types';
import {
  ALL_FROSTWELL_QUESTS,
  FROSTWELL_AREAS,
  FROSTWELL_CAMPFIRES,
  FROSTWELL_CHESTS,
  FROSTWELL_DIALOGUES,
  FROSTWELL_ENEMY_SPAWNS,
  FROSTWELL_ITEMS,
  FROSTWELL_NPCS,
  FROSTWELL_PASS_CAIRNS,
  FROSTWELL_RECIPES,
  FROSTWELL_WORLD_ITEMS,
  createDefaultFrostwellSave,
  getFrostwellQuestDef,
  getHeroQuestAbility,
  type FrostwellAreaId,
  type FrostwellDialogueNode,
  type FrostwellNpcDef,
  type FrostwellWeather,
} from '../data/frostwellData';
import { buildFrostwellWorld, isPointOverStream, sampleFrostwellHeight } from '../three/frostwellWorld';
import { animateYetiWalk, buildYetiRig, type YetiRigParts } from '../three/yetiBuilder';
import { getCharacterMotionProfile, getCharacterStatMultipliers, getRosterCharacter } from '../data/characterRoster';
import { soundEngine } from '../lib/sound';
import { npcDebugStore } from '../lib/npcManager';
import { NpcDebugOverlay } from './NpcDebugOverlay';
import { MobileRotateOverlay, requestLandscapeOrientation, useMobileViewportPrefs } from './MobilePlayGate';
import { SaveStatusBadge } from './SaveStatusBadge';

export interface FrostwellQuest3DProps {
  yeti: YetiObject | null;
  playerName: string;
  selectedCharacterId?: CharacterId;
  selectedColorway: YetiColorId;
  customColors?: CustomCharacterColors;
  progressDoc: PlayerProgressDoc;
  saveStatus: SaveSyncStatus;
  onSaveFrostwell: (state: FrostwellSaveState, coinsDelta?: number) => Promise<void> | void;
  onRetrySync?: () => void;
  onReturnHome: () => void;
  onOpenCharacters: () => void;
  onPlayingStateChange?: (playing: boolean) => void;
}

interface PromptState {
  label: string;
  keyLabel: string;
  kind: 'npc' | 'campfire' | 'item' | 'chest' | 'bridge' | 'bench' | 'kettle' | 'fish' | 'brazier' | 'crate' | 'ice_wall' | 'beacon' | 'cairn';
  targetId: string;
}

interface EnemyRuntime {
  id: string;
  kind: 'wolf' | 'golem' | 'guard' | 'boss_guardian';
  name: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  patrolX: number;
  patrolZ: number;
  hp: number;
  maxHp: number;
  damage: number;
  alive: boolean;
  state: 'patrol' | 'chase' | 'windup' | 'attack' | 'stunned';
  stateTimer: number;
  attackCd: number;
  phase: 1 | 2 | 3;
  hitFlash: number;
  mesh: THREE.Group;
  ringTelegraph?: THREE.Mesh;
}

interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  coins: number;
  areaId: FrostwellAreaId;
  areaName: string;
  dayTime: number;
  weather: FrostwellWeather;
  torchLit: boolean;
  abilityReadyPct: number;
  abilityName: string;
  abilityShort: string;
  objectiveText: string;
  objectiveQuestTitle: string;
  prompt: PromptState | null;
  bossHpPct: number | null;
  bossName: string;
  bossPhase: number;
  trialTimeLeft: number | null;
  fps: number;
  activeNpcs: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  speechBubbles: Array<{ id: string; text: string; sx: number; sy: number }>;
  worldMarkers: Array<{ id: string; glyph: '!' | '?' | '◆'; color: string; sx: number; sy: number }>;
}

function NpcPortraitSvg({ npc }: { npc: FrostwellNpcDef }) {
  return (
    <svg viewBox="0 0 80 80" className="h-16 w-16 shrink-0 rounded-xl border border-slate-600/80 bg-[#0b192c] shadow-inner">
      <defs>
        <radialGradient id={`pg_${npc.id}`} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor={npc.portraitHue} stopOpacity="0.45" />
          <stop offset="100%" stopColor="#091424" />
        </radialGradient>
      </defs>
      <rect width="80" height="80" fill={`url(#pg_${npc.id})`} />
      {/* Shoulders */}
      <path d="M12 80 C16 58, 64 58, 68 80 Z" fill={npc.portraitAccent} opacity="0.88" />
      <path d="M22 64 Q40 72 58 64" stroke="#0f172a" strokeWidth="3" fill="none" opacity="0.45" />
      {/* Head */}
      <circle cx="40" cy="39" r="20" fill="#e6f0fa" stroke="#0f172a" strokeWidth="2.5" />
      <ellipse cx="40" cy="43" rx="13" ry="10" fill="#c7d8ea" />
      {/* Eyes */}
      <circle cx="34" cy="39" r="2.6" fill="#0f172a" />
      <circle cx="46" cy="39" r="2.6" fill="#0f172a" />
      <circle cx="34.9" cy="38.2" r="0.9" fill="#ffffff" />
      <circle cx="46.9" cy="38.2" r="0.9" fill="#ffffff" />
      {/* Smile */}
      <path d="M35 46 Q40 50 45 46" stroke="#0f172a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {/* Hat/crown accent */}
      {npc.portraitHat === 'hat_crown' && (
        <path d="M24 23 L29 11 L35 19 L40 8 L45 19 L51 11 L56 23 Z" fill="#facc15" stroke="#0f172a" strokeWidth="2" />
      )}
      {npc.portraitHat === 'hat_beanie' && (
        <path d="M21 29 C22 12, 58 12, 59 29 Z" fill={npc.portraitHue} stroke="#0f172a" strokeWidth="2" />
      )}
      {npc.portraitHat === 'hat_goggles' && (
        <>
          <rect x="26" y="23" width="12" height="8" rx="3" fill="#38bdf8" stroke="#0f172a" strokeWidth="2" />
          <rect x="42" y="23" width="12" height="8" rx="3" fill="#38bdf8" stroke="#0f172a" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

export const FrostwellQuest3D: React.FC<FrostwellQuest3DProps> = ({
  yeti,
  playerName,
  selectedCharacterId,
  selectedColorway,
  customColors,
  progressDoc,
  saveStatus,
  onSaveFrostwell,
  onRetrySync,
  onReturnHome,
  onOpenCharacters,
  onPlayingStateChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const { isMobileDevice, isPortrait, prefs, showTouchControls, updatePrefs } = useMobileViewportPrefs();

  const activeCharId = (selectedCharacterId || yeti?.characterId || 'lofi_yeti') as CharacterId;
  const activeHeroAbility = useMemo(() => getHeroQuestAbility(activeCharId), [activeCharId]);
  const rosterCfg = useMemo(() => getRosterCharacter(activeCharId), [activeCharId]);

  // Persistent adventure state mirrored in ref for zero-allocation loop access
  const saveRef = useRef<FrostwellSaveState>(
    progressDoc.frostwellQuest ? structuredClone(progressDoc.frostwellQuest) : createDefaultFrostwellSave()
  );
  const [saveUiVersion, setSaveUiVersion] = useState(0);
  const bumpSaveUi = useCallback(() => setSaveUiVersion((v) => v + 1), []);

  // Overlays & UI drawers
  const [showIntro, setShowIntro] = useState(true);
  const [showQuestLog, setShowQuestLog] = useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [showRestMenu, setShowRestMenu] = useState<string | null>(null);
  const [quality, setQuality] = useState<'low' | 'medium' | 'high'>(isMobileDevice ? 'low' : 'medium');
  const [muted, setMuted] = useState(soundEngine.muted);
  const [toast, setToast] = useState<{ title: string; detail?: string; tone: 'gold' | 'cyan' | 'green' | 'rose' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const pushToast = useCallback(
    (title: string, detail?: string, tone: 'gold' | 'cyan' | 'green' | 'rose' = 'cyan') => {
      setToast({ title, detail, tone });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    []
  );

  // Branching Dialogue state + typewriter reveal
  const [activeDialogue, setActiveDialogue] = useState<FrostwellDialogueNode | null>(null);
  const [typedLen, setTypedLen] = useState(0);
  const dialogueText = useMemo(() => {
    if (!activeDialogue) return '';
    if (activeDialogue.memoryText && activeDialogue.speakerNpcId) {
      const mem = saveRef.current.npcMemory[activeDialogue.speakerNpcId] || [];
      if (mem.includes(activeDialogue.memoryText.flag)) return activeDialogue.memoryText.text;
    }
    return activeDialogue.text;
  }, [activeDialogue, saveUiVersion]);

  useEffect(() => {
    if (!activeDialogue) {
      setTypedLen(0);
      return;
    }
    setTypedLen(0);
    const id = window.setInterval(() => {
      setTypedLen((prev) => {
        if (prev >= dialogueText.length) {
          window.clearInterval(id);
          return prev;
        }
        return prev + 2;
      });
    }, 18);
    return () => window.clearInterval(id);
  }, [activeDialogue, dialogueText]);

  // HUD snapshot pushed from 3D loop at ~12Hz (zero React state churn per frame!)
  const [hud, setHud] = useState<HudSnapshot>({
    hp: saveRef.current.hp,
    maxHp: 100,
    stamina: saveRef.current.stamina,
    coins: progressDoc.coins,
    areaId: 'village',
    areaName: 'Frostwell Village',
    dayTime: saveRef.current.dayTime,
    weather: saveRef.current.weather,
    torchLit: saveRef.current.torchLit,
    abilityReadyPct: 1,
    abilityName: activeHeroAbility.name,
    abilityShort: activeHeroAbility.shortTag,
    objectiveText: 'Talk to Elder Oren by the Great Hall',
    objectiveQuestTitle: 'Embers of Frostwell',
    prompt: null,
    bossHpPct: null,
    bossName: 'Frost Guardian',
    bossPhase: 1,
    trialTimeLeft: null,
    fps: 60,
    activeNpcs: 0,
    playerX: 0,
    playerZ: 6.5,
    playerYaw: 0,
    speechBubbles: [],
    worldMarkers: [],
  });

  // Live refs for input & callbacks
  const keysRef = useRef<Record<string, boolean>>({});
  const joystickRef = useRef<{ dx: number; dz: number }>({ dx: 0, dz: 0 });
  const touchPadOriginRef = useRef<{ x: number; y: number } | null>(null);
  const tapMoveTargetRef = useRef<{ x: number; z: number } | null>(null);
  const zoomDistRef = useRef(isMobileDevice ? 19 : 16.5);
  const actionTriggerRef = useRef<'interact' | 'attack' | 'ability' | 'torch' | null>(null);
  const qualityRef = useRef(quality);
  qualityRef.current = quality;
  const trialTimerRef = useRef<number | null>(null);
  const trialCairnsHitRef = useRef<Set<string>>(new Set());
  const pipFollowingRef = useRef<boolean>(false);
  const decoyRef = useRef<{ x: number; z: number; expires: number } | null>(null);
  const wardUntilRef = useRef(0);
  const activePromptRef = useRef<PromptState | null>(null);
  const coinsRef = useRef(progressDoc.coins);
  coinsRef.current = progressDoc.coins;
  const saveCbRef = useRef(onSaveFrostwell);
  saveCbRef.current = onSaveFrostwell;
  const pushToastRef = useRef(pushToast);
  pushToastRef.current = pushToast;

  useEffect(() => {
    onPlayingStateChange?.(!showIntro);
  }, [showIntro, onPlayingStateChange]);

  const persistSave = useCallback(
    (coinsDelta = 0) => {
      saveRef.current.updatedAt = new Date().toISOString();
      bumpSaveUi();
      void saveCbRef.current(structuredClone(saveRef.current), coinsDelta);
    },
    [bumpSaveUi]
  );

  // Quest progression helpers
  const completeObjectiveStep = useCallback(
    (questId: string, objKey: string, inc = 1) => {
      const sv = saveRef.current;
      const qDef = getFrostwellQuestDef(questId);
      const qEntry = sv.quests[questId];
      if (!qDef || !qEntry || (qEntry.status !== 'active' && qEntry.status !== 'available')) return;
      if (qEntry.status === 'available') qEntry.status = 'active';
      const obj = qDef.objectives.find((o) => o.key === objKey);
      if (!obj) return;
      qEntry.counts[objKey] = Math.min(obj.target, (qEntry.counts[objKey] || 0) + inc);
      const allDone = qDef.objectives.every((o) => (qEntry.counts[o.key] || 0) >= o.target);
      if (allDone) {
        qEntry.status = 'ready';
        pushToast('Objective Complete!', `Return to ${FROSTWELL_NPCS.find((n) => n.id === qDef.turnInNpcId)?.name || 'Elder Oren'}`, 'gold');
        soundEngine.playPickup('power');
      } else {
        pushToast(obj.label, `${qEntry.counts[objKey]} / ${obj.target}`, 'cyan');
      }
      persistSave(0);
    },
    [persistSave, pushToast]
  );

  const turnInQuest = useCallback(
    (questId: string) => {
      const sv = saveRef.current;
      const qDef = getFrostwellQuestDef(questId);
      const qEntry = sv.quests[questId];
      if (!qDef || !qEntry || qEntry.status === 'completed') return;
      qEntry.status = 'completed';
      qEntry.completedAt = new Date().toISOString();

      // Grant rewards
      for (const it of qDef.rewards.items || []) {
        sv.inventory[it.id] = (sv.inventory[it.id] || 0) + it.qty;
      }
      if (qDef.rewards.badge && !sv.badges.includes(qDef.rewards.badge)) {
        sv.badges.push(qDef.rewards.badge);
      }
      sv.coinsEarned += qDef.rewards.coins;

      // Unlock dependent quests
      for (const nextDef of ALL_FROSTWELL_QUESTS) {
        const nextEntry = sv.quests[nextDef.id];
        if (nextEntry?.status === 'locked') {
          const prereqsMet = nextDef.prerequisites.every((pid) => sv.quests[pid]?.status === 'completed');
          if (prereqsMet) nextEntry.status = 'available';
        }
      }

      soundEngine.playRoundEnd(true);
      pushToast(`Quest Completed: ${qDef.title}`, `+${qDef.rewards.coins} coins`, 'gold');
      persistSave(qDef.rewards.coins);
    },
    [persistSave, pushToast]
  );

  const useInventoryItem = useCallback(
    (itemId: string) => {
      const sv = saveRef.current;
      const def = FROSTWELL_ITEMS[itemId];
      if (!def) return;
      if (itemId === 'torch') {
        if ((sv.inventory.torch || 0) <= 0) {
          pushToast('No Torch Yet', 'Speak with Elder Oren or craft one at the bench.', 'rose');
          return;
        }
        sv.torchLit = !sv.torchLit;
        soundEngine.playPickup('drop');
        pushToast(sv.torchLit ? 'Ember Torch Lit' : 'Ember Torch Dimmed', 'Lights Crystal Hollow & night paths.', 'gold');
        persistSave(0);
        return;
      }
      if (!def.usable || (sv.inventory[itemId] || 0) <= 0) return;
      sv.inventory[itemId] -= 1;
      if (def.healAmount) sv.hp = Math.min(100, sv.hp + def.healAmount);
      if (def.staminaAmount) sv.stamina = Math.min(100, sv.stamina + def.staminaAmount);
      soundEngine.playPickup('power');
      pushToast(`Used ${def.name}`, def.healAmount ? `+${def.healAmount} HP` : 'Refreshed!', 'green');
      persistSave(0);
    },
    [persistSave, pushToast]
  );

  const craftRecipe = useCallback(
    (recipeId: string) => {
      const sv = saveRef.current;
      const rec = FROSTWELL_RECIPES.find((r) => r.id === recipeId);
      if (!rec) return;
      const canCraft = rec.ingredients.every((ing) => (sv.inventory[ing.itemId] || 0) >= ing.qty);
      if (!canCraft) {
        pushToast('Missing Ingredients', rec.description, 'rose');
        return;
      }
      for (const ing of rec.ingredients) {
        sv.inventory[ing.itemId] = Math.max(0, (sv.inventory[ing.itemId] || 0) - ing.qty);
      }
      sv.inventory[rec.outputId] = (sv.inventory[rec.outputId] || 0) + rec.outputQty;
      soundEngine.playPickup('gem');
      pushToast(`Crafted ${rec.label}`, `Added x${rec.outputQty} to pack.`, 'green');
      if (rec.outputId === 'repair_kit') completeObjectiveStep('mq_03_bridge', 'repair_kit', 1);
      if (rec.outputId === 'broth') completeObjectiveStep('sq_02_stew', 'cook_broth', 1);
      persistSave(0);
    },
    [completeObjectiveStep, persistSave, pushToast]
  );

  const handleDialogueChoice = useCallback(
    (choice: FrostwellDialogueNode['choices'][number]) => {
      const sv = saveRef.current;
      const npcId = activeDialogue?.speakerNpcId;
      if (choice.memoryFlag && npcId) {
        const list = sv.npcMemory[npcId] || [];
        if (!list.includes(choice.memoryFlag)) list.push(choice.memoryFlag);
        sv.npcMemory[npcId] = list;
        if (choice.memoryFlag === 'pip_following') pipFollowingRef.current = true;
        if (choice.memoryFlag === 'started_trial') {
          trialTimerRef.current = 45;
          trialCairnsHitRef.current.clear();
          pushToast('Blizzard Sprint Started!', 'Touch all 4 Pass Cairns in 45s.', 'cyan');
        }
      }
      if (choice.giveItem) {
        sv.inventory[choice.giveItem.id] = (sv.inventory[choice.giveItem.id] || 0) + choice.giveItem.qty;
        pushToast(`Received ${FROSTWELL_ITEMS[choice.giveItem.id]?.name || choice.giveItem.id}`, `x${choice.giveItem.qty}`, 'gold');
      }
      if (choice.healPlayer) {
        sv.hp = 100;
        sv.stamina = 100;
      }
      if (choice.turnInQuestId) turnInQuest(choice.turnInQuestId);
      if (choice.acceptQuestId) {
        const qe = sv.quests[choice.acceptQuestId];
        if (qe && qe.status !== 'completed') {
          qe.status = 'active';
          pushToast(`New Quest: ${getFrostwellQuestDef(choice.acceptQuestId)?.title}`, undefined, 'cyan');
          soundEngine.playPickup('power');
        }
      }
      if (choice.nextNodeId && FROSTWELL_DIALOGUES[choice.nextNodeId]) {
        setActiveDialogue(FROSTWELL_DIALOGUES[choice.nextNodeId]);
        persistSave(0);
      } else {
        setActiveDialogue(null);
        persistSave(0);
      }
    },
    [activeDialogue, persistSave, pushToast, turnInQuest]
  );

  // Determine which dialogue node an NPC should open right now
  const openNpcDialogue = useCallback((npcId: string) => {
    const sv = saveRef.current;
    if (npcId === 'elder_oren') {
      if (sv.quests.mq_08_beacon?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.elder_beacon_done);
      if (sv.quests.mq_01_elder?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.elder_turnin_1);
      if (sv.quests.mq_01_elder?.status === 'available') return setActiveDialogue(FROSTWELL_DIALOGUES.elder_intro);
      if (sv.quests.sq_03_message?.status === 'available') return setActiveDialogue(FROSTWELL_DIALOGUES.elder_dispatch);
      return setActiveDialogue({
        id: 'elder_hint',
        speaker: 'Elder Oren',
        speakerNpcId: 'elder_oren',
        text: sv.beaconLit
          ? 'Look up at the summit beacon—Frostwell shines safely through the storm thanks to you!'
          : 'Check your Quest Log (Q) whenever you seek direction. Rest at any lit campfire to save and greet the morning.',
        choices: [{ label: 'Thank you, Elder.', tone: 'kind' }],
      });
    }
    if (npcId === 'mama_kora') {
      if (sv.quests.mq_04_lost_cub?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.kora_cub_saved);
      if (sv.quests.mq_02_firewood?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.kora_firewood);
      return setActiveDialogue({
        id: 'kora_chat',
        speaker: 'Kora',
        speakerNpcId: 'mama_kora',
        text: sv.cubRescued
          ? 'Pip is warm and safe by the hearth—you have our family’s eternal thanks!'
          : 'Whispering Pines lies west of the village. Watch out for frost wolves if you search there!',
        choices: [{ label: 'I will keep watch.', tone: 'kind' }],
      });
    }
    if (npcId === 'wright_borin') {
      if (sv.quests.mq_03_bridge?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.borin_turnin);
      if (sv.quests.mq_03_bridge?.status === 'available' || sv.quests.mq_03_bridge?.status === 'locked') {
        return setActiveDialogue(FROSTWELL_DIALOGUES.borin_bridge);
      }
      return setActiveDialogue({
        id: 'borin_chat',
        speaker: 'Borin',
        speakerNpcId: 'wright_borin',
        text: sv.bridgeRepaired
          ? 'Fine bridgework, eh? Head east across Mirror Lake to reach Crystal Hollow.'
          : 'Craft a Bridge Repair Kit at the workbench (2 Timber + 1 Rope) and bring it to the broken east bridge.',
        choices: [{ label: 'Got it, Borin.', tone: 'kind' }],
      });
    }
    if (npcId === 'fisher_taro') {
      if (sv.quests.sq_01_fish?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.taro_fish_done);
      if (sv.quests.sq_01_fish?.status === 'available' || sv.quests.sq_01_fish?.status === 'locked') {
        return setActiveDialogue(FROSTWELL_DIALOGUES.taro_fish_start);
      }
      return setActiveDialogue({
        id: 'taro_chat',
        speaker: 'Taro',
        speakerNpcId: 'fisher_taro',
        text: 'Try looking behind the village waterfall spray for an heirloom lantern!',
        choices: [{ label: 'Will do!', tone: 'curious' }],
      });
    }
    if (npcId === 'weaver_mila') {
      if (sv.quests.sq_02_stew?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.mila_stew_done);
      if (sv.quests.sq_02_stew?.status === 'available') return setActiveDialogue(FROSTWELL_DIALOGUES.mila_stew_start);
      return setActiveDialogue({
        id: 'mila_chat',
        speaker: 'Mila',
        speakerNpcId: 'weaver_mila',
        text: 'Warm banners keep spirits bright when blizzards sweep the valley.',
        choices: [{ label: 'They look wonderful.', tone: 'kind' }],
      });
    }
    if (npcId === 'herbalist_sanna') {
      if (sv.quests.sq_05_herbs?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.sanna_herbs_done);
      if (sv.quests.sq_05_herbs?.status === 'available') return setActiveDialogue(FROSTWELL_DIALOGUES.sanna_herbs_start);
      return setActiveDialogue({
        id: 'sanna_chat',
        speaker: 'Sanna',
        speakerNpcId: 'herbalist_sanna',
        text: 'Snowberries and Frostbloom restore warmth faster than standing by embers alone.',
        choices: [{ label: 'Good to know.', tone: 'kind' }],
      });
    }
    if (npcId === 'scout_bram') {
      if (sv.quests.sq_03_message?.status === 'active') {
        completeObjectiveStep('sq_03_message', 'deliver', 1);
        return setActiveDialogue(FROSTWELL_DIALOGUES.bram_dispatch);
      }
      if (sv.quests.sq_06_trial?.status === 'ready') return setActiveDialogue(FROSTWELL_DIALOGUES.bram_trial_done);
      if (sv.quests.sq_06_trial?.status !== 'completed') return setActiveDialogue(FROSTWELL_DIALOGUES.bram_trial);
      return setActiveDialogue({
        id: 'bram_chat',
        speaker: 'Scout Bram',
        speakerNpcId: 'scout_bram',
        text: 'Stay vigilant above the stairs—the Frost Guardian hits hard with telegraphed ice slams!',
        choices: [{ label: 'Thanks, Bram.', tone: 'bold' }],
      });
    }
    if (npcId === 'pip_cub' && !sv.cubRescued) {
      completeObjectiveStep('mq_04_lost_cub', 'find_pip', 1);
      return setActiveDialogue(FROSTWELL_DIALOGUES.pip_found);
    }
  }, [completeObjectiveStep]);

  // Keyboard shortcuts & click-to-move setup
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (k === 'e') actionTriggerRef.current = 'interact';
      else if (k === 'j') actionTriggerRef.current = 'attack';
      else if (k === ' ') actionTriggerRef.current = 'ability';
      else if (k === 't') actionTriggerRef.current = 'torch';
      else if (k === 'q') setShowQuestLog((v) => !v);
      else if (k === 'i' || k === 'b') setShowInventory((v) => !v);
      else if (k === '1') useInventoryItem('torch');
      else if (k === '2') useInventoryItem('broth');
      else if (k === '3') useInventoryItem('berries');
      else if (k === 'escape') {
        setActiveDialogue(null);
        setShowQuestLog(false);
        setShowInventory(false);
        setShowRestMenu(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [useInventoryItem]);

  // ---- Main Three.js World Loop ----
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: qualityRef.current !== 'low', powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.5 : 2));
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 540);
    renderer.shadowMap.enabled = qualityRef.current !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#2b4566', 0.008);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(44, (container.clientWidth || 960) / (container.clientHeight || 540), 0.5, 340);

    const world = buildFrostwellWorld(qualityRef.current);
    scene.add(world.root);

    // Sync initial saved visual toggles
    world.bridgeBrokenGroup.visible = !saveRef.current.bridgeRepaired;
    world.bridgeRepairedGroup.visible = saveRef.current.bridgeRepaired;
    world.caveGateMesh.visible = !saveRef.current.caveGateOpen;
    world.iceWallMesh.visible = !saveRef.current.brokenIceWalls.includes('ice_wall_cave');
    world.campfires.forEach((cf) => {
      const lit = saveRef.current.litCampfires.includes(cf.id);
      cf.flame.visible = lit;
      cf.light.intensity = lit ? 12 : 0;
    });
    for (const wi of FROSTWELL_WORLD_ITEMS) {
      const m = world.worldItemMeshes.get(wi.id);
      if (m) m.visible = !saveRef.current.collectedWorldItems.includes(wi.id);
    }
    for (const ch of FROSTWELL_CHESTS) {
      const cm = world.chestMeshes.get(ch.id);
      if (cm && saveRef.current.openedChests.includes(ch.id)) cm.lid.rotation.x = -1.25;
    }

    // Player Hero Rig
    const playerRig = buildYetiRig({
      characterId: activeCharId,
      colorwayId: selectedColorway,
      customColors,
      hatId: yeti?.equipped.hat || 'hat_none',
      scarfId: yeti?.equipped.scarf || 'scarf_none',
      outfitId: yeti?.equipped.outfit || 'outfit_hoodie',
      isPlayer: true,
      weapon: 'sword',
    });
    scene.add(playerRig.root);

    // Click-to-move destination ring
    const moveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 20),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    moveRing.rotation.x = -Math.PI / 2;
    moveRing.visible = false;
    scene.add(moveRing);

    // Ink Decoy visual (Ika ability)
    const decoyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#c084fc', transparent: true, opacity: 0.65 })
    );
    decoyMesh.visible = false;
    scene.add(decoyMesh);

    // Attack slash ring
    const slashRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 2.35, 22),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    slashRing.rotation.x = -Math.PI / 2;
    scene.add(slashRing);

    // Build Village & Outer NPC Rigs
    const npcRigs = new Map<string, { rig: YetiRigParts; x: number; z: number; def: FrostwellNpcDef }>();
    for (const def of FROSTWELL_NPCS) {
      const rig = buildYetiRig({
        characterId: def.characterId,
        colorwayId: def.colorwayId,
        hatId: def.portraitHat,
        scarfId: 'scarf_lofi',
        outfitId: 'outfit_hoodie',
        isPlayer: false,
      });
      rig.root.position.set(def.homeX, sampleFrostwellHeight(def.homeX, def.homeZ), def.homeZ);
      scene.add(rig.root);
      npcRigs.set(def.id, { rig, x: def.homeX, z: def.homeZ, def });
    }

    // Build Enemy & Boss Meshes
    const enemies: EnemyRuntime[] = [];
    for (const sp of FROSTWELL_ENEMY_SPAWNS) {
      if (sp.kind === 'boss_guardian' && saveRef.current.defeatedBosses.includes(sp.id)) continue;
      const g = new THREE.Group();
      const bodyCol =
        sp.kind === 'wolf' ? '#64748b' : sp.kind === 'golem' ? '#38bdf8' : sp.kind === 'guard' ? '#b91c1c' : '#1e3a8a';
      const eyeCol = sp.kind === 'boss_guardian' ? '#fb7185' : '#fde047';
      const scale = sp.kind === 'boss_guardian' ? 2.15 : sp.kind === 'golem' ? 1.35 : 0.95;
      const torso = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.85, 1),
        new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.45, metalness: 0.2 })
      );
      torso.scale.set(1, sp.kind === 'wolf' ? 0.72 : 1.25, sp.kind === 'wolf' ? 1.35 : 0.9);
      torso.position.y = sp.kind === 'wolf' ? 0.65 : 1.2;
      g.add(torso);
      const eyeGeo = new THREE.SphereGeometry(0.14, 6, 6);
      const eyeMat = new THREE.MeshBasicMaterial({ color: eyeCol });
      const eL = new THREE.Mesh(eyeGeo, eyeMat);
      eL.position.set(-0.28, sp.kind === 'wolf' ? 0.85 : 1.65, 0.72);
      const eR = new THREE.Mesh(eyeGeo, eyeMat);
      eR.position.set(0.28, sp.kind === 'wolf' ? 0.85 : 1.65, 0.72);
      g.add(eL, eR);
      if (sp.kind === 'boss_guardian') {
        const crown = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.75, 0),
          new THREE.MeshBasicMaterial({ color: '#67e8f9' })
        );
        crown.position.y = 2.75;
        g.add(crown);
      }
      let ringTelegraph: THREE.Mesh | undefined;
      if (sp.kind === 'boss_guardian' || sp.kind === 'golem') {
        ringTelegraph = new THREE.Mesh(
          new THREE.RingGeometry(0.4, sp.kind === 'boss_guardian' ? 4.8 : 2.6, 24),
          new THREE.MeshBasicMaterial({ color: '#fb7185', transparent: true, opacity: 0, side: THREE.DoubleSide })
        );
        ringTelegraph.rotation.x = -Math.PI / 2;
        ringTelegraph.position.y = 0.14;
        g.add(ringTelegraph);
      }
      g.scale.setScalar(scale);
      g.position.set(sp.x, sampleFrostwellHeight(sp.x, sp.z), sp.z);
      scene.add(g);
      enemies.push({
        id: sp.id,
        kind: sp.kind,
        name: sp.name,
        x: sp.x,
        z: sp.z,
        homeX: sp.x,
        homeZ: sp.z,
        patrolX: sp.patrolX ?? sp.x + 5,
        patrolZ: sp.patrolZ ?? sp.z,
        hp: sp.maxHp,
        maxHp: sp.maxHp,
        damage: sp.damage,
        alive: true,
        state: 'patrol',
        stateTimer: 0,
        attackCd: 1.5,
        phase: 1,
        hitFlash: 0,
        mesh: g,
        ringTelegraph,
      });
    }

    // Raycaster for click/tap-to-move
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    const onCanvasClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      groundPlane.constant = -sampleFrostwellHeight(px, pz);
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        tapMoveTargetRef.current = { x: hitPoint.x, z: hitPoint.z };
        moveRing.position.set(hitPoint.x, sampleFrostwellHeight(hitPoint.x, hitPoint.z) + 0.1, hitPoint.z);
        moveRing.visible = true;
      }
    };
    renderer.domElement.addEventListener('click', onCanvasClick);

    const onWheel = (e: WheelEvent) => {
      zoomDistRef.current = THREE.MathUtils.clamp(zoomDistRef.current + e.deltaY * 0.012, 9.5, 28);
    };
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Simulation state
    let px = saveRef.current.spawnX;
    let pz = saveRef.current.spawnZ;
    let pvx = 0;
    let pvz = 0;
    let pYaw = 0;
    let abilityCd = 0;
    let dashTimer = 0;
    let attackTimer = 0;
    let slashAlpha = 0;
    let thinIceTimer = 0;
    let hitInvuln = 0;
    let camLookX = px;
    let camLookZ = pz;
    let elapsed = 0;
    let hudTimer = 0;
    let fpsFrames = 0;
    let fpsAcc = 0;
    let curFps = 60;
    let currentArea: FrostwellAreaId = 'village';
    let lastTime = performance.now();
    let rafId = 0;
    let weatherTimer = 42;
    const _projVec = new THREE.Vector3();

    const getAreaAt = (x: number, z: number) => {
      let best = FROSTWELL_AREAS[0];
      let bestD = Infinity;
      for (const a of FROSTWELL_AREAS) {
        const d = Math.hypot(x - a.centerX, z - a.centerZ);
        if (d < bestD) {
          bestD = d;
          best = a;
        }
      }
      return best;
    };

    const resolveCollisions = (nx: number, nz: number, radius = 0.72) => {
      let x = THREE.MathUtils.clamp(nx, -68, 68);
      let z = THREE.MathUtils.clamp(nz, -112, 22);
      // Stream barrier unless repaired bridge is crossed
      if (isPointOverStream(x, z)) {
        const onBridge = saveRef.current.bridgeRepaired && z >= -8.2 && z <= 0.2;
        if (!onBridge) {
          const streamX = 22 + Math.sin(z * 0.09) * 1.6;
          x = x < streamX ? streamX - 3.55 : streamX + 3.55;
        }
      }
      for (const c of world.colliders) {
        if (c.kind === 'ice_wall' && c.id && saveRef.current.brokenIceWalls.includes(c.id)) continue;
        if (c.kind === 'cave_gate' && saveRef.current.caveGateOpen) continue;
        const dx = x - c.x;
        const dz = z - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.r + radius;
        if (d > 0.0001 && d < minD) {
          x = c.x + (dx / d) * minD;
          z = c.z + (dz / d) * minD;
        }
      }
      return { x, z };
    };

    const performAttack = () => {
      if (attackTimer > 0) return;
      attackTimer = 0.36;
      slashAlpha = 0.9;
      slashRing.position.set(px, sampleFrostwellHeight(px, pz) + 0.55, pz);
      soundEngine.playPunch(false);
      // Hit nearby enemies
      const dmg = Math.round(24 * getCharacterStatMultipliers(activeCharId).powerMult);
      for (const en of enemies) {
        if (!en.alive) continue;
        const d = Math.hypot(en.x - px, en.z - pz);
        if (d < 3.9) {
          en.hp -= dmg;
          en.hitFlash = 0.16;
          en.state = 'stunned';
          en.stateTimer = 0.22;
          soundEngine.playHit();
          if (en.hp <= 0) {
            en.alive = false;
            en.mesh.visible = false;
            if (en.kind === 'boss_guardian') {
              saveRef.current.defeatedBosses.push(en.id);
              saveRef.current.inventory.beacon_flint = 1;
              completeObjectiveStep('mq_07_guardian', 'defeat_boss', 1);
              saveRef.current.quests.mq_08_beacon.status = 'active';
              pushToastRef.current('Frost Guardian Defeated!', 'Beacon Flint acquired—light the Watchtower Beacon!', 'gold');
              persistSave(85);
            } else {
              pushToastRef.current(`${en.name} Defeated!`, '+20 coins', 'gold');
              persistSave(20);
            }
          }
        }
      }
      // Smash cracked ice wall with melee hits too (Walrus ability smashes instantly!)
      if (!saveRef.current.brokenIceWalls.includes('ice_wall_cave') && Math.hypot(px - 50, pz + 36.5) < 4.5) {
        saveRef.current.brokenIceWalls.push('ice_wall_cave');
        world.iceWallMesh.visible = false;
        soundEngine.playSlam();
        pushToastRef.current('Ice Wall Shattered!', 'Crystal Hollow vault passage opened.', 'cyan');
        persistSave(0);
      }
    };

    const performHeroAbility = () => {
      if (abilityCd > 0) return;
      abilityCd = activeHeroAbility.cooldownSec;
      const fx = activeHeroAbility.effect;
      soundEngine.playBoost();
      if (fx === 'flurry_dash' || fx === 'tidal_leap' || fx === 'bubble_float' || fx === 'water_surge') {
        dashTimer = 0.42;
        pvx = Math.sin(pYaw) * 19;
        pvz = Math.cos(pYaw) * 19;
        if (fx === 'water_surge') saveRef.current.stamina = Math.min(100, saveRef.current.stamina + 30);
        pushToastRef.current(activeHeroAbility.name, 'Swift burst across thin ice!', 'cyan');
      } else if (fx === 'ice_smash') {
        slashAlpha = 1.0;
        slashRing.position.set(px, sampleFrostwellHeight(px, pz) + 0.4, pz);
        soundEngine.playSlam();
        if (!saveRef.current.brokenIceWalls.includes('ice_wall_cave') && Math.hypot(px - 50, pz + 36.5) < 7.0) {
          saveRef.current.brokenIceWalls.push('ice_wall_cave');
          world.iceWallMesh.visible = false;
          pushToastRef.current('Tusk Smash!', 'Ice wall shattered wide open!', 'gold');
          persistSave(0);
        }
        for (const en of enemies) {
          if (en.alive && Math.hypot(en.x - px, en.z - pz) < 6.0) {
            en.hp -= 40;
            en.state = 'stunned';
            en.stateTimer = 1.3;
          }
        }
      } else if (fx === 'ink_decoy') {
        decoyRef.current = { x: px, z: pz, expires: elapsed + 5.5 };
        decoyMesh.position.set(px, sampleFrostwellHeight(px, pz) + 0.85, pz);
        decoyMesh.visible = true;
        pushToastRef.current('Ink Decoy Deployed!', 'Nearby guards are distracted.', 'cyan');
      } else if (fx === 'shell_ward') {
        wardUntilRef.current = elapsed + 4.5;
        pushToastRef.current('Shell Ward Active!', 'Shielded from frost attacks.', 'green');
      } else if (fx === 'pulse_scan') {
        pushToastRef.current('Pulse Scan', 'Highlighting nearby relics & stunning sentries.', 'green');
        for (const en of enemies) {
          if (en.alive && Math.hypot(en.x - px, en.z - pz) < 10.0) {
            en.state = 'stunned';
            en.stateTimer = 1.2;
          }
        }
      }
    };

    const performInteract = (prompt: PromptState | null) => {
      if (!prompt) return;
      const sv = saveRef.current;
      if (prompt.kind === 'npc') {
        openNpcDialogue(prompt.targetId);
      } else if (prompt.kind === 'campfire') {
        const cf = world.campfires.get(prompt.targetId);
        if (cf) {
          const wasLit = sv.litCampfires.includes(cf.id);
          if (!wasLit) {
            sv.litCampfires.push(cf.id);
            cf.flame.visible = true;
            cf.light.intensity = 12;
            soundEngine.playPickup('power');
            if (cf.id === 'cf_village_hearth') completeObjectiveStep('mq_01_elder', 'light_hearth', 1);
          }
          sv.lastCampfireId = cf.id;
          sv.spawnX = cf.x;
          sv.spawnZ = cf.z + 2.6;
          sv.hp = 100;
          sv.stamina = 100;
          persistSave(0);
          setShowRestMenu(cf.id);
          pushToastRef.current(`Checkpoint Saved · ${cf.name}`, 'Rest to skip to morning & restore warmth.', 'gold');
        }
      } else if (prompt.kind === 'item') {
        const wi = FROSTWELL_WORLD_ITEMS.find((i) => i.id === prompt.targetId);
        if (wi && !sv.collectedWorldItems.includes(wi.id)) {
          sv.collectedWorldItems.push(wi.id);
          sv.inventory[wi.itemId] = (sv.inventory[wi.itemId] || 0) + wi.qty;
          const m = world.worldItemMeshes.get(wi.id);
          if (m) m.visible = false;
          soundEngine.playPickup('gem');
          pushToastRef.current(`Picked up ${wi.label}`, `x${wi.qty}`, 'gold');
          if (wi.itemId === 'firewood') completeObjectiveStep('mq_02_firewood', 'firewood', wi.qty);
          if (wi.itemId === 'frostbloom') completeObjectiveStep('sq_05_herbs', 'frostbloom', wi.qty);
          if (wi.itemId === 'ancient_lantern') {
            completeObjectiveStep('sq_04_relic', 'lantern', 1);
            pushToastRef.current('Secret Discovered!', 'You found the Buried Lantern behind the waterfall!', 'gold');
            persistSave(50);
          } else {
            persistSave(0);
          }
        }
      } else if (prompt.kind === 'chest') {
        const ch = FROSTWELL_CHESTS.find((c) => c.id === prompt.targetId);
        if (ch && !sv.openedChests.includes(ch.id)) {
          if (ch.requiresPuzzle === 'cave_gate' && !sv.caveGateOpen) {
            pushToastRef.current('Vault Sealed', 'Light the 3 braziers in order and push the crate onto the plate.', 'rose');
            return;
          }
          sv.openedChests.push(ch.id);
          const cm = world.chestMeshes.get(ch.id);
          if (cm) cm.lid.rotation.x = -1.25;
          for (const l of ch.loot) sv.inventory[l.itemId] = (sv.inventory[l.itemId] || 0) + l.qty;
          soundEngine.playRoundEnd(true);
          pushToastRef.current(`Opened ${ch.label}`, `+${ch.coins} coins & loot!`, 'gold');
          persistSave(ch.coins);
        }
      } else if (prompt.kind === 'bridge') {
        if (!sv.bridgeRepaired) {
          if ((sv.inventory.repair_kit || 0) > 0) {
            sv.inventory.repair_kit -= 1;
            sv.bridgeRepaired = true;
            world.bridgeBrokenGroup.visible = false;
            world.bridgeRepairedGroup.visible = true;
            soundEngine.playRoundEnd(true);
            completeObjectiveStep('mq_03_bridge', 'fix_bridge', 1);
            pushToastRef.current('East Bridge Repaired!', 'Mirror Lake & Crystal Hollow are now open!', 'gold');
            persistSave(30);
          } else {
            pushToastRef.current('Need Bridge Repair Kit', 'Craft it at the workbench (2 Timber + 1 Rope).', 'rose');
          }
        }
      } else if (prompt.kind === 'bench' || prompt.kind === 'kettle') {
        setShowInventory(true);
      } else if (prompt.kind === 'fish') {
        sv.inventory.frost_fish = (sv.inventory.frost_fish || 0) + 1;
        soundEngine.playPickup('drop');
        pushToastRef.current('Caught Frost Char!', '+1 Frost Char added to pack.', 'cyan');
        completeObjectiveStep('sq_01_fish', 'fish', 1);
        persistSave(0);
      } else if (prompt.kind === 'brazier') {
        const br = world.braziers.find((b) => b.id === prompt.targetId);
        if (!br || sv.litBraziers.includes(br.id)) return;
        const expected = sv.litBraziers.length;
        if (br.orderIndex === expected) {
          sv.litBraziers.push(br.id);
          br.flame.visible = true;
          br.light.intensity = 10;
          soundEngine.playPickup('power');
          completeObjectiveStep('mq_06_ice_cave', 'braziers', 1);
          pushToastRef.current(`Brazier ${br.orderIndex + 1} Lit!`, `${sv.litBraziers.length} / 3`, 'gold');
          if (sv.litBraziers.length === 3 && sv.solvedPuzzles.includes('cave_plate')) {
            sv.caveGateOpen = true;
            world.caveGateMesh.visible = false;
            pushToastRef.current('Crystal Vault Opened!', 'Claim your treasure beyond the gate!', 'gold');
          }
          persistSave(0);
        } else {
          // Wrong sequence resets all braziers
          sv.litBraziers = [];
          world.braziers.forEach((b) => {
            b.flame.visible = false;
            b.light.intensity = 0;
          });
          soundEngine.playHit();
          pushToastRef.current('Wrong Order!', 'Try Cyan (West) → Gold (South) → Violet (East).', 'rose');
        }
      } else if (prompt.kind === 'crate') {
        // Push cave crate toward player facing direction onto pressure plate
        const pushX = Math.sin(pYaw) * 2.1;
        const pushZ = Math.cos(pYaw) * 2.1;
        world.crateMesh.position.x = THREE.MathUtils.clamp(world.crateMesh.position.x + pushX, 42, 60);
        world.crateMesh.position.z = THREE.MathUtils.clamp(world.crateMesh.position.z + pushZ, -58, -42);
        soundEngine.playLand(0.6, 'stone');
        const distPlate = Math.hypot(world.crateMesh.position.x - 56, world.crateMesh.position.z + 52);
        if (distPlate < 2.2 && !sv.solvedPuzzles.includes('cave_plate')) {
          world.crateMesh.position.set(56, 0.78, -52);
          sv.solvedPuzzles.push('cave_plate');
          completeObjectiveStep('mq_06_ice_cave', 'plate', 1);
          pushToastRef.current('Pressure Plate Activated!', 'An ancient mechanism rumbles inside the cave.', 'gold');
          if (sv.litBraziers.length === 3) {
            sv.caveGateOpen = true;
            world.caveGateMesh.visible = false;
            pushToastRef.current('Crystal Vault Opened!', undefined, 'gold');
          }
          persistSave(0);
        }
      } else if (prompt.kind === 'ice_wall') {
        performAttack();
      } else if (prompt.kind === 'beacon') {
        if ((sv.inventory.beacon_flint || 0) <= 0 && !sv.defeatedBosses.includes('boss_frost_guardian')) {
          pushToastRef.current('Need Beacon Flint', 'Defeat the Frost Guardian in the courtyard first!', 'rose');
          return;
        }
        sv.beaconLit = true;
        sv.weather = 'clear';
        world.beaconFlame.visible = true;
        soundEngine.playRoundEnd(true);
        completeObjectiveStep('mq_08_beacon', 'light_beacon', 1);
        turnInQuest('mq_08_beacon');
        pushToastRef.current('THE BEACON SHINES!', 'The eternal blizzard clears over Frostwell!', 'gold');
        persistSave(250);
      }
    };

    const tick = (nowMs: number) => {
      rafId = requestAnimationFrame(tick);
      const rawDt = (nowMs - lastTime) * 0.001;
      lastTime = nowMs;
      const dt = Math.min(rawDt, 0.05);
      elapsed += dt;
      fpsFrames += 1;
      fpsAcc += rawDt;
      if (fpsAcc >= 0.5) {
        curFps = Math.round(fpsFrames / fpsAcc);
        fpsFrames = 0;
        fpsAcc = 0;
      }

      const aiStartMs = performance.now();

      // Advance Day/Night gently (~4 min full cycle) & weather shift
      if (!activeDialogue && !showIntro) {
        saveRef.current.dayTime = (saveRef.current.dayTime + dt * 0.0042) % 1;
        if (!saveRef.current.beaconLit) {
          weatherTimer -= dt;
          if (weatherTimer <= 0) {
            weatherTimer = 38 + Math.random() * 25;
            const seq: FrostwellWeather[] = ['clear', 'snowfall', 'blizzard'];
            saveRef.current.weather = seq[Math.floor(Math.random() * seq.length)];
          }
        }
      }

      // Trial timer update (Blizzard Sprint side quest)
      if (trialTimerRef.current !== null && !activeDialogue) {
        trialTimerRef.current -= dt;
        for (const cn of FROSTWELL_PASS_CAIRNS) {
          const fl = world.cairnFlames.get(cn.id);
          if (fl) fl.visible = !trialCairnsHitRef.current.has(cn.id);
          if (!trialCairnsHitRef.current.has(cn.id) && Math.hypot(px - cn.x, pz - cn.z) < 2.6) {
            trialCairnsHitRef.current.add(cn.id);
            soundEngine.playPickup('gem');
            completeObjectiveStep('sq_06_trial', 'cairns', 1);
            if (trialCairnsHitRef.current.size >= FROSTWELL_PASS_CAIRNS.length) {
              trialTimerRef.current = null;
              pushToastRef.current('Blizzard Sprint Cleared!', 'Return to Scout Bram!', 'gold');
            }
          }
        }
        if (trialTimerRef.current !== null && trialTimerRef.current <= 0) {
          trialTimerRef.current = null;
          trialCairnsHitRef.current.clear();
          world.cairnFlames.forEach((f) => (f.visible = false));
          pushToastRef.current('Time Expired!', 'Speak with Scout Bram to retry.', 'rose');
        }
      }

      // Input handling (paused smoothly during dialogue)
      abilityCd = Math.max(0, abilityCd - dt);
      dashTimer = Math.max(0, dashTimer - dt);
      attackTimer = Math.max(0, attackTimer - dt);
      hitInvuln = Math.max(0, hitInvuln - dt);
      slashAlpha = Math.max(0, slashAlpha - dt * 3.6);
      (slashRing.material as THREE.MeshBasicMaterial).opacity = slashAlpha;

      const motionProf = getCharacterMotionProfile(activeCharId);
      const speedMult = getCharacterStatMultipliers(activeCharId).speedMult;
      const moveSpeed = 10.6 * speedMult;

      let ix = joystickRef.current.dx;
      let iz = joystickRef.current.dz;
      const k = keysRef.current;
      if (k['w'] || k['arrowup']) iz -= 1;
      if (k['s'] || k['arrowdown']) iz += 1;
      if (k['a'] || k['arrowleft']) ix -= 1;
      if (k['d'] || k['arrowright']) ix += 1;

      if (Math.hypot(ix, iz) > 0.08) {
        tapMoveTargetRef.current = null;
        moveRing.visible = false;
      } else if (tapMoveTargetRef.current) {
        const dx = tapMoveTargetRef.current.x - px;
        const dz = tapMoveTargetRef.current.z - pz;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.7) {
          tapMoveTargetRef.current = null;
          moveRing.visible = false;
        } else {
          ix = dx / dist;
          iz = dz / dist;
        }
      }

      if (!activeDialogue && !showIntro) {
        if (dashTimer > 0) {
          // retain burst momentum
        } else if (Math.hypot(ix, iz) > 0.05) {
          const mag = Math.hypot(ix, iz);
          const tx = (ix / mag) * moveSpeed;
          const tz = (iz / mag) * moveSpeed;
          const a = 1 - Math.exp(-12 * motionProf.accelMult * dt);
          pvx += (tx - pvx) * a;
          pvz += (tz - pvz) * a;
          const targetYaw = Math.atan2(tx, tz);
          let diff = targetYaw - pYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          pYaw += diff * (1 - Math.exp(-11 * motionProf.turnRateMult * dt));
        } else {
          const decel = Math.exp(-11 * motionProf.decelMult * dt);
          pvx *= decel;
          pvz *= decel;
        }

        const resolved = resolveCollisions(px + pvx * dt, pz + pvz * dt);
        px = resolved.x;
        pz = resolved.z;

        // Pending contextual action trigger
        if (actionTriggerRef.current) {
          const act = actionTriggerRef.current;
          actionTriggerRef.current = null;
          if (act === 'interact') performInteract(activePromptRef.current);
          else if (act === 'attack') performAttack();
          else if (act === 'ability') performHeroAbility();
          else if (act === 'torch') useInventoryItem('torch');
        }
      }

      // Thin-ice check on Mirror Lake
      let onThinIce = false;
      for (const tp of world.thinIcePatches) {
        const dx = (px - tp.x) / tp.rx;
        const dz = (pz - tp.z) / tp.rz;
        if (dx * dx + dz * dz < 1) {
          onThinIce = true;
          break;
        }
      }
      if (onThinIce && dashTimer <= 0 && activeHeroAbility.effect !== 'bubble_float') {
        thinIceTimer += dt;
        if (thinIceTimer > 0.72) {
          thinIceTimer = 0;
          saveRef.current.hp = Math.max(10, saveRef.current.hp - 12);
          pushToastRef.current('Thin Ice Cracked!', 'Dash across with Space / Hero Ability!', 'rose');
          soundEngine.playLand(0.85, 'ice');
          px = 34;
          pz = -6;
          pvx = 0;
          pvz = 0;
        }
      } else {
        thinIceTimer = Math.max(0, thinIceTimer - dt * 2);
      }

      // Area discovery check & quest triggers
      const area = getAreaAt(px, pz);
      if (area.id !== currentArea) {
        currentArea = area.id;
        if (!saveRef.current.discoveredAreas.includes(area.id)) {
          saveRef.current.discoveredAreas.push(area.id);
          pushToastRef.current(`Discovered: ${area.name}`, `${area.subtitle} (+${area.discoveryCoins} coins)`, 'cyan');
          persistSave(area.discoveryCoins);
        }
        if (area.id === 'frozen_lake') completeObjectiveStep('mq_05_thin_ice', 'reach_lake', 1);
        if (area.id === 'ice_cave') completeObjectiveStep('mq_05_thin_ice', 'reach_cave', 1);
      }

      // Update player rig & stride-synced footsteps
      const py = sampleFrostwellHeight(px, pz);
      playerRig.root.position.set(px, py, pz);
      playerRig.root.rotation.y = pYaw;
      const pSpeed = Math.hypot(pvx, pvz);
      animateYetiWalk(playerRig, {
        speed: pSpeed * 22,
        dt,
        elapsedTime: elapsed,
        dashing: dashTimer > 0,
        throwPulse: attackTimer > 0.15 ? 1 : 0,
        strideLength: 118 * motionProf.strideMult,
        onFootstep: (_side, sn) => {
          soundEngine.playFootstep(currentArea === 'frozen_lake' ? 'ice' : currentArea === 'ice_cave' ? 'stone' : 'snow', sn * 0.7);
        },
      });
      playerRig.shieldMesh.visible = elapsed < wardUntilRef.current;

      // Update world lighting, weather & torch
      const inDarkCave = currentArea === 'ice_cave' && Math.hypot(px - 50, pz + 48) < 17;
      world.torchLight.position.set(px, py + 2.2, pz);
      world.torchLight.intensity = saveRef.current.torchLit ? (inDarkCave ? 18 : 8) : inDarkCave ? 2.8 : 0;
      fog.color.set(inDarkCave ? '#0a1428' : area.fogHex);
      fog.density = inDarkCave ? 0.022 : saveRef.current.weather === 'blizzard' ? 0.022 : area.fogDensity;
      world.update(dt, elapsed, saveRef.current.dayTime, saveRef.current.weather, px, pz, inDarkCave, saveRef.current.beaconLit);

      // Update Decoy visibility
      if (decoyRef.current && elapsed > decoyRef.current.expires) {
        decoyRef.current = null;
        decoyMesh.visible = false;
      }

      // Update NPC daily schedules & Pip escort follow!
      const tod = saveRef.current.dayTime;
      const slot: 'morning' | 'noon' | 'evening' | 'night' =
        tod < 0.36 ? 'morning' : tod < 0.66 ? 'noon' : tod < 0.85 ? 'evening' : 'night';
      const speechBubbles: HudSnapshot['speechBubbles'] = [];
      const worldMarkers: HudSnapshot['worldMarkers'] = [];

      npcRigs.forEach((entry) => {
        if (entry.def.id === 'pip_cub' && pipFollowingRef.current && !saveRef.current.cubRescued) {
          const dx = px - entry.x;
          const dz = pz - entry.z;
          const d = Math.hypot(dx, dz);
          if (d > 2.4) {
            entry.x += (dx / d) * Math.min(d, 7.6 * dt);
            entry.z += (dz / d) * Math.min(d, 7.6 * dt);
            entry.rig.root.rotation.y = Math.atan2(dx, dz);
          }
          if (Math.hypot(entry.x + 10.5, entry.z + 2.5) < 4.5) {
            pipFollowingRef.current = false;
            saveRef.current.cubRescued = true;
            completeObjectiveStep('mq_04_lost_cub', 'return_pip', 1);
          }
        } else {
          const sched = entry.def.schedule[slot];
          const dx = sched.x - entry.x;
          const dz = sched.z - entry.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.35) {
            entry.x += (dx / d) * 2.1 * dt;
            entry.z += (dz / d) * 2.1 * dt;
            entry.rig.root.rotation.y = Math.atan2(dx, dz);
          } else if (Math.hypot(px - entry.x, pz - entry.z) < 5.5) {
            entry.rig.root.rotation.y = Math.atan2(px - entry.x, pz - entry.z);
          }
        }
        const ny = sampleFrostwellHeight(entry.x, entry.z);
        entry.rig.root.position.set(entry.x, ny, entry.z);
        animateYetiWalk(entry.rig, { speed: Math.hypot(px - entry.x, pz - entry.z) < 5 ? 0 : 12, dt, elapsedTime: elapsed + entry.x });

        // Project nearby speech bubble
        const distP = Math.hypot(px - entry.x, pz - entry.z);
        if (distP < 8.5 && !activeDialogue) {
          _projVec.set(entry.x, ny + 3.0, entry.z).project(camera);
          if (_projVec.z < 1) {
            speechBubbles.push({
              id: entry.def.id,
              text: entry.def.schedule[slot].line,
              sx: (_projVec.x * 0.5 + 0.5) * 100,
              sy: (-_projVec.y * 0.5 + 0.5) * 100,
            });
          }
        }

        // World Quest Giver Marker (! or ?)
        let glyph: '!' | '?' | null = null;
        for (const q of ALL_FROSTWELL_QUESTS) {
          const st = saveRef.current.quests[q.id]?.status;
          if (q.turnInNpcId === entry.def.id && st === 'ready') glyph = '?';
          else if (q.giverNpcId === entry.def.id && st === 'available' && !glyph) glyph = '!';
        }
        if (glyph) {
          _projVec.set(entry.x, ny + 3.4 + Math.sin(elapsed * 4) * 0.16, entry.z).project(camera);
          if (_projVec.z < 1) {
            worldMarkers.push({
              id: `m_${entry.def.id}`,
              glyph,
              color: glyph === '?' ? '#34d399' : '#facc15',
              sx: (_projVec.x * 0.5 + 0.5) * 100,
              sy: (-_projVec.y * 0.5 + 0.5) * 100,
            });
          }
        }
      });

      // Update Enemies & Multi-Phase Frost Guardian Boss
      let bossHpPct: number | null = null;
      let bossPhase = 1;
      let bossName = 'Frost Guardian';
      let activeAiCount = 0;

      for (const en of enemies) {
        if (!en.alive) continue;
        const targetX = decoyRef.current ? decoyRef.current.x : px;
        const targetZ = decoyRef.current ? decoyRef.current.z : pz;
        const dPlayer = Math.hypot(targetX - en.x, targetZ - en.z);
        en.attackCd = Math.max(0, en.attackCd - dt);
        en.hitFlash = Math.max(0, en.hitFlash - dt);

        if (en.kind === 'boss_guardian' && Math.hypot(px - en.x, pz - en.z) < 22) {
          bossHpPct = Math.max(0, Math.round((en.hp / en.maxHp) * 100));
          en.phase = en.hp / en.maxHp > 0.66 ? 1 : en.hp / en.maxHp > 0.33 ? 2 : 3;
          bossPhase = en.phase;
          bossName = en.name;
        }

        if (en.state === 'stunned') {
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) en.state = 'chase';
        } else if (dPlayer < (en.kind === 'boss_guardian' ? 18 : 11.5)) {
          activeAiCount += 1;
          if (en.state === 'windup') {
            en.stateTimer -= dt;
            if (en.ringTelegraph) (en.ringTelegraph.material as THREE.MeshBasicMaterial).opacity = 0.68;
            if (en.stateTimer <= 0) {
              en.state = 'chase';
              en.attackCd = en.kind === 'boss_guardian' ? Math.max(1.2, 2.5 - en.phase * 0.35) : 1.7;
              if (en.ringTelegraph) (en.ringTelegraph.material as THREE.MeshBasicMaterial).opacity = 0;
              const hitRad = en.kind === 'boss_guardian' ? 5.2 : 2.8;
              if (hitInvuln <= 0 && !decoyRef.current && Math.hypot(px - en.x, pz - en.z) < hitRad) {
                const taken = elapsed < wardUntilRef.current ? Math.round(en.damage * 0.35) : en.damage;
                saveRef.current.hp = Math.max(0, saveRef.current.hp - taken);
                hitInvuln = 0.85;
                soundEngine.playHit();
                if (saveRef.current.hp <= 0) {
                  // Respawn at last saved campfire
                  saveRef.current.hp = 100;
                  px = saveRef.current.spawnX;
                  pz = saveRef.current.spawnZ;
                  pvx = 0;
                  pvz = 0;
                  pushToastRef.current('Restored at Campfire', 'Recovered safely at your last checkpoint.', 'cyan');
                }
              }
            }
          } else if (dPlayer < (en.kind === 'boss_guardian' ? 4.8 : 2.4) && en.attackCd <= 0) {
            en.state = 'windup';
            en.stateTimer = en.kind === 'boss_guardian' ? 0.65 : 0.45;
          } else {
            const spd = en.kind === 'wolf' ? 5.1 : en.kind === 'boss_guardian' ? 3.4 + en.phase * 0.55 : 3.2;
            en.x += ((targetX - en.x) / (dPlayer || 1)) * spd * dt;
            en.z += ((targetZ - en.z) / (dPlayer || 1)) * spd * dt;
            en.mesh.rotation.y = Math.atan2(targetX - en.x, targetZ - en.z);
          }
        } else {
          // Gentle patrol
          const tpx = Math.sin(elapsed * 0.45 + en.homeX) > 0 ? en.patrolX : en.homeX;
          const tpz = Math.sin(elapsed * 0.45 + en.homeX) > 0 ? en.patrolZ : en.homeZ;
          const pd = Math.hypot(tpx - en.x, tpz - en.z);
          if (pd > 0.4) {
            en.x += ((tpx - en.x) / pd) * 1.8 * dt;
            en.z += ((tpz - en.z) / pd) * 1.8 * dt;
            en.mesh.rotation.y = Math.atan2(tpx - en.x, tpz - en.z);
          }
        }
        en.mesh.position.set(en.x, sampleFrostwellHeight(en.x, en.z), en.z);
      }

      // Report telemetry to shared NPC debug store
      npcDebugStore.publish({
        scene: 'Frostwell Quest',
        total: activeAiCount + npcRigs.size,
        active: activeAiCount,
        pooled: 0,
        crowdCount: 0,
        ambientCount: npcRigs.size,
        nearCount: activeAiCount + npcRigs.size,
        midCount: 0,
        farCount: 0,
        updateMs: performance.now() - aiStartMs,
        states: {
          enemies: activeAiCount,
          villagers: npcRigs.size,
        },
      });

      // Determine nearest contextual interaction prompt
      let bestPrompt: PromptState | null = null;
      let bestDist = 4.2;
      npcRigs.forEach((entry) => {
        const d = Math.hypot(px - entry.x, pz - entry.z);
        if (d < bestDist) {
          bestDist = d;
          bestPrompt = { label: `Talk to ${entry.def.name}`, keyLabel: 'E', kind: 'npc', targetId: entry.def.id };
        }
      });
      world.campfires.forEach((cf) => {
        const d = Math.hypot(px - cf.x, pz - cf.z);
        if (d < bestDist) {
          bestDist = d;
          const lit = saveRef.current.litCampfires.includes(cf.id);
          bestPrompt = { label: lit ? `Rest & Save · ${cf.name}` : `Light ${cf.name}`, keyLabel: 'E', kind: 'campfire', targetId: cf.id };
        }
      });
      for (const wi of FROSTWELL_WORLD_ITEMS) {
        if (saveRef.current.collectedWorldItems.includes(wi.id)) continue;
        const d = Math.hypot(px - wi.x, pz - wi.z);
        if (d < bestDist) {
          bestDist = d;
          bestPrompt = { label: `Pick up ${wi.label}`, keyLabel: 'E', kind: 'item', targetId: wi.id };
        }
      }
      for (const ch of FROSTWELL_CHESTS) {
        if (saveRef.current.openedChests.includes(ch.id)) continue;
        const d = Math.hypot(px - ch.x, pz - ch.z);
        if (d < bestDist) {
          bestDist = d;
          bestPrompt = { label: `Open ${ch.label}`, keyLabel: 'E', kind: 'chest', targetId: ch.id };
        }
      }
      if (!saveRef.current.bridgeRepaired && Math.hypot(px - 20.5, pz + 4) < 5.0) {
        bestPrompt = { label: 'Repair East Bridge', keyLabel: 'E', kind: 'bridge', targetId: 'bridge' };
      }
      if (Math.hypot(px - 10.5, pz + 1.5) < 3.5) {
        bestPrompt = { label: 'Crafting Workbench', keyLabel: 'E', kind: 'bench', targetId: 'bench' };
      }
      if (Math.hypot(px + 4.2, pz - 1.5) < 3.2) {
        bestPrompt = { label: 'Cook Stew at Kettle', keyLabel: 'E', kind: 'kettle', targetId: 'kettle' };
      }
      if (Math.hypot(px - 40, pz + 10) < 3.5) {
        bestPrompt = { label: 'Fish Frost Char', keyLabel: 'E', kind: 'fish', targetId: 'fish' };
      }
      for (const br of world.braziers) {
        if (!saveRef.current.litBraziers.includes(br.id) && Math.hypot(px - br.x, pz - br.z) < 3.5) {
          bestPrompt = { label: `Light Brazier #${br.orderIndex + 1}`, keyLabel: 'E', kind: 'brazier', targetId: br.id };
        }
      }
      if (Math.hypot(px - world.crateMesh.position.x, pz - world.crateMesh.position.z) < 3.2 && !saveRef.current.solvedPuzzles.includes('cave_plate')) {
        bestPrompt = { label: 'Push Cave Crate', keyLabel: 'E', kind: 'crate', targetId: 'crate' };
      }
      if (!saveRef.current.brokenIceWalls.includes('ice_wall_cave') && Math.hypot(px - 50, pz + 36.5) < 4.5) {
        bestPrompt = { label: 'Break Cracked Ice Wall', keyLabel: 'E', kind: 'ice_wall', targetId: 'ice_wall' };
      }
      if (!saveRef.current.beaconLit && Math.hypot(px, pz + 102) < 5.5) {
        bestPrompt = { label: 'Ignite Signal Beacon', keyLabel: 'E', kind: 'beacon', targetId: 'beacon' };
      }
      activePromptRef.current = bestPrompt;

      // Smooth angled isometric third-person camera (~50° tilt) with velocity look-ahead
      const zoom = zoomDistRef.current;
      camLookX = THREE.MathUtils.damp(camLookX, px + pvx * 0.25, 6.8, dt);
      camLookZ = THREE.MathUtils.damp(camLookZ, pz + pvz * 0.25, 6.8, dt);
      const targetCamY = py + zoom * 0.84;
      const targetCamZ = camLookZ + zoom * 0.72;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camLookX + 0.8, 7.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 7.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 7.2, dt);
      camera.lookAt(camLookX, py + 1.0, camLookZ);

      renderer.render(scene, camera);

      // Throttled HUD & Minimap update (~12Hz)
      hudTimer += dt;
      if (hudTimer >= 0.085) {
        hudTimer = 0;
        const activeQ =
          ALL_FROSTWELL_QUESTS.find((q) => saveRef.current.quests[q.id]?.status === 'active') ||
          ALL_FROSTWELL_QUESTS.find((q) => saveRef.current.quests[q.id]?.status === 'ready') ||
          ALL_FROSTWELL_QUESTS.find((q) => saveRef.current.quests[q.id]?.status === 'available');
        const objText = activeQ
          ? saveRef.current.quests[activeQ.id]?.status === 'ready'
            ? `Return to ${FROSTWELL_NPCS.find((n) => n.id === activeQ.turnInNpcId)?.name || 'Elder Oren'}`
            : activeQ.objectives[0].label
          : 'Explore Frostwell & enjoy the aurora!';

        setHud({
          hp: Math.round(saveRef.current.hp),
          maxHp: 100,
          stamina: Math.round(saveRef.current.stamina),
          coins: coinsRef.current,
          areaId: currentArea,
          areaName: area.name,
          dayTime: saveRef.current.dayTime,
          weather: saveRef.current.weather,
          torchLit: saveRef.current.torchLit,
          abilityReadyPct: Math.max(0, Math.min(1, 1 - abilityCd / activeHeroAbility.cooldownSec)),
          abilityName: activeHeroAbility.name,
          abilityShort: activeHeroAbility.shortTag,
          objectiveText: objText,
          objectiveQuestTitle: activeQ?.title || 'Frostwell Free Roam',
          prompt: bestPrompt,
          bossHpPct,
          bossName,
          bossPhase,
          trialTimeLeft: trialTimerRef.current,
          fps: curFps,
          activeNpcs: npcRigs.size + enemies.filter((e) => e.alive).length,
          playerX: px,
          playerZ: pz,
          playerYaw: pYaw,
          speechBubbles,
          worldMarkers,
        });

        // Draw circular minimap
        const mm = minimapCanvasRef.current;
        if (mm) {
          const ctx = mm.getContext('2d');
          if (ctx) {
            const w = mm.width;
            const r = w / 2;
            ctx.clearRect(0, 0, w, w);
            ctx.save();
            ctx.beginPath();
            ctx.arc(r, r, r - 2, 0, Math.PI * 2);
            ctx.clip();
            ctx.fillStyle = '#0c1d34';
            ctx.fillRect(0, 0, w, w);
            const scale = 1.05;
            const toMm = (wx: number, wz: number) => [r + (wx - px) * scale, r + (wz - pz) * scale] as const;
            // Regions
            for (const a of FROSTWELL_AREAS) {
              const [mx, my] = toMm(a.centerX, a.centerZ);
              ctx.fillStyle = a.colorHex + '26';
              ctx.beginPath();
              ctx.arc(mx, my, a.radius * scale, 0, Math.PI * 2);
              ctx.fill();
            }
            // Campfires
            for (const cf of FROSTWELL_CAMPFIRES) {
              const [mx, my] = toMm(cf.x, cf.z);
              ctx.fillStyle = saveRef.current.litCampfires.includes(cf.id) ? '#fb923c' : '#64748b';
              ctx.beginPath();
              ctx.arc(mx, my, 3, 0, Math.PI * 2);
              ctx.fill();
            }
            // Active objective marker
            if (activeQ) {
              const obj = activeQ.objectives[0];
              const [qx, qy] = toMm(obj.markerX, obj.markerZ);
              ctx.fillStyle = '#facc15';
              ctx.beginPath();
              ctx.arc(qx, qy, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#0f172a';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }
            // Player chevron
            ctx.save();
            ctx.translate(r, r);
            ctx.rotate(-pYaw + Math.PI);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(0, -6);
            ctx.lineTo(4.5, 5);
            ctx.lineTo(-4.5, 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            ctx.restore();
          }
        }
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      world.dispose();
      renderer.dispose();
    };
  }, [activeCharId, selectedColorway, customColors, yeti, quality, isMobileDevice]);

  const timeLabel = hud.dayTime < 0.36 ? 'Morning' : hud.dayTime < 0.66 ? 'Day' : hud.dayTime < 0.85 ? 'Dusk' : 'Night';
  const hpSegments = 10;
  const stSegments = 8;

  const activeQuests = ALL_FROSTWELL_QUESTS.filter((q) => {
    const s = saveRef.current.quests[q.id]?.status;
    return s === 'active' || s === 'ready' || s === 'available';
  });
  const completedQuests = ALL_FROSTWELL_QUESTS.filter((q) => saveRef.current.quests[q.id]?.status === 'completed');

  return (
    <div className="relative h-[calc(100dvh-6.2rem)] min-h-[480px] w-full overflow-hidden rounded-2xl border border-slate-700/80 bg-[#071324] shadow-2xl select-none">
      {/* 3D WebGL Mount */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Mobile Rotate Prompt */}
      {isMobileDevice && isPortrait && prefs.requireLandscape && (
        <MobileRotateOverlay
          gameName="Frostwell Quest"
          prefs={prefs}
          showTouchControls={showTouchControls}
          muted={muted}
          onUpdatePrefs={updatePrefs}
          onToggleMute={() => {
            const next = !muted;
            soundEngine.muted = next;
            setMuted(next);
          }}
          onRotateNow={() => void requestLandscapeOrientation(containerRef.current)}
          onReturnMenu={onReturnHome}
        />
      )}

      {/* Diegetic World Speech Bubbles & Quest Markers */}
      {!showIntro &&
        hud.worldMarkers.map((mk) => (
          <div
            key={mk.id}
            style={{ left: `${mk.sx}%`, top: `${mk.sy}%`, color: mk.color }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full text-xl font-black drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
          >
            {mk.glyph}
          </div>
        ))}
      {!showIntro &&
        hud.speechBubbles.map((sb) => (
          <div
            key={sb.id}
            style={{ left: `${sb.sx}%`, top: `${sb.sy}%` }}
            className="pointer-events-none absolute max-w-[175px] -translate-x-1/2 -translate-y-full rounded-lg border border-slate-500/70 bg-[#09182b]/90 px-2 py-1 text-[10px] font-medium leading-tight text-slate-100 shadow-lg"
          >
            {sb.text}
          </div>
        ))}

      {/* Top Left: Segmented HP/Stamina + Objective */}
      <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-600/60 bg-[#071527]/85 px-3 py-2 backdrop-blur-md shadow-lg">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1">
              {Array.from({ length: hpSegments }).map((_, i) => (
                <div
                  key={i}
                  className={`h-2.5 w-3.5 rounded-[2px] border border-slate-900/60 transition-colors ${
                    (hud.hp / hud.maxHp) * hpSegments > i ? 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.65)]' : 'bg-slate-800'
                  }`}
                />
              ))}
              <span className="ml-1 text-[10px] font-bold text-rose-200 tabular-nums">{hud.hp}</span>
            </div>
            <div className="flex items-center gap-1">
              {Array.from({ length: stSegments }).map((_, i) => (
                <div
                  key={i}
                  className={`h-1.5 w-4 rounded-[2px] ${
                    (hud.stamina / 100) * stSegments > i ? 'bg-sky-400' : 'bg-slate-800'
                  }`}
                />
              ))}
              <span className="ml-1 text-[10px] font-semibold text-sky-200 tabular-nums">{hud.coins}g</span>
            </div>
          </div>
          <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />
        </div>

        <div className="max-w-[285px] rounded-xl border border-amber-400/35 bg-[#071527]/82 px-3 py-1.5 backdrop-blur-md shadow-md">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Compass className="h-3 w-3" /> {hud.objectiveQuestTitle}
          </div>
          <div className="text-xs font-medium text-slate-100">{hud.objectiveText}</div>
        </div>
      </div>

      {/* Top Center: Boss Health Bar OR Timed Trial */}
      {hud.bossHpPct !== null && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-20 w-72 -translate-x-1/2 rounded-xl border border-rose-400/60 bg-[#091224]/92 px-3 py-2 shadow-xl">
          <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wide text-rose-200">
            <span>{hud.bossName}</span>
            <span>Phase {hud.bossPhase}</span>
          </div>
          <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all" style={{ width: `${hud.bossHpPct}%` }} />
          </div>
        </div>
      )}
      {hud.trialTimeLeft !== null && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-lg border border-sky-400/60 bg-[#071527]/90 px-4 py-1 text-sm font-black text-sky-200 tabular-nums">
          BLIZZARD SPRINT · {Math.ceil(hud.trialTimeLeft)}s
        </div>
      )}

      {/* Top Right: Circular Minimap + Area / Weather / Utility Buttons */}
      <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
        <div className="relative flex flex-col items-center">
          <canvas
            ref={minimapCanvasRef}
            width={108}
            height={108}
            className="rounded-full border-2 border-sky-300/60 bg-[#071324] shadow-[0_0_20px_rgba(2,132,199,0.28)]"
          />
          <div className="mt-1 rounded-md border border-slate-700/80 bg-[#071527]/88 px-2 py-0.5 text-[10px] font-bold text-sky-100 flex items-center gap-1.5">
            {hud.dayTime < 0.72 ? <Sun className="h-3 w-3 text-amber-300" /> : <Moon className="h-3 w-3 text-indigo-300" />}
            {hud.areaName} · {timeLabel} · {hud.weather}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowQuestLog((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-600/80 bg-[#08172b]/90 px-2.5 text-[11px] font-bold text-amber-200 hover:border-amber-400 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" /> Quests
          </button>
          <button
            type="button"
            onClick={() => setShowInventory((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-600/80 bg-[#08172b]/90 px-2.5 text-[11px] font-bold text-sky-200 hover:border-sky-400 cursor-pointer"
          >
            <Package className="h-3.5 w-3.5" /> Pack
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.muted = !soundEngine.muted;
              setMuted(soundEngine.muted);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600/80 bg-[#08172b]/90 text-slate-200 hover:border-sky-400 cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setShowDebug((v) => !v)}
            className="inline-flex h-8 items-center rounded-lg border border-slate-700 bg-[#08172b]/80 px-2 text-[10px] font-bold text-slate-300 hover:border-sky-400 cursor-pointer"
          >
            {hud.fps} FPS
          </button>
        </div>
      </div>

      {/* Debug / Quality Overlay */}
      {showDebug && (
        <div className="absolute right-3 top-48 z-30 w-56 space-y-2 rounded-xl border border-slate-600 bg-[#071527]/95 p-3 text-[11px] text-slate-200 shadow-2xl">
          <div className="font-bold text-sky-300">Frostwell Diagnostics</div>
          <div className="flex justify-between"><span>FPS / NPCs</span><span>{hud.fps} / {hud.activeNpcs}</span></div>
          <div className="flex justify-between"><span>Coords</span><span>{hud.playerX.toFixed(0)}, {hud.playerZ.toFixed(0)}</span></div>
          <div className="flex items-center justify-between gap-1 pt-1">
            {(['low', 'medium', 'high'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuality(q)}
                className={`flex-1 rounded py-1 text-[10px] font-bold uppercase cursor-pointer ${
                  quality === q ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenCharacters}
            className="w-full rounded-lg border border-sky-400/50 bg-sky-500/15 py-1 font-bold text-sky-200 cursor-pointer"
          >
            Switch Hero ({rosterCfg.name})
          </button>
          <button
            type="button"
            onClick={onReturnHome}
            className="w-full rounded-lg border border-slate-700 bg-slate-800 py-1 font-bold text-slate-200 cursor-pointer"
          >
            Return Home
          </button>
        </div>
      )}
      {showDebug && <NpcDebugOverlay />}

      {/* Contextual Interaction Prompt */}
      {!activeDialogue && !showIntro && hud.prompt && (
        <div className="absolute bottom-20 left-1/2 z-20 -translate-x-1/2">
          <button
            type="button"
            onClick={() => {
              actionTriggerRef.current = 'interact';
            }}
            className="flex items-center gap-2 rounded-xl border border-amber-300/75 bg-[#08172b]/92 px-4 py-2 text-xs font-bold text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.3)] hover:bg-amber-400/20 cursor-pointer"
          >
            <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-amber-400 text-[10px] font-black text-slate-950">
              {hud.prompt.keyLabel}
            </span>
            {hud.prompt.label}
          </button>
        </div>
      )}

      {/* Compact Bottom Hotbar & Ability Strip */}
      <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-xl border border-slate-600/70 bg-[#071527]/88 px-2.5 py-1.5 backdrop-blur-md shadow-xl">
        <button
          type="button"
          onClick={() => useInventoryItem('torch')}
          className={`flex h-10 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold cursor-pointer ${
            hud.torchLit ? 'border-amber-400 bg-amber-500/25 text-amber-200' : 'border-slate-700 bg-slate-900 text-slate-200'
          }`}
        >
          <Flame className="h-3.5 w-3.5" /> Torch ({saveRef.current.inventory.torch || 0})
        </button>
        <button
          type="button"
          onClick={() => useInventoryItem('broth')}
          className="flex h-10 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold text-emerald-200 hover:border-emerald-400 cursor-pointer"
        >
          Broth ({saveRef.current.inventory.broth || 0})
        </button>
        <button
          type="button"
          onClick={() => useInventoryItem('berries')}
          className="flex h-10 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold text-rose-200 hover:border-rose-400 cursor-pointer"
        >
          Berries ({saveRef.current.inventory.berries || 0})
        </button>
        <button
          type="button"
          onClick={() => {
            actionTriggerRef.current = 'attack';
          }}
          className="flex h-10 items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 text-[11px] font-bold text-slate-100 hover:border-amber-400 cursor-pointer"
        >
          <Swords className="h-3.5 w-3.5 text-amber-300" /> Strike
        </button>
        <button
          type="button"
          onClick={() => {
            actionTriggerRef.current = 'ability';
          }}
          style={{ borderColor: activeHeroAbility.colorHex }}
          className="relative flex h-10 items-center gap-1 overflow-hidden rounded-lg border bg-sky-500/15 px-3 text-[11px] font-bold text-white cursor-pointer"
        >
          <div
            className="absolute inset-y-0 left-0 opacity-25"
            style={{ width: `${hud.abilityReadyPct * 100}%`, background: activeHeroAbility.colorHex }}
          />
          <Sparkles className="relative h-3.5 w-3.5" />
          <span className="relative">{hud.abilityShort}</span>
        </button>
      </div>

      {/* Mobile Virtual Joystick */}
      {isMobileDevice && !showIntro && !activeDialogue && (
        <div
          onPointerDown={(e) => {
            touchPadOriginRef.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const orig = touchPadOriginRef.current;
            if (!orig) return;
            const dx = e.clientX - orig.x;
            const dy = e.clientY - orig.y;
            const maxR = 42;
            const mag = Math.hypot(dx, dy) || 1;
            const cl = Math.min(1, mag / maxR);
            joystickRef.current = { dx: (dx / mag) * cl, dz: (dy / mag) * cl };
          }}
          onPointerUp={() => {
            touchPadOriginRef.current = null;
            joystickRef.current = { dx: 0, dz: 0 };
          }}
          className="absolute bottom-5 left-5 z-30 flex h-24 w-24 items-center justify-center rounded-full border-2 border-sky-300/50 bg-[#071527]/60 backdrop-blur-sm touch-none"
        >
          <div className="h-9 w-9 rounded-full bg-sky-400/65 shadow-md" />
        </div>
      )}

      {/* Brief Toast Notification */}
      {toast && (
        <div
          className={`pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-xl border px-4 py-2 text-center shadow-2xl backdrop-blur-md ${
            toast.tone === 'gold'
              ? 'border-amber-400/80 bg-[#1a1608]/92 text-amber-100'
              : toast.tone === 'green'
              ? 'border-emerald-400/80 bg-[#071f17]/92 text-emerald-100'
              : toast.tone === 'rose'
              ? 'border-rose-400/80 bg-[#230c14]/92 text-rose-100'
              : 'border-sky-400/80 bg-[#071a2f]/92 text-sky-100'
          }`}
        >
          <div className="text-xs font-black tracking-wide">{toast.title}</div>
          {toast.detail && <div className="text-[11px] opacity-90">{toast.detail}</div>}
        </div>
      )}

      {/* Campfire Rest Menu */}
      {showRestMenu && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-xs space-y-3 rounded-2xl border border-amber-400/60 bg-[#09182b] p-5 text-center shadow-2xl">
            <Flame className="mx-auto h-8 w-8 text-amber-400" />
            <div className="text-base font-black text-white">Warm Campfire Checkpoint</div>
            <p className="text-xs text-slate-300">Progress saved & health restored. Skip until morning light?</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  saveRef.current.dayTime = 0.34;
                  saveRef.current.hp = 100;
                  saveRef.current.stamina = 100;
                  saveRef.current.weather = 'clear';
                  persistSave(0);
                  setShowRestMenu(null);
                  pushToast('Morning Arrives', 'Skies cleared & full warmth restored!', 'gold');
                }}
                className="flex-1 rounded-lg bg-amber-400 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                Rest to Morning
              </button>
              <button
                type="button"
                onClick={() => setShowRestMenu(null)}
                className="flex-1 rounded-lg border border-slate-600 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialogue Box with SVG Portrait, Typewriter Text & Branching Choices */}
      {activeDialogue && (
        <div className="absolute inset-x-3 bottom-16 z-40 mx-auto max-w-2xl rounded-2xl border border-amber-300/60 bg-[#071527]/96 p-4 shadow-2xl backdrop-blur-lg">
          <div className="flex items-start gap-3.5">
            {activeDialogue.speakerNpcId && (
              <NpcPortraitSvg npc={FROSTWELL_NPCS.find((n) => n.id === activeDialogue.speakerNpcId) || FROSTWELL_NPCS[0]} />
            )}
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-sm font-black text-amber-300">{activeDialogue.speaker}</div>
                <button type="button" onClick={() => setActiveDialogue(null)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p
                onClick={() => setTypedLen(dialogueText.length)}
                className="min-h-[42px] text-xs leading-relaxed text-slate-100 cursor-pointer"
              >
                {dialogueText.slice(0, typedLen)}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {activeDialogue.choices.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleDialogueChoice(ch)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      ch.tone === 'bold'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100 hover:bg-amber-400 hover:text-slate-950'
                        : ch.tone === 'curious'
                        ? 'border-slate-600 bg-slate-800 text-slate-200 hover:border-sky-400'
                        : 'border-sky-400 bg-sky-500/20 text-sky-100 hover:bg-sky-400 hover:text-slate-950'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quest Log Drawer */}
      {showQuestLog && (
        <div className="absolute right-3 top-14 z-40 max-h-[75%] w-80 overflow-y-auto rounded-2xl border border-amber-400/50 bg-[#071527]/96 p-4 shadow-2xl backdrop-blur-lg space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-amber-300">
              <BookOpen className="h-4 w-4" /> Quest Log
            </h3>
            <button type="button" onClick={() => setShowQuestLog(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active & Available ({activeQuests.length})</div>
            {activeQuests.map((q) => {
              const qe = saveRef.current.quests[q.id];
              return (
                <div key={q.id} className="rounded-xl border border-slate-700 bg-slate-900/80 p-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{q.title}</span>
                    <span className={`text-[9px] font-black uppercase ${q.isMain ? 'text-amber-300' : 'text-sky-300'}`}>
                      {qe?.status === 'ready' ? 'TURN IN' : q.isMain ? 'MAIN' : 'SIDE'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">{q.description}</p>
                  {q.objectives.map((o) => (
                    <div key={o.key} className="flex justify-between text-[10px] text-sky-200">
                      <span>· {o.label}</span>
                      <span className="tabular-nums">{qe?.counts[o.key] || 0}/{o.target}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          {completedQuests.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-700 pt-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Completed ({completedQuests.length})</div>
              {completedQuests.map((q) => (
                <div key={q.id} className="text-[11px] text-slate-400 line-through">{q.title}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Inventory & Crafting Drawer */}
      {showInventory && (
        <div className="absolute left-3 top-14 z-40 max-h-[75%] w-80 overflow-y-auto rounded-2xl border border-sky-400/50 bg-[#071527]/96 p-4 shadow-2xl backdrop-blur-lg space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-sky-300">
              <Package className="h-4 w-4" /> Pack & Crafting
            </h3>
            <button type="button" onClick={() => setShowInventory(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {Object.entries(saveRef.current.inventory)
              .filter(([, qty]) => qty > 0)
              .map(([id, qty]) => {
                const it = FROSTWELL_ITEMS[id];
                if (!it) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => useInventoryItem(id)}
                    className="flex flex-col items-start rounded-lg border border-slate-700 bg-slate-900/80 p-2 text-left hover:border-sky-400 cursor-pointer"
                  >
                    <div className="flex w-full justify-between text-[11px] font-bold text-white">
                      <span>{it.name}</span>
                      <span className="text-sky-300 tabular-nums">x{qty}</span>
                    </div>
                    <div className="text-[9px] text-slate-400">{it.usable ? 'Click to use' : it.kind}</div>
                  </button>
                );
              })}
          </div>
          <div className="border-t border-slate-700 pt-2 space-y-2">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Hammer className="h-3 w-3" /> Crafting Recipes
            </div>
            {FROSTWELL_RECIPES.map((rec) => {
              const ready = rec.ingredients.every((ing) => (saveRef.current.inventory[ing.itemId] || 0) >= ing.qty);
              return (
                <div key={rec.id} className="rounded-lg border border-slate-700 bg-slate-900/70 p-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{rec.label}</span>
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => craftRecipe(rec.id)}
                      className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 disabled:opacity-35 cursor-pointer"
                    >
                      Craft
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {rec.ingredients.map((i) => `${FROSTWELL_ITEMS[i.itemId]?.name} ${saveRef.current.inventory[i.itemId] || 0}/${i.qty}`).join(' · ')}
                  </div>
                </div>
              );
            })}
          </div>
          {saveRef.current.badges.length > 0 && (
            <div className="border-t border-slate-700 pt-2">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <Shield className="h-3 w-3" /> Earned Badges ({saveRef.current.badges.length})
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {saveRef.current.badges.map((b) => (
                  <span key={b} className="rounded bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold text-emerald-200 uppercase">
                    {b.replace('_', ' ')}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Skippable Moody Intro Title Card */}
      {showIntro && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#061120]/78 p-6 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-amber-300/45 bg-[#0a1b31]/95 p-6 text-center shadow-2xl">
            <div className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              <Wind className="h-3.5 w-3.5" /> Snowy Village Adventure
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white">Frostwell Quest</h1>
            <p className="text-xs leading-relaxed text-slate-300">
              Explore Frostwell Village, repair the stream bridge, rescue Pip from Whispering Pines, solve the Crystal Hollow puzzles, defeat the Frost Guardian, and ignite the Watchtower Beacon.
            </p>
            <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-2.5 text-[11px] text-sky-200">
              Hero: <strong className="text-white">{playerName} ({rosterCfg.name})</strong> · Ability:{' '}
              <strong className="text-amber-300">{activeHeroAbility.name}</strong>
              <div className="mt-0.5 text-[10px] text-slate-400">{activeHeroAbility.description}</div>
            </div>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setShowIntro(false)}
                className="rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.35)] hover:bg-amber-300 cursor-pointer"
              >
                {progressDoc.frostwellQuest ? 'Continue Quest' : 'Begin Quest'}
              </button>
              <button
                type="button"
                onClick={onOpenCharacters}
                className="rounded-xl border border-slate-600 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-sky-400 cursor-pointer"
              >
                Hero Roster
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
