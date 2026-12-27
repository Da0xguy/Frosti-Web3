import React, { useState } from 'react';
import { Award, Check, Cloud, Gem, Sparkles, Star, Wallet, Zap } from 'lucide-react';
import type {
  CharacterId,
  CosmeticSlot,
  CustomCharacterColors,
  PlayerProgressDoc,
  RosterCharacterId,
  SaveSyncStatus,
  YetiColorId,
  YetiObject,
  YetiStage,
} from '../types';
import { REGULAR_LEVELS } from '../data/levelCount';
import { PROGRESSION_GAME_KEYS, GAME_KEY_LABELS, getTotalProgressStats } from '../data/levelConfigs';
import { CAREER_QUESTS, getCharacterSpec } from '../data/gameCatalog';
import { SaveStatusBadge } from './SaveStatusBadge';
import { CharacterSelectPanel } from './CharacterSelectPanel';
import { Wardrobe } from './Wardrobe';

interface MyYetiViewProps {
  yeti: YetiObject | null;
  selectedCharacterId: CharacterId;
  onChangeCharacter: (characterId: CharacterId) => Promise<void>;
  selectedColorway: YetiColorId;
  onChangeColorway: (colorway: YetiColorId) => Promise<void>;
  customColors?: CustomCharacterColors;
  onChangeCustomColors: (colors?: CustomCharacterColors) => Promise<void>;
  onChooseWeapon: (heroId: RosterCharacterId, weaponId: string) => void;
  walletAddress?: string;
  onConnectWallet: () => void;
  onMintYeti: (
    yetiName: string,
    authMethod: YetiObject['authMethod'],
    colorway: YetiColorId,
    characterId: CharacterId,
    outfitId: string,
    customColors?: CustomCharacterColors
  ) => Promise<void>;
  onEvolve: () => Promise<void>;
  onCosmeticAction: (
    action: 'unlock_cosmetic' | 'equip_cosmetic',
    cosmeticId: string,
    slot: CosmeticSlot,
    gemCost: number
  ) => Promise<void>;
  onClaimQuest: (questId: string) => Promise<void>;
  onGoToArena: () => void;
  progressDoc?: PlayerProgressDoc;
  saveStatus?: SaveSyncStatus;
  walletSignedIn?: boolean;
  authBusy?: boolean;
  onSignCloudSave?: () => void;
  onRetrySync?: () => void;
  onUnlockCharacter: (
    characterId: RosterCharacterId,
    method: 'coins' | 'progress' | 'nft_stub'
  ) => Promise<{ ok: boolean; error?: string }>;
}

const STAGES: YetiStage[] = ['Frost Cub', 'Glacier Runner', 'Blizzard Guardian', 'Apex Lofi'];
const CARD = 'rounded-2xl border border-slate-800 bg-[#0D1C30] p-4 sm:p-6';
const PRIMARY = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-400 px-6 text-base font-bold text-slate-950 transition-colors enabled:hover:bg-white enabled:cursor-pointer disabled:bg-slate-700 disabled:text-slate-200';

