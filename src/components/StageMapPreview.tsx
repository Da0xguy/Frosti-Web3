import React, { useMemo } from 'react';
import type { GameModeId, LevelConfig } from '../types';
import { buildQuestMap } from '../games/questMaps';
import { buildRaceTrack, roadAt } from '../games/raceTracks';
import { DECK_FLOORS, RAID_FLOOR_Y, RunCourse, buildRaidMap, buildStationMap } from '../lib/stageMaps';

/** Miniature of the level exactly as it will be built when it starts. */
export const StageMapPreview: React.FC<{ mode: GameModeId; level: LevelConfig }> = ({ mode, level }) => {
  const accent = level.theme?.accentHex ?? level.themeTintHex;
  const spec = level.specLevel ?? 1;
  const safe = level.kind === 'bonus';
  const boss = level.kind === 'boss';

  const { box, art } = useMemo(() => {
    if (mode === 'car_racing') {
      const track = buildRaceTrack(spec, safe);
      const k = 3600 / track.length;
      const road = (x: number) => 520 - roadAt(track, x).h * 0.9;
      const strip = (a: number, b: number) => {
        const n = Math.max(2, Math.ceil((b - a) / 40));
        const xs = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
        return `M${xs.map((x) => `${(x * k).toFixed(1)} ${road(x).toFixed(1)}`).join('L')}L${(b * k).toFixed(1)} 640L${(a * k).toFixed(1)} 640Z`;
      };
      return {
        box: '0 230 3600 420',
        art: (
          <>
            <path d={strip(0, track.length)} fill="#35527a" stroke={accent} strokeWidth={9} />
            {track.zones.map((z, i) =>
              z.kind === 'ice'
                ? <path key={i} d={strip(z.x, z.x + z.w)} fill="#a5f3fc" opacity={0.75} />
                : <rect key={i} x={z.x * k} y={road(z.x) - 60} width={Math.max(16, z.w * k)} height={500} fill={z.kind === 'crack' ? '#7c2d12' : '#050c18'} />
            )}
            {track.features.map((f, i) => {
              const x = f.x * k;
              const y = road(f.x);
              if (f.kind === 'coin') return null;
              if (f.kind === 'boost' || f.kind === 'gate') return <rect key={i} x={x - 16} y={y - 30} width={32} height={18} fill={f.kind === 'gate' ? '#e879f9' : '#22d3ee'} />;
              if (f.kind === 'power') return <circle key={i} cx={x} cy={y - 74} r={17} fill="#fde047" />;
              return <circle key={i} cx={x} cy={y - 24} r={15} fill="#fb7185" />;
            })}
            <path d="M70 500V330L150 356L70 384" fill="#34d399" stroke="#34d399" strokeWidth={9} />
          </>
        ),
      };
    }
    if (mode === 'frostwell_quest') {
      const map = buildQuestMap(spec);
      const top = map.topY - 170;
      const floor = Math.max(...map.blocks.map((b) => b.y)) + 130;
      return {
        box: `-200 ${top} ${map.length + 200} ${floor - top}`,
        art: (
          <>
            {map.blocks.map((b, i) => (
              <g key={i}>
                <rect x={b.x} y={b.y} width={b.w} height={floor - b.y} fill="#35527a" />
                <rect x={b.x} y={b.y} width={b.w} height={15} fill={accent} />
              </g>
            ))}
            {map.ledges.map((l, i) => <rect key={i} x={l.x} y={l.y} width={l.w} height={20} rx={6} fill={l.crumbles ? '#fbbf24' : l.sway || l.lift ? '#22d3ee' : accent} />)}
            {map.bridge && <rect x={map.bridge.x} y={map.bridge.y} width={map.bridge.w} height={14} fill="none" stroke="#fbbf24" strokeWidth={8} strokeDasharray="34 22" />}
            {!safe && map.hazards.map((h, i) => <rect key={i} x={h.x} y={h.y - 24} width={h.w} height={24} fill="#fb923c" />)}
            {!safe && map.foes.map((f, i) => <circle key={i} cx={f.x} cy={f.y - 40} r={f.seal ? 46 : 32} fill={f.seal ? '#c084fc' : '#fb7185'} />)}
            {[...map.items, ...map.braziers].map((q, i) => (
              <rect key={i} x={q.x - 30} y={q.y - 82} width={60} height={60} rx={10} fill="#fde047" transform={`rotate(45 ${q.x} ${q.y - 52})`} />
            ))}
            {map.cub && <circle cx={map.cub.x} cy={map.cub.y - 44} r={40} fill="#fde047" />}
            {boss && map.arena && <circle cx={(map.arena.x0 + map.arena.x1) / 2} cy={map.arena.y - 90} r={74} fill="#f43f5e" stroke="#fde047" strokeWidth={14} />}
            <circle cx={map.start.x} cy={map.start.y - 44} r={42} fill="#e0f2fe" />
            <path d={`M${map.exit.x} ${map.exit.y}V${map.exit.y - 190}l96 34l-96 36`} fill="#34d399" stroke="#34d399" strokeWidth={14} />
          </>
        ),
      };
    }
    if (mode === 'stickman_wrestling') {
      const map = buildRaidMap(spec, boss);
      return {
        box: `0 120 ${map.endX + 120} 520`,
        art: (
          <>
            <rect x={0} y={RAID_FLOOR_Y} width={map.endX + 120} height={75} fill="#1e3350" />
            <rect x={0} y={RAID_FLOOR_Y} width={map.endX + 120} height={10} fill={accent} />
            {map.platforms.map((p, i) => (
              <rect key={i} x={p.x} y={p.y} width={p.w} height={18} rx={5} fill={accent} opacity={0.85} />
            ))}
            {!safe && map.obstacles.map((o, i) => (
              <rect key={i} x={o.x - o.w / 2} y={o.y - o.h} width={o.w} height={o.h} fill="#fbbf24" />
            ))}
            {!safe && map.foes.map((f, i) => <circle key={i} cx={f.x} cy={f.y - 30} r={22} fill="#fb7185" />)}
            {boss && <circle cx={map.endX - 280} cy={RAID_FLOOR_Y - 48} r={44} fill="#f43f5e" stroke="#fde047" strokeWidth={9} />}
            <circle cx={160} cy={RAID_FLOOR_Y - 32} r={26} fill="#e0f2fe" />
            <rect x={map.endX - 44} y={RAID_FLOOR_Y - 150} width={88} height={150} rx={14} fill="#34d399" />
          </>
        ),
      };
    }
    if (mode === 'stickman_brawl') {
      const map = buildStationMap(spec);
      return {
        box: '30 30 2460 1480',
        art: (
          <>
            <rect x={60} y={60} width={2400} height={1420} rx={40} fill="#0d1f38" />
            {map.walls.map((w, i) => (
              <rect key={i} x={w.x} y={w.y} width={w.w} height={w.h} fill={w.doorId ? '#fbbf24' : '#38557d'} opacity={w.doorId ? 0.8 : 1} />
            ))}
            {map.catwalks.map((c, i) => <rect key={i} x={c.x} y={c.y} width={c.w} height={18} fill={accent} />)}
            {map.ladders.map((l) => (
              <path key={l.id} d={`M${l.x - 18} ${l.topY}V${l.bottomY}M${l.x + 18} ${l.topY}V${l.bottomY}`} stroke="#cbd5e1" strokeWidth={9} strokeDasharray="22 9" />
            ))}
            {!safe && map.hazards.map((h, i) => <rect key={i} x={h.x - 26} y={h.y - 34} width={52} height={34} fill="#fb923c" />)}
            {!safe && map.foes.map((f, i) => <circle key={i} cx={f.x} cy={f.y - 40} r={32} fill="#fb7185" />)}
            {boss && <circle cx={2045} cy={DECK_FLOORS[2] - 60} r={54} fill="#f43f5e" stroke="#fde047" strokeWidth={12} />}
            {map.clues.map((c, i) => (
              <rect key={i} x={c.x - 34} y={c.y - 34} width={68} height={68} rx={12} fill="#fde047" transform={`rotate(45 ${c.x} ${c.y})`} />
            ))}
            <circle cx={map.start.x} cy={map.start.y - 44} r={40} fill="#e0f2fe" />
            <rect x={2190} y={DECK_FLOORS[2] - 150} width={110} height={150} rx={20} fill="#34d399" />
          </>
        ),
      };
    }
    const course = new RunCourse(spec, level.dailySeed ?? level.layoutSeed ?? 5000 + spec, safe);
    const end = course.finishX;
    // Long courses are squeezed sideways so the whole run fits
    const k = 3600 / end;
    return {
      box: '0 230 3600 420',
      art: (
        <>
          {course.segments.filter((s) => s.x < end).map((s, i) => (
            <g key={i}>
              <rect
                x={s.x * k} y={s.y} width={Math.max(6, s.w * k)} height={s.moving ? 34 : 660 - s.y} rx={6}
                fill={s.crumbling ? '#fbbf24' : s.moving ? '#22d3ee' : '#35527a'}
              />
              <rect x={s.x * k} y={s.y} width={Math.max(6, s.w * k)} height={12} rx={5} fill={accent} />
              {s.hazards.map((h, j) => <circle key={j} cx={h.x * k} cy={s.y - 22} r={15} fill="#fb7185" />)}
            </g>
          ))}
          <circle cx={24} cy={440} r={24} fill="#e0f2fe" />
          <path d="M3560 420V270L3596 292L3560 314" fill="#34d399" stroke="#34d399" strokeWidth={8} />
        </>
      ),
    };
  }, [accent, boss, level.dailySeed, level.layoutSeed, mode, safe, spec]);

  return (
    <svg viewBox={box} className="block h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Map of ${level.title}`}>
      {art}
    </svg>
  );
};
