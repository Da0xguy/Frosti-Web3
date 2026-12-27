import React, { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Lock,
  Palette,
  RotateCcw,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import type {
  CharacterId,
  CustomCharacterColors,
  PlayerProgressDoc,
  RosterCharacterConfig,
  RosterCharacterId,
  YetiColorId,
} from '../types';
import {
  CHARACTER_ROSTER,
  checkCharacterNftOwnershipMock,
  getUnlockedCharactersList,
  meetsCharacterProgressUnlock,
  toRosterCharacterId,
} from '../data/characterRoster';
import { getHeroWeapon } from '../data/weapons';
import { YETI_COLORWAYS, resolveCharacterPalette } from '../data/gameCatalog';
import { HeroPortrait } from './HeroPortrait';
import { getEnder } from '../lib/comboEnders';
import { getFinisher } from '../lib/finisher';
import { HeroPreview } from './HeroPreview';
import { WeaponRack } from './WeaponRack';

interface CharacterSelectPanelProps {
  selectedCharacterId: CharacterId;
  selectedColorway: YetiColorId;
  customColors?: CustomCharacterColors;
  hatId?: string;
  scarfId?: string;
  outfitId?: string;
  progressDoc?: PlayerProgressDoc;
  walletAddress?: string;
  onConnectWallet: () => void;
  onSelectCharacter: (characterId: RosterCharacterId) => Promise<void> | void;
  onUnlockCharacter: (
    characterId: RosterCharacterId,
    method: 'coins' | 'progress' | 'nft_stub'
  ) => Promise<{ ok: boolean; error?: string }>;
  onChangeColorway: (colorway: YetiColorId) => Promise<void> | void;
  onChangeCustomColors: (colors?: CustomCharacterColors) => Promise<void> | void;
  onChooseWeapon: (heroId: RosterCharacterId, weaponId: string) => void;
  compact?: boolean;
}

const STAT_META = [
  { key: 'speed', label: 'Speed', color: 'bg-cyan-400' },
  { key: 'health', label: 'Health', color: 'bg-emerald-400' },
  { key: 'power', label: 'Power', color: 'bg-amber-400' },
  { key: 'defense', label: 'Defense', color: 'bg-violet-400' },
] as const;

export const CharacterSelectPanel: React.FC<CharacterSelectPanelProps> = ({
  selectedCharacterId,
  selectedColorway,
  customColors,
  hatId = 'hat_goggles',
  scarfId = 'scarf_lofi',
  outfitId = 'outfit_hoodie',
  progressDoc,
  walletAddress,
  onConnectWallet,
  onSelectCharacter,
  onUnlockCharacter,
  onChangeColorway,
  onChangeCustomColors,
  onChooseWeapon,
  compact = false,
}) => {
  const initialId = toRosterCharacterId(selectedCharacterId);
  const [focusedId, setFocusedId] = useState<RosterCharacterId>(initialId);
  const [showCustomColors, setShowCustomColors] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const unlockedList = useMemo(
    () => (progressDoc && walletAddress ? getUnlockedCharactersList(progressDoc) : (['lofi_yeti'] as RosterCharacterId[])),
    [progressDoc, walletAddress]
  );

  const focusedChar: RosterCharacterConfig = useMemo(
    () => CHARACTER_ROSTER.find((c) => c.id === focusedId) || CHARACTER_ROSTER[0],
    [focusedId]
  );

  // Heroes beyond Lofi join once a wallet is connected
  const isFocusedUnlocked = unlockedList.includes(focusedChar.id);
  const isFocusedEquipped = toRosterCharacterId(selectedCharacterId) === focusedChar.id;
  const meetsProgress = progressDoc
    ? meetsCharacterProgressUnlock(focusedChar, progressDoc)
    : false;
  const coinCost = focusedChar.unlockCondition.coinCost ?? 0;
  const canAffordCoins = (progressDoc?.coins ?? 0) >= coinCost && coinCost > 0;
  const resolvedPalette = resolveCharacterPalette(selectedColorway, customColors);

  const handleEquip = async (char: RosterCharacterConfig) => {
    setBusyId(char.id);
    setStatusMsg(null);
    try {
      await onSelectCharacter(char.id);
      setStatusMsg({ kind: 'ok', text: `${char.name} selected as active hero.` });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not select character.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUnlock = async (method: 'coins' | 'progress' | 'nft_stub') => {
    setBusyId(`${focusedChar.id}:${method}`);
    setStatusMsg(null);
    try {
      if (method === 'nft_stub') {
        const nftRes = await checkCharacterNftOwnershipMock(focusedChar.id, walletAddress);
        if (!nftRes.owned) {
          setStatusMsg({ kind: 'err', text: nftRes.message });
          return;
        }
      }
      const res = await onUnlockCharacter(focusedChar.id, method);
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: res.error || 'Could not unlock character.' });
      } else {
        setStatusMsg({ kind: 'ok', text: `${focusedChar.name} unlocked!` });
      }
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unlock request failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const updateCustomColorField = (field: keyof CustomCharacterColors, hex: string) => {
    void onChangeCustomColors({ ...customColors, [field]: hex });
  };

  return (
    <div className="space-y-4">
      {/* Header row with unlocked count and coin balance */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xl sm:text-2xl text-white">Your heroes</h3>
          <p className="text-xs text-slate-300">
            Eight heroes, each with three weapons and a move of their own.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-slate-200">
            {unlockedList.length}/{CHARACTER_ROSTER.length} Unlocked
          </span>
          {progressDoc && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {progressDoc.coins.toLocaleString()}
            </span>
          )}
        </div>
      </div>

      {/* Responsive Roster Selector: horizontal snap strip on mobile, grid on md+ */}
      <div className="flex gap-2 overflow-x-auto pb-1 snap-x snap-mandatory md:grid md:grid-cols-4 md:overflow-visible md:pb-0">
        {CHARACTER_ROSTER.map((char) => {
          const unlocked = unlockedList.includes(char.id);
          const isFocused = char.id === focusedChar.id;
          const isEquipped = toRosterCharacterId(selectedCharacterId) === char.id;
          const isPremium = Boolean(char.isPremium);

          return (
            <button
              key={char.id}
              type="button"
              onClick={() => {
                setFocusedId(char.id);
                setStatusMsg(null);
              }}
              className={`min-w-[148px] md:min-w-0 snap-start flex flex-col justify-between overflow-hidden rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                isFocused
                  ? isPremium
                    ? 'border-cyan-300 bg-cyan-500/15 text-white'
                    : 'border-sky-400 bg-sky-500/15 text-white'
                  : 'border-slate-800 bg-[#0A182B] text-slate-300 hover:border-slate-600'
              }`}
            >
              <span
                className="-mx-2.5 -mt-2.5 mb-2.5 block h-28"
                style={{ background: `linear-gradient(165deg, ${char.colors.accentHex}55, #0d2140 75%)` }}
              >
                <HeroPortrait characterId={char.id} active={isFocused} locked={!unlocked} />
              </span>
              <div className="flex items-start justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-slate-100 truncate">{char.name}</span>
                </div>
                {isEquipped ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                ) : !unlocked ? (
                  <Lock className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                ) : null}
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                <span className="text-slate-300 truncate">{char.role}</span>
                {isPremium && (
                  <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 font-mono font-semibold text-cyan-200">
                    PRO
                  </span>
                )}
                {!isPremium && char.id === 'lofi_yeti' && (
                  <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 font-mono text-emerald-300">
                    FREE
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Focused Hero Stage: Animated Preview + Stats + Abilities + Unlock / Select */}
      <div
        className={`grid gap-4 rounded-2xl border p-4 sm:p-5 ${
          focusedChar.isPremium
            ? 'border-cyan-400/40 bg-[#081A2C]'
            : 'border-slate-800 bg-[#0B192C]'
        } ${compact ? 'lg:grid-cols-2' : 'lg:grid-cols-[0.95fr_1.05fr]'}`}
      >
        {/* Left: Animated Preview & Skin Variants */}
        <div className="space-y-3">
          <HeroPreview
            characterId={focusedChar.id}
            colorwayId={selectedColorway}
            customColors={customColors}
            hatId={hatId}
            scarfId={scarfId}
            outfitId={outfitId}
            heightClass={compact ? 'h-56' : 'h-72 sm:h-80'}
            roleLabel={focusedChar.role}
            demo={{ move: 'attack', key: getHeroWeapon(focusedChar.id).id }}
          />

          {/* Existing swatches as skin variants */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5 text-sky-400" />
                Skin Variant ({YETI_COLORWAYS.find((c) => c.id === selectedColorway)?.name || 'Classic'})
              </span>
              <button
                type="button"
                onClick={() => setShowCustomColors((v) => !v)}
                className="text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                {showCustomColors ? 'Hide Custom' : 'Custom Colors'}
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {YETI_COLORWAYS.map((cw) => (
                <button
                  key={cw.id}
                  type="button"
                  onClick={() => void onChangeColorway(cw.id)}
                  title={cw.name}
                  className={`flex items-center gap-1 rounded-lg border px-1.5 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    selectedColorway === cw.id
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:text-white'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-sm border border-white/30 shrink-0"
                    style={{ backgroundColor: cw.furHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{cw.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>

            {showCustomColors && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 space-y-2">
                <div className="grid grid-cols-4 gap-2 text-[10px] text-slate-300">
                  <label className="flex flex-col items-center gap-1 cursor-pointer">
                    <input
                      type="color"
                      value={customColors?.furHex || resolvedPalette.furHex}
                      onChange={(e) => updateCustomColorField('furHex', e.target.value)}
                      className="h-6 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span>Body</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 cursor-pointer">
                    <input
                      type="color"
                      value={customColors?.skinHex || resolvedPalette.skinHex}
                      onChange={(e) => updateCustomColorField('skinHex', e.target.value)}
                      className="h-6 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span>Face</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 cursor-pointer">
                    <input
                      type="color"
                      value={customColors?.outfitHex || '#38bdf8'}
                      onChange={(e) => updateCustomColorField('outfitHex', e.target.value)}
                      className="h-6 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span>Trim</span>
                  </label>
                  <label className="flex flex-col items-center gap-1 cursor-pointer">
                    <input
                      type="color"
                      value={customColors?.accentHex || resolvedPalette.accentHex}
                      onChange={(e) => updateCustomColorField('accentHex', e.target.value)}
                      className="h-6 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                    <span>Glow</span>
                  </label>
                </div>
                {customColors && (
                  <button
                    type="button"
                    onClick={() => void onChangeCustomColors(undefined)}
                    className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Custom Colors
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Lore, Stat Bars, Abilities, Unlock / Select */}
        <div className="flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-display text-2xl text-white">{focusedChar.name}</h4>
                <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                  {focusedChar.species}
                </span>
                {focusedChar.isPremium && (
                  <span className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                    Original Mech
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">{focusedChar.description}</p>
            </div>

            {/* Stat Bars */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              {STAT_META.map(({ key, label, color }) => {
                const val = focusedChar.stats[key];
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">{label}</span>
                      <span className="font-mono font-semibold text-white">{val}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${color}`}
                        style={{ width: `${Math.min(100, val)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <WeaponRack heroId={focusedChar.id} heroName={focusedChar.name} locked={!isFocusedUnlocked} onChoose={onChooseWeapon} />

            {/* Abilities */}
            <div className="space-y-1.5">
              <div className="flex items-start gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2">
                <Zap className="h-3.5 w-3.5 text-amber-300 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-200">
                    <span>Own move: {focusedChar.abilities.special.name}</span>
                    <span className="font-mono text-[10px] text-amber-300/90">
                      Charges as you fight
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-100/80">
                    {focusedChar.abilities.special.description}
                  </p>
                  <p className="mt-1.5 text-xs font-semibold text-amber-200">Combo ender: {getEnder(focusedChar.id).name}</p>
                  <p className="text-[11px] text-amber-100/80">
                    {getEnder(focusedChar.id).blurb} Keep attacking without a pause in Quest, Strike or Station.
                  </p>
                  <p className="mt-1.5 text-xs font-semibold text-amber-200">Finishing move: {getFinisher(focusedChar.id).name}</p>
                  <p className="text-[11px] text-amber-100/80">
                    {getFinisher(focusedChar.id).blurb} Plays on your first move of a level, and ends any boss that is nearly beaten.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Unlock / Select Controls */}
          <div className="space-y-2.5 pt-1">
            {statusMsg && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  statusMsg.kind === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {statusMsg.text}
              </p>
            )}

            {isFocusedUnlocked ? (
              <button
                type="button"
                disabled={isFocusedEquipped || busyId === focusedChar.id}
                onClick={() => void handleEquip(focusedChar)}
                className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
                  isFocusedEquipped
                    ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                }`}
              >
                {isFocusedEquipped ? (
                  <>
                    <Check className="h-4 w-4" />
                    Selected Hero
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {busyId === focusedChar.id ? 'Selecting...' : `Select ${focusedChar.name}`}
                  </>
                )}
              </button>
            ) : (
              <div className="space-y-2">
                <div className="rounded-lg border border-slate-700/80 bg-slate-900/75 px-3 py-2 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                    <Lock className="h-3.5 w-3.5" />
                    Unlock Requirement:
                  </span>{' '}
                  {focusedChar.unlockCondition.label}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {!walletAddress ? (
                    <button
                      type="button"
                      onClick={onConnectWallet}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-400 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer sm:col-span-2"
                    >
                      <Wallet className="h-4 w-4" />
                      {meetsProgress ? `You earned ${focusedChar.name}. Connect wallet to claim` : `Connect wallet to get ${focusedChar.name}`}
                    </button>
                  ) : meetsProgress ? (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleUnlock('progress')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 disabled:opacity-60 transition-colors cursor-pointer sm:col-span-2"
                    >
                      <Sparkles className="h-4 w-4" />
                      Claim Progress Unlock
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!canAffordCoins || busyId !== null}
                        onClick={() => void handleUnlock('coins')}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-45 transition-colors cursor-pointer"
                      >
                        <Coins className="h-4 w-4" />
                        {busyId === `${focusedChar.id}:coins`
                          ? 'Unlocking...'
                          : `Unlock · ${coinCost} Coins`}
                      </button>

                      {focusedChar.nftRequired && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleUnlock('nft_stub')}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <Wallet className="h-4 w-4" />
                          {busyId === `${focusedChar.id}:nft_stub`
                            ? 'Checking NFT...'
                            : 'Check NFT Pass (Stub)'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
