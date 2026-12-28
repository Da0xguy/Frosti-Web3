import React, { useMemo } from 'react';
import type { GameModeId, LevelConfig } from '../types';
import { buildQuestMap } from '../games/questMaps';
import { bendAt, buildRaceTrack } from '../games/raceTracks';
import { DASH_LANES, DashCourse } from '../games/dashCourse';
import { buildOrbitMap } from '../games/orbitMaps';
import { DECK_FLOORS, RAID_FLOOR_Y, buildRaidMap, buildStationMap } from '../lib/stageMaps';

/** Miniature of the level exactly as it will be built when it starts. */
export const StageMapPreview: React.FC<{ mode: GameModeId; level: LevelConfig }> = ({ mode, level }) => {
  const accent = level.theme?.accentHex ?? level.themeTintHex;
  const spec = level.specLevel ?? 1;
  const safe = level.kind === 'bonus';
  const boss = level.kind === 'boss';

  const { box, art } = useMemo(() => {
    if (mode === 'car_racing') {
      // Seen from above: one lap unrolled, with its bends
      const track = buildRaceTrack(spec, safe);
      const k = 3600 / track.length;
      const mid = (x: number) => 440 + Math.max(-95, Math.min(95, bendAt(track, x).c * 0.2));
      const lane = (x: number, l: number) => mid(x) + (l - 1.5) * 36;
      const line = (a: number, b: number) => {
        const n = Math.max(2, Math.ceil((b - a) / 60));
        return `M${Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n).map((x) => `${(x * k).toFixed(1)} ${mid(x).toFixed(1)}`).join('L')}`;
      };
      return {
        box: '-40 230 3680 420',
        art: (
          <>
            <path d={line(0, track.length)} fill="none" stroke={accent} strokeWidth={176} strokeLinejoin="round" />
            <path d={line(0, track.length)} fill="none" stroke="#2b4568" strokeWidth={158} strokeLinejoin="round" />
            <path d={line(0, track.length)} fill="none" stroke="#e2e8f0" strokeOpacity={0.45} strokeWidth={5} strokeDasharray="34 30" />
            {track.zones.map((z, i) => (
              <path
                key={i} d={line(z.x, z.x + Math.max(z.w, 70))} fill="none" strokeWidth={z.kind === 'ice' ? 158 : 184}
                stroke={z.kind === 'ice' ? '#a5f3fc' : z.kind === 'crack' ? '#7c2d12' : '#050c18'}
              />
            ))}
            {track.ramps.map((r, i) => <path key={i} d={line(r.x, r.x + r.w)} fill="none" stroke="#fde047" strokeWidth={158} strokeOpacity={0.75} />)}
            {track.features.map((f, i) => {
              if (f.kind === 'coin') return null;
              const x = f.x * k;
              const y = lane(f.x, f.lane);
              if (f.kind === 'boost' || f.kind === 'gate') return <rect key={i} x={x - 18} y={y - 13} width={36} height={26} rx={5} fill={f.kind === 'gate' ? '#e879f9' : '#22d3ee'} />;
              if (f.kind === 'pick') return <rect key={i} x={x - 9} y={y - 36} width={18} height={72} rx={5} fill={(f.value ?? 0) > 0 ? '#38bdf8' : '#fb7185'} />;
              if (f.kind === 'power' || f.kind === 'box') return <circle key={i} cx={x} cy={y} r={f.kind === 'box' ? 15 : 24} fill="#fde047" stroke="#ffffff" strokeWidth={6} />;
              return <circle key={i} cx={x} cy={y} r={14} fill="#fb7185" />;
            })}
            <path d={`M${400 * k} ${mid(400) - 88}V${mid(400) + 88}`} stroke="#ffffff" strokeWidth={22} strokeDasharray="16 12" />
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
    if (mode === 'shooting') {
      const map = buildOrbitMap(spec, safe);
      const k = 3600 / (map.length + 700);
      return {
        box: '-40 100 3680 520',
        art: (
          <>
            <rect x={-40} y={110} width={3680} height={500} rx={40} fill="#0d1f38" />
            {map.spawns.map((s, i) => {
              const x = (s.at + 200) * k;
              if (s.kind === 'coin') return <circle key={i} cx={x} cy={s.y} r={7} fill="#fde047" opacity={0.7} />;
              if (s.kind === 'rock') return <circle key={i} cx={x} cy={s.y} r={Math.min(30, s.r * 0.7)} fill="#7ba6cc" />;
              if (s.kind === 'mine') return <circle key={i} cx={x} cy={s.y} r={12} fill="none" stroke="#fb923c" strokeWidth={7} />;
              if (s.kind === 'well') return <circle key={i} cx={x} cy={s.y} r={34} fill="#050816" stroke="#c084fc" strokeWidth={9} />;
              if (s.kind === 'laser') return <path key={i} d={`M${x} 120V${s.y - s.gap / 2}M${x} ${s.y + s.gap / 2}V600`} stroke="#fb923c" strokeWidth={13} />;
              if (s.kind === 'power') return <circle key={i} cx={x} cy={s.y} r={26} fill="#fde047" stroke="#ffffff" strokeWidth={7} />;
              if (s.kind === 'pick') return <path key={i} d={`M${x} 120V350M${x} 370V600`} stroke={accent} strokeWidth={17} />;
              return <circle key={i} cx={x} cy={s.y} r={s.foe === 'carrier' ? 36 : s.foe === 'bomber' || s.foe === 'turret' ? 21 : 14} fill="#fb7185" />;
            })}
            {boss && <circle cx={3480} cy={360} r={74} fill="#f43f5e" stroke="#fde047" strokeWidth={14} />}
            {!boss && <circle cx={3540} cy={360} r={66} fill="none" stroke="#34d399" strokeWidth={18} />}
            <path d="M0 322L74 360L0 398Z" fill="#e0f2fe" />
          </>
        ),
      };
    }
    // Seen from above: the lanes run left to right
    const course = new DashCourse(spec, level.dailySeed ?? level.layoutSeed ?? 5000 + spec, safe);
    course.extendTo(course.finishS);
    const k = 3600 / course.finishS;
    const at = (lane: number) => 300 + lane * 118;
    const color = { hurdle: '#fbbf24', crate: '#d9a066', beam: '#fbbf24', wall: '#a5d8f8', boulder: '#fb7185', wolf: '#fb7185', express: '#f43f5e' } as Record<string, string>;
    return {
      box: '-40 220 3680 400',
      art: (
        <>
          {Array.from({ length: DASH_LANES }, (_, i) => <rect key={i} x={-40} y={at(i) - 55} width={3680} height={110} fill="#2b4568" />)}
          {course.items.map((i, n) => {
            const x = i.s * k;
            const y = at(i.lane);
            if (i.kind === 'coin') return n % 3 ? null : <circle key={n} cx={x} cy={y} r={8} fill="#fde047" opacity={0.75} />;
            if (i.kind === 'power') return <circle key={n} cx={x} cy={y} r={26} fill="#fde047" stroke="#ffffff" strokeWidth={7} />;
            if (i.kind === 'pit') return <rect key={n} x={x} y={y - 50} width={Math.max(14, i.len * k)} height={100} fill="#050c18" />;
            if (i.kind === 'sled') return <rect key={n} x={x} y={y - 42} width={Math.max(14, i.len * k)} height={84} rx={8} fill={accent} />;
            return <rect key={n} x={x - 8} y={y - 40} width={i.kind === 'express' ? 34 : 17} height={80} rx={7} fill={color[i.kind]} />;
          })}
          {boss && <circle cx={3600 * 0.45} cy={418} r={70} fill="#f43f5e" stroke="#fde047" strokeWidth={14} />}
          <circle cx={6} cy={at(1)} r={36} fill="#e0f2fe" />
          <path d="M3590 245V595" stroke="#34d399" strokeWidth={22} />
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