export const MyYetiView: React.FC<MyYetiViewProps> = ({
  yeti,
  selectedCharacterId,
  onChangeCharacter,
  selectedColorway,
  onChangeColorway,
  customColors,
  onChangeCustomColors,
  onChooseWeapon,
  walletAddress,
  onConnectWallet,
  onMintYeti,
  onEvolve,
  onCosmeticAction,
  onClaimQuest,
  onGoToArena,
  progressDoc,
  saveStatus = 'guest',
  walletSignedIn = false,
  authBusy = false,
  onSignCloudSave,
  onRetrySync,
  onUnlockCharacter,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const characterId: CharacterId = yeti?.characterId || selectedCharacterId || 'lofi_yeti';
  const colors = yeti?.customColors || customColors;
  const outfitId = yeti?.equipped.outfit || 'outfit_hoodie';
  const stats = progressDoc ? getTotalProgressStats(progressDoc) : null;

  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await action();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : failed);
    } finally {
      setBusy(false);
    }
  };

  const stage = yeti ? STAGES.indexOf(yeti.stage) : 0;
  const nextStage = STAGES[stage + 1];
  const needXp = (stage + 1) * 300;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className={CARD}>
        <CharacterSelectPanel
          selectedCharacterId={characterId}
          selectedColorway={selectedColorway}
          customColors={colors}
          hatId={yeti?.equipped.hat ?? 'hat_goggles'}
          scarfId={yeti?.equipped.scarf ?? 'scarf_lofi'}
          outfitId={outfitId}
          progressDoc={progressDoc}
          walletAddress={walletAddress}
          onConnectWallet={onConnectWallet}
          onSelectCharacter={onChangeCharacter}
          onUnlockCharacter={onUnlockCharacter}
          onChangeColorway={onChangeColorway}
          onChangeCustomColors={onChangeCustomColors}
          onChooseWeapon={onChooseWeapon}
        />
      </div>

      {!walletAddress && (
        <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-sky-400/35 bg-[#0D2140] p-6 md:p-8">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl text-white sm:text-3xl">Bring the whole crew</h2>
            <p className="mt-2 text-base text-slate-200">Every game is free to play as Lofi. Connect a Sui wallet to get new heroes and keep your profile online. What you have earned on this device comes with you.</p>
          </div>
          <button type="button" onClick={onConnectWallet} className="arcade-btn-primary inline-flex min-h-[52px] items-center gap-2.5 rounded-xl px-7 text-base font-bold cursor-pointer">
            <Wallet className="h-5 w-5" />
            Connect wallet
          </button>
        </section>
      )}

      {walletAddress && !yeti && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => onMintYeti(nameInput.trim(), 'Sui Wallet', selectedColorway, characterId, outfitId, colors), 'Your hero was not created. Try again.');
          }}
          className="rounded-2xl border border-sky-400/35 bg-[#0D2140] p-6 md:p-8"
        >
          <h2 className="font-display text-2xl text-white sm:text-3xl">Name your hero</h2>
          <p className="mt-2 max-w-xl text-base text-slate-200">This opens gems, clothes and career quests. Your wallet will ask you to approve it.</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              aria-label="Hero name"
              type="text"
              maxLength={24}
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={`Name for ${getCharacterSpec(characterId).name}`}
              className="min-h-[48px] w-full rounded-xl border-2 border-slate-600 bg-[#071426] px-4 text-base text-white placeholder-slate-400 focus:border-sky-300 focus:outline-none sm:max-w-xs"
            />
            <button type="submit" disabled={busy || !nameInput.trim()} className={PRIMARY}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Creating…' : 'Create hero'}
            </button>
          </div>
        </form>
      )}

      {errorMsg && <p role="alert" className="rounded-xl bg-rose-500/15 px-4 py-3 text-base text-rose-200">{errorMsg}</p>}

      <Wardrobe
        yeti={yeti}
        characterId={characterId}
        colorwayId={selectedColorway}
        customColors={colors}
        walletAddress={walletAddress}
        onConnectWallet={onConnectWallet}
        busy={busy}
        onKeep={(item, owned) => void run(
          () => onCosmeticAction(owned && yeti?.unlockedCosmetics.includes(item.id) ? 'equip_cosmetic' : 'unlock_cosmetic', item.id, item.slot, item.costGems),
          'That did not go through. Try again.'
        )}
      />

      {yeti && (
        <section className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-2xl text-white">{yeti.name}</h3>
              <p className="mt-1 text-sm text-slate-300">{yeti.stage}, level {yeti.level}. Best score {yeti.highScore.toLocaleString()}.</p>
            </div>
            <button type="button" onClick={onGoToArena} className={PRIMARY}>Play</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1 basis-64">
              <p className="mb-2 text-sm text-slate-200">{nextStage ? `${yeti.xp} of ${needXp} XP to become ${nextStage}` : 'Fully grown: Apex Lofi'}</p>
              <div className="h-3 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-sky-400 transition-[width] duration-300" style={{ width: `${nextStage ? Math.min(100, (yeti.xp / needXp) * 100) : 100}%` }} />
              </div>
            </div>
            {nextStage && (
              <button type="button" disabled={busy || yeti.xp < needXp} onClick={() => void run(onEvolve, 'Your hero did not evolve. Try again.')} className={PRIMARY}>
                <Zap className="h-4 w-4" aria-hidden="true" />
                Evolve
              </button>
            )}
          </div>
        </section>
      )}

      {stats && progressDoc && (
        <section className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-display text-2xl text-white">Progress</h3>
              <SaveStatusBadge status={saveStatus} onRetry={onRetrySync} />
            </div>
            {walletAddress && !walletSignedIn && onSignCloudSave && (
              <button type="button" disabled={authBusy} onClick={onSignCloudSave} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/15 px-4 text-sm font-bold text-sky-100 transition-colors hover:bg-sky-500/30 disabled:opacity-60 cursor-pointer">
                <Cloud className="h-4 w-4" aria-hidden="true" />
                {authBusy ? 'Loading your save…' : 'Sign to play on any device'}
              </button>
            )}
          </div>
          <p className="mt-1 text-sm tabular-nums text-slate-300">
            {stats.levelsCompleted} of {stats.totalRegularLevels} levels, {stats.totalStars} stars, {progressDoc.coins.toLocaleString()} coins
          </p>
          <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {PROGRESSION_GAME_KEYS.map((game) => {
              const levels = Array.from({ length: REGULAR_LEVELS }, (_, i) => progressDoc.progress[game]?.levels[String(i + 1) as '1']).filter(Boolean);
              const stars = levels.reduce((sum, rec) => sum + (rec?.stars || 0), 0);
              return (
                <div key={game}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-white">{GAME_KEY_LABELS[game]}</span>
                    <span className="inline-flex items-center gap-1 tabular-nums text-amber-200">
                      <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />{stars}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-sky-400" style={{ width: `${(levels.length / REGULAR_LEVELS) * 100}%` }} />
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-slate-300">{levels.length} of {REGULAR_LEVELS} levels</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {yeti && (
        <section className={CARD}>
          <h3 className="font-display text-2xl text-white">Career quests</h3>
          <div className="mt-4 grid gap-x-8 gap-y-6 md:grid-cols-2">
            {CAREER_QUESTS.map((quest) => {
              const current = {
                wellDrops: yeti.wellDropsContributed,
                hitsLanded: yeti.totalHits,
                cratesSmashed: yeti.cratesSmashed,
                tasksCompleted: yeti.tasksCompleted,
              }[quest.metric as string] ?? yeti.mapsPlayed.length;
              const claimed = yeti.claimedQuests.includes(quest.id);
              const ready = current >= quest.target && !claimed;
              return (
                <div key={quest.id}>
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="flex items-center gap-2 text-base font-bold text-white"><Award className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />{quest.title}</h4>
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums text-cyan-200"><Gem className="h-3.5 w-3.5" aria-hidden="true" />{quest.rewardGems}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-300">{quest.description}</p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div className={`h-full rounded-full ${claimed ? 'bg-emerald-400' : 'bg-sky-400'}`} style={{ width: `${Math.min(100, (current / quest.target) * 100)}%` }} />
                    </div>
                    {ready ? (
                      <button type="button" disabled={busy} onClick={() => void run(() => onClaimQuest(quest.id), 'That reward was not claimed. Try again.')} className="min-h-[44px] rounded-xl bg-sky-400 px-4 text-sm font-bold text-slate-950 hover:bg-white cursor-pointer">Claim</button>
                    ) : claimed ? (
                      <Check className="h-4 w-4 text-emerald-300" aria-label="Claimed" />
                    ) : (
                      <span className="text-sm tabular-nums text-slate-200">{Math.min(current, quest.target)} of {quest.target}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
