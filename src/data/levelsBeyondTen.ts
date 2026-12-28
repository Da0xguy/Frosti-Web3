import type { BossConfig, LevelObjectiveType, ProgressionGameKey, SignatureMechanicId } from '../types';
import type { LevelVarietyBlueprint } from './levelThemesAndVariety';

/** Levels 11 to 30 of every game: where they happen, what is special, and who waits at the end. */

type GameKey = ProgressionGameKey;
type ThemeId = LevelVarietyBlueprint['themeId'];
type Row = [
  title: string, theme: ThemeId, objective: LevelObjectiveType, mechanic: SignatureMechanicId,
  label: string, tip: string, landmark: string, hazard: string, wind?: number,
];

const ROWS: Record<GameKey, Row[]> = {
  frostwell3d: [
    ['The Thawing Road', 'dawn_village', 'collect', 'none', 'Two Cold Hearths', 'Gather all the wood before you light either hearth.', 'South Road', 'Warden Patrols'],
    ['Kite in the Gale', 'storm_canyon', 'extraction', 'wind_gusts', 'Gale Rescue', 'Wait out a gust before a long jump. Pip copies your route.', 'Gale Cliffs', 'Strong Gusts', 0.8],
    ['Clockwork Steeple', 'neon_arcade', 'collect', 'moving_obstacles', 'Steeple Climb', 'The lifts keep time. Step on as they pass your feet.', 'Clock Steeple', 'Long Falls'],
    ['Choir of Glass', 'ice_cave_tunnel', 'collect', 'thin_ice', 'Five Runes on Ice', 'Brake early on ice. Read the dots before you strike a rune.', 'Glass Choir', 'Slick Floors'],
    ['The Ember Maw', 'volcanic_vents', 'boss_battle', 'boss_chase', 'Boss · Ember Tusk', 'Stay near the middle so you can jump the slam either way.', 'Ember Maw', 'Vents and Boulders'],
    ['Span of Lights', 'aurora_ridge', 'extraction', 'moving_obstacles', 'Long Bridge', 'One timber hides above each camp. The bridge needs all four.', 'Aurora Span', 'Swaying Floats'],
    ['Lanterns Out', 'blizzard_night', 'collect', 'night_visibility', 'Dying Lanterns', 'Clear the path first, then light all three in one run.', 'Lantern Row', 'Darkness'],
    ['Five Falling Stars', 'orbital_space', 'extraction', 'low_gravity_jumps', 'Star Keepers', 'Hang in the air and strike keepers from above.', 'Star Shards', 'Wide Chasms'],
    ['The Lake Gives Way', 'frozen_lake', 'collect', 'crumbling_ice', 'Breaking Floes', 'Never stop on a floe. Pick herbs on the move.', 'Broken Lake', 'Breaking Floes'],
    ['The Herald’s Gate', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Boss · Winter Herald', 'Keep your hero move for the last phase.', 'Herald’s Gate', '3-Phase Boss'],
    ['Village Under Siege', 'dawn_village', 'survival', 'none', 'Six Captains', 'Captains glow. Thin out their packs first.', 'Broken Palisade', 'Captain Packs'],
    ['Four Winds', 'storm_canyon', 'collect', 'wind_gusts', 'Four Torches', 'Four torches, forty seconds. Do not stop to fight.', 'Wind Altar', 'Fierce Gusts', 0.95],
    ['Furnace Ladder', 'volcanic_vents', 'collect', 'steam_vents', 'Furnace Climb', 'Vents breathe in a rhythm. Count it, then go.', 'Old Furnace', 'Steam and Boulders'],
    ['Lost in the Glow', 'neon_arcade', 'extraction', 'night_visibility', 'There and Back', 'The way home is the same road with fresh trouble. Save a heal.', 'Glow Market', 'Stalkers'],
    ['Heart of the Hollow', 'ice_cave_tunnel', 'boss_battle', 'thin_ice', 'Boss · Hollow Queen', 'She slides as much as you do. Strike as she turns.', 'Hollow Throne', 'Slick Arena'],
    ['Six Songs', 'aurora_ridge', 'collect', 'shortcut_gate', 'Six Runes', 'A wrong rune resets all six. Find them all, then start.', 'Singing Stones', 'Golem Guards'],
    ['Midnight Timber', 'blizzard_night', 'extraction', 'night_visibility', 'Bridge in the Dark', 'Listen for wolves. Your lamp shows them late.', 'Midnight Span', 'Darkness'],
    ['Where Gravity Ends', 'orbital_space', 'collect', 'low_gravity_jumps', 'Star Gears', 'Long jumps need a run-up. Look before you leap.', 'Last Shard', 'Wide Chasms'],
    ['The Last Floe', 'frozen_lake', 'survival', 'crumbling_ice', 'Keepers and Fires', 'Break the keepers, then light the way for the others.', 'Last Floe', 'Breaking Floes'],
    ['Heart of Winter', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Final Boss · Heart of Winter', 'Everything you learned, one last time. Heal before the ring.', 'Winter’s Throne', 'Final Boss'],
  ],
  buggy3d: [
    ['Sunrise Sprint', 'dawn_village', 'standard_race', 'none', 'Six-Car Grid', 'Six rivals start ahead of you. Take the outside early.', 'Sunrise Arch', 'Heavy Traffic'],
    ['Lava Clock', 'volcanic_vents', 'time_attack', 'steam_vents', 'Vents on the Clock', 'Every checkpoint counts. Do not chase coins off your line.', 'Lava Gate', 'Erupting Vents'],
    ['Crystal Heist', 'ice_cave_tunnel', 'collect', 'thin_ice', 'Coins on Ice', 'Pick your coin lane before the ice starts.', 'Crystal Vault', 'Sheet Ice'],
    ['Gale Knockout', 'storm_canyon', 'elimination', 'wind_gusts', 'Windy Knockout', 'Steer against the wind. Last over the line is out.', 'Gale Gorge', 'Crosswinds', 1.1],
    ['Eclipse Duel', 'orbital_space', 'chase', 'low_gravity_jumps', 'Boss · Eclipse Rider', 'You float for ages here. Line up your landing lane in the air.', 'Eclipse Ring', 'Huge Crevasses'],
    ['Aurora Switchback', 'aurora_ridge', 'standard_race', 'moving_obstacles', 'Barrel Switchback', 'Barrels swing wide on bends. Hug the inside.', 'Switchback Pass', 'Rolling Barrels'],
    ['Neon Rush Hour', 'neon_arcade', 'time_attack', 'shortcut_gate', 'Gate to Gate', 'Gates are your clock. Miss two and you are behind.', 'Neon Mile', 'Tight Gates'],
    ['Thin Ice Fortune', 'frozen_lake', 'collect', 'thin_ice', 'Lake Coin Run', 'The lake cracks after lap one. Bank coins early.', 'Fortune Pier', 'Cracking Lake'],
    ['Whiteout Survivors', 'blizzard_night', 'elimination', 'night_visibility', 'Night Knockout', 'Rivals are your headlights. Follow, then pass.', 'Whiteout Pass', 'Darkness'],
    ['Crimson Crown', 'monarch_citadel', 'chase', 'boss_chase', 'Boss · Crimson Duke', 'The Duke mines the racing line. Pass on the outside.', 'Crimson Gate', 'Mines and Cracks'],
    ['Avalanche Alley', 'storm_canyon', 'standard_race', 'moving_obstacles', 'Log Slides', 'Logs come three rows at a time. Hop each one, then steer.', 'Avalanche Alley', 'Log Slides'],
    ['Zero-G Clock', 'orbital_space', 'time_attack', 'low_gravity_jumps', 'Floating Clock', 'Air time is slow time. Skip a flip when the clock is red.', 'Zero Ring', 'Huge Crevasses'],
    ['Furnace Fortune', 'volcanic_vents', 'collect', 'steam_vents', 'Coins and Craters', 'Coins arc over the gaps. Take the ramp in their lane.', 'Furnace Bend', 'Vents and Gaps'],
    ['Last One Standing', 'ice_cave_tunnel', 'elimination', 'thin_ice', 'Ice Knockout', 'Four laps, four cuts. Save nitro for each line.', 'Echo Tunnel', 'Sheet Ice'],
    ['Phantom Returns', 'neon_arcade', 'chase', 'boss_chase', 'Boss · Phantom Prime', 'It learned your tricks. Hit it on ramps, where it cannot dodge.', 'Prime Circuit', 'Mines and Gates'],
    ['Dawn Demolition', 'dawn_village', 'standard_race', 'none', 'Armed Grid', 'Everyone is armed. Save an Ice Bubble for the last lap.', 'Demolition Row', 'Armed Rivals'],
    ['Midnight Minutes', 'blizzard_night', 'time_attack', 'night_visibility', 'Dark Clock', 'Learn lap one. Laps two to four are from memory.', 'Midnight Mile', 'Darkness'],
    ['Skyline Jackpot', 'aurora_ridge', 'collect', 'wind_gusts', 'Windy Jackpot', 'Wind drags you off coin lines. Correct early.', 'Skyline Bridge', 'Crosswinds', 1.3],
    ['Seven Down', 'frozen_lake', 'elimination', 'thin_ice', 'Seven-Car Knockout', 'Seven rivals, one survivor. Bump them on the ice.', 'Final Lake', 'Cracks and Ice'],
    ['The Winter Crown', 'monarch_citadel', 'chase', 'boss_chase', 'Final Boss · Frost Emperor', 'Four laps. Keep your hero move for the last one.', 'Emperor’s Gate', 'Everything'],
  ],
  beanRaid2d: [
    ['Back to the Docks', 'dawn_village', 'extraction', 'none', 'Reinforced Docks', 'They doubled the guard. Take the high road first.', 'Dock Towers', 'Twin Guards'],
    ['Conveyor Nine', 'volcanic_vents', 'time_attack', 'steam_vents', 'Hot Conveyor', 'Fuel barrels do your work for you. Shoot from range.', 'Conveyor Nine', 'Fuel Barrels'],
    ['Glass Armory', 'ice_cave_tunnel', 'extraction', 'thin_ice', 'Frozen Armory', 'Slide into cover. Stopping takes a while here.', 'Glass Armory', 'Slick Floors'],
    ['Blackout Block', 'blizzard_night', 'collect', 'night_visibility', 'Lights Out', 'Muzzle flashes give guards away. Shoot at the light.', 'Dead Lamps', 'Darkness'],
    ['Crane Titan', 'storm_canyon', 'boss_battle', 'wind_gusts', 'Boss · Crane Titan', 'The wind moves both of you. Fire when it pushes the Titan in.', 'Titan Crane', 'Gusts and Slams', 0.55],
    ['Orbital Customs', 'orbital_space', 'extraction', 'low_gravity_jumps', 'Floating Checkpoint', 'Jump over whole squads and land behind them.', 'Customs Deck', 'Crossfire'],
    ['Neon Stockade', 'neon_arcade', 'collect', 'moving_obstacles', 'Pulsing Lasers', 'Lasers blink. Count two beats, then walk through.', 'Stockade Row', 'Laser Pulses'],
    ['Frozen Freight', 'frozen_lake', 'time_attack', 'thin_ice', 'Freight on Ice', 'Dive between crates to keep your speed.', 'Freight Yard', 'Mines on Ice'],
    ['Signal Tower', 'aurora_ridge', 'extraction', 'shortcut_gate', 'Tower to Tower', 'Three towers, three snipers. Clear the top before you drop.', 'Signal Tower', 'High Snipers'],
    ['The Warden’s Vault', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Boss · Vault Warden', 'Its shield drops right after a volley. That is your turn.', 'Red Vault', '3-Phase Boss'],
    ['Dawn Raid', 'dawn_village', 'time_attack', 'none', 'Fast Raid', 'The clock is the enemy. Leave stragglers behind.', 'Morning Gate', 'Tight Clock'],
    ['Storm Drain', 'storm_canyon', 'collect', 'wind_gusts', 'Windswept Walls', 'Do not jump mid-gust near a laser.', 'Storm Drain', 'Fierce Gusts', 0.75],
    ['Black Ice Depot', 'blizzard_night', 'extraction', 'night_visibility', 'Dark Depot', 'Clear each ledge before the lane beneath it.', 'Black Depot', 'Darkness'],
    ['Core Meltdown', 'volcanic_vents', 'time_attack', 'steam_vents', 'Meltdown', 'Everything explodes. Keep it between you and them.', 'Melting Core', 'Chain Blasts'],
    ['Twin Fang', 'ice_cave_tunnel', 'boss_battle', 'thin_ice', 'Boss · Twin Fang', 'Fang dashes, then slides past. Turn and hit its back.', 'Fang Cavern', 'Slick Arena'],
    ['Star Prison', 'orbital_space', 'extraction', 'low_gravity_jumps', 'Prison Break', 'You are an easy target in the air. Shoot before you jump.', 'Star Prison', 'Heavy Volleys'],
    ['Aurora Lockdown', 'aurora_ridge', 'collect', 'moving_obstacles', 'Full Lockdown', 'Lasers and mines share a lane now. Take ledges when you can.', 'Lockdown Hall', 'Laser Mazes'],
    ['Deep Freeze', 'frozen_lake', 'extraction', 'thin_ice', 'Deep Freeze', 'Dash cancels a slide. Use it at the mine rows.', 'Deep Dock', 'Mine Rows'],
    ['Midnight Syndicate', 'neon_arcade', 'time_attack', 'moving_obstacles', 'Syndicate HQ', 'The whole crew is here. Weapon boost first, fight second.', 'Syndicate HQ', 'Everyone'],
    ['The Last Stand', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Final Boss · Shadow Tsar', 'Three phases, no mercy. Keep Slow-mo for the red rings.', 'Tsar’s Hall', 'Final Boss'],
  ],
  roomEscape2d: [
    ['Second Shift', 'dawn_village', 'escape', 'none', 'Six Clues Again', 'Plan a loop. Backtracking costs more than fighting.', 'Shift Board', 'More Imposters'],
    ['Pressure Drop', 'storm_canyon', 'time_attack', 'wind_gusts', 'Broken Vents', 'Drafts push you off ledges. Hug the ladder side.', 'Vent Hub', 'Strong Drafts', 0.6],
    ['Boiler Heart', 'volcanic_vents', 'escape', 'steam_vents', 'Boiler Deck', 'Shock wires never sleep. Jump them, always.', 'Main Boiler', 'Live Wires'],
    ['Star Dock', 'orbital_space', 'collect', 'low_gravity_jumps', 'Floating Dock', 'Skip broken ladders by floating up the ledges.', 'Star Dock', 'Drifting Mines'],
    ['The Mimic', 'neon_arcade', 'boss_battle', 'boss_chase', 'Boss · The Mimic', 'Collect every clue before you go down to its deck.', 'Mirror Room', 'Ambush Boss'],
    ['Frozen Pipes', 'frozen_lake', 'escape', 'thin_ice', 'Iced Corridors', 'Let go early and slide onto the ladder.', 'Pipe Gallery', 'Slick Floors'],
    ['Dead Channel', 'aurora_ridge', 'collect', 'shortcut_gate', 'Seven Clues', 'Radar first, then move. The clues are far apart.', 'Dead Relay', 'Wide Search'],
    ['Lights Out, Deck Two', 'blizzard_night', 'escape', 'night_visibility', 'Blackout', 'Lasers still glow in the dark. Follow the glow around.', 'Dark Deck', 'Darkness'],
    ['Crystal Quarantine', 'ice_cave_tunnel', 'time_attack', 'moving_obstacles', 'Quarantine', 'Walk behind a laser, never towards it.', 'Quarantine Ward', 'Laser Sweeps'],
    ['Warden’s Shadow', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Boss · Shadow Warden', 'It guards the airlock. Bring your hero move, fully charged.', 'Shadow Lock', '3-Phase Boss'],
    ['Morning Alarm', 'dawn_village', 'time_attack', 'none', 'Alarm Run', 'The alarm brings them to you. Fight on ladders’ edges.', 'Alarm Room', 'Tight Clock'],
    ['Reactor Rain', 'volcanic_vents', 'collect', 'steam_vents', 'Overheating Core', 'Shoot mines from a deck above.', 'Hot Reactor', 'Mines and Wires'],
    ['Eight Locks', 'neon_arcade', 'escape', 'moving_obstacles', 'Eight Clues', 'Eight clues, one good route. Check the mini-map now.', 'Lock Array', 'Laser Maze'],
    ['Whisper Deck', 'blizzard_night', 'collect', 'night_visibility', 'Quiet and Dark', 'Radar shows clues through walls. Use it on every deck.', 'Whisper Deck', 'Darkness'],
    ['The Hive', 'ice_cave_tunnel', 'boss_battle', 'thin_ice', 'Boss · Hive Mother', 'She slides after a charge. That is your opening.', 'The Hive', 'Slick Arena'],
    ['Hull Breach', 'storm_canyon', 'escape', 'wind_gusts', 'Hull Breach', 'Hold on to ladders when the wind rises.', 'Torn Hull', 'Fierce Drafts', 0.85],
    ['Orbit Decay', 'orbital_space', 'time_attack', 'low_gravity_jumps', 'Falling Station', 'Falling is slow. Use dash to get down fast.', 'Decay Ring', 'Tight Clock'],
    ['Cold Storage', 'frozen_lake', 'collect', 'thin_ice', 'Cold Storage', 'Traps sit where you would slide. Stop one step early.', 'Cold Vault', 'Trap Rows'],
    ['Last Transmission', 'aurora_ridge', 'escape', 'moving_obstacles', 'Final Relay', 'Ten imposters on board. Fight one deck at a time.', 'Final Relay', 'Ten Imposters'],
    ['Abandon Ship', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Final Boss · Station Mind', 'Every trap, every clue, then the Mind. Go steady.', 'Mind Core', 'Final Boss'],
  ],
  glacierRun2d: [
    ['Second Wind', 'dawn_village', 'time_attack', 'none', 'Fast Start', 'It starts at full speed. Look two rows ahead.', 'Fast Pines', 'Express Sleds'],
    ['Thunder Shelf', 'storm_canyon', 'survival', 'none', 'Walls and Gates', 'Walls close two lanes and a gate waits in the third.', 'Thunder Shelf', 'Ice Walls'],
    ['Ember Steps', 'volcanic_vents', 'time_attack', 'steam_vents', 'Rolling Rocks', 'Boulders come at you. Jump late, or strike them.', 'Ember Steps', 'Boulders'],
    ['Lantern Drift', 'blizzard_night', 'collect', 'night_visibility', 'Night Yard', 'Coins mark the safe lane in the dark.', 'Lantern Yard', 'Darkness'],
    ['Sky Serpent', 'orbital_space', 'boss_battle', 'low_gravity_jumps', 'Boss · Sky Serpent', 'You float over its boulders. Strike while you are in the air.', 'Serpent Coil', 'Floating Boss'],
    ['Glass Road', 'ice_cave_tunnel', 'time_attack', 'thin_ice', 'Slick Yard', 'Start each lane change one row early.', 'Glass Road', 'Sleds on Ice'],
    ['Neon Limbo', 'neon_arcade', 'collect', 'none', 'Duck and Jump', 'Gate, barrier, gate. Keep the beat.', 'Neon Limbo', 'Gate Rows'],
    ['Wolf Ribbon', 'aurora_ridge', 'survival', 'none', 'Wolf Packs', 'Wolves break with one strike. Save your jump.', 'Ribbon Road', 'Wolves'],
    ['Shatter Bay', 'frozen_lake', 'time_attack', 'crumbling_ice', 'Broken Lake', 'Holes and fast sleds share the ice. Read the lights first.', 'Shatter Bay', 'Holes and Sleds'],
    ['Frost Colossus', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Boss · Frost Colossus', 'It covers two lanes each throw. Move to the free one, then strike.', 'Colossus Gate', '3-Phase Boss'],
    ['Wolf Mile', 'dawn_village', 'survival', 'none', 'Wolf Mile', 'Hold your weapon button when a pack fills the road.', 'Wolf Mile', 'Wolves and Sleds'],
    ['Comet Trail', 'orbital_space', 'collect', 'low_gravity_jumps', 'Comet Hops', 'One jump clears any hole here. Keep the second one.', 'Comet Trail', 'Holes Everywhere'],
    ['Cinder Slide', 'volcanic_vents', 'time_attack', 'steam_vents', 'Boulder Rush', 'Nothing but boulders. Jump on the last beat.', 'Cinder Slide', 'Boulder Rows'],
    ['Howl at Midnight', 'blizzard_night', 'survival', 'night_visibility', 'Dark Walls', 'Walls appear late. Stay in the middle lane when unsure.', 'Black Canyon', 'Darkness'],
    ['Storm Drake', 'storm_canyon', 'boss_battle', 'boss_chase', 'Boss · Storm Drake', 'Fight between the holes. Do not follow it into one.', 'Drake’s Road', 'Boss and Holes'],
    ['Mirror Maze', 'ice_cave_tunnel', 'collect', 'thin_ice', 'Mirror Maze', 'Walls on ice. Find the open lane before you slide into it.', 'Mirror Maze', 'Walls on Ice'],
    ['Skyline Panic', 'neon_arcade', 'time_attack', 'none', 'Rush Hour', 'Roofs are safer than the road. Take every ramp.', 'Panic Skyline', 'Sled Traffic'],
    ['Broken Aurora', 'aurora_ridge', 'survival', 'none', 'Low and High', 'Slide, then jump at once. A slide ends when you leap.', 'Broken Ridge', 'Gates and Boulders'],
    ['The Long Thaw', 'frozen_lake', 'time_attack', 'crumbling_ice', 'The Longest Run', 'Every lane has a fast sled sooner or later. Never settle.', 'Thaw Line', 'Express Rows'],
    ['Top of the World', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Final Boss · World Serpent', 'The last run and the last boss. Arrive with health.', 'World’s Peak', 'Final Boss'],
  ],
  shooter3d: [
    ['Ram Alley', 'dawn_village', 'extraction', 'none', 'Rams', 'A ram aims, waits, then charges. Move as it starts.', 'Ram Alley', 'Charging Rams'],
    ['Bomber Run', 'volcanic_vents', 'survival', 'none', 'Bombers', 'Bombers fire a full ring. Slip out between two shots.', 'Bomber Lane', 'Shot Rings'],
    ['Mine Garden', 'frozen_lake', 'collect', 'moving_obstacles', 'Mines', 'Shoot mines from range. The blast hits foes too.', 'Mine Garden', 'Drifting Mines'],
    ['Needle Gaps', 'neon_arcade', 'extraction', 'shortcut_gate', 'Tight Lasers', 'The gaps are small now. Keep your roll for a bad one.', 'Needle Gate', 'Tight Lasers'],
    ['The Comet King', 'orbital_space', 'boss_battle', 'boss_chase', 'Boss · Comet King', 'It calls rams in the last phase. Clear them first.', 'Comet Trail', 'Boss and Rams'],
    ['Carrier Down', 'storm_canyon', 'survival', 'none', 'Carriers', 'Carriers keep launching drones. Aim at the carrier.', 'Carrier Lane', 'Drone Swarms'],
    ['Event Horizon', 'ice_cave_tunnel', 'extraction', 'none', 'Black Hole Field', 'Fly the edges. The middle pulls from both sides.', 'Event Horizon', 'Black Holes'],
    ['Guarded Gold', 'aurora_ridge', 'collect', 'none', 'Armed Coins', 'Clear the guns before you follow the coins.', 'Gold Belt', 'Turrets and Snipers'],
    ['Lights Off', 'blizzard_night', 'extraction', 'night_visibility', 'Night Flight', 'You see what your lamp hits. Listen for the rest.', 'Dark Mile', 'Darkness'],
    ['The Dreadnought', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Boss · Dreadnought', 'Arrive with a full crew. It takes a lot of hits.', 'Iron Gate', '3-Phase Boss'],
    ['Full Squadron', 'dawn_village', 'survival', 'none', 'Squadrons', 'Every foe you know, in one sky. Keep the chain alive.', 'Morning Front', 'Mixed Squadrons'],
    ['Rock Storm', 'volcanic_vents', 'extraction', 'moving_obstacles', 'Rock Storm', 'Shoot a tunnel through the rocks and stay in it.', 'Ember Storm', 'Rocks Everywhere'],
    ['Bodyguards', 'neon_arcade', 'collect', 'none', 'Guarded Coins', 'The coins are bait. Watch the red lines.', 'Neon Vault', 'Snipers and Bombers'],
    ['Sliding Gaps', 'storm_canyon', 'extraction', 'shortcut_gate', 'Moving Lasers', 'Follow the gap as it moves. Do not wait for it.', 'Sliding Gate', 'Moving Lasers'],
    ['The Star Hydra', 'aurora_ridge', 'boss_battle', 'boss_chase', 'Boss · Star Hydra', 'Its spiral turns slowly. Turn with it.', 'Hydra Nebula', '3-Phase Boss'],
    ['No Quiet Sky', 'frozen_lake', 'survival', 'none', 'Endless Waves', 'Do not chase. Let them fly into your fire.', 'Loud Sky', 'Nonstop Waves'],
    ['Bent Light', 'ice_cave_tunnel', 'extraction', 'shortcut_gate', 'Pull and Beam', 'Black holes drag you off the gap. Line up early.', 'Bent Light', 'Holes and Lasers'],
    ['The Richest Sky', 'orbital_space', 'collect', 'none', 'Big Money', 'The magnet yeti is worth a detour here.', 'Rich Belt', 'Carriers and Guns'],
    ['The Long Way Home', 'blizzard_night', 'extraction', 'night_visibility', 'The Longest Flight', 'A long, dark flight. Save the heal for the second half.', 'Long Dark', 'Everything'],
    ['The Void Yeti', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Final Boss · Void Yeti', 'Everything you learned, one last time. Keep your crew alive.', 'The Void', 'Final Boss'],
  ],
};

const LAYOUT_PREFIX: Record<GameKey, [string, number]> = {
  frostwell3d: ['quest', 1100], buggy3d: ['race', 6100], beanRaid2d: ['raid', 3100], roomEscape2d: ['esc', 4100], glacierRun2d: ['run', 5100], shooter3d: ['orbit', 7100],
};

export const titlesBeyondTen = (game: GameKey): string[] => ROWS[game].map((r) => r[0]);

export const blueprintsBeyondTen = (game: GameKey): LevelVarietyBlueprint[] =>
  ROWS[game].map(([, themeId, objectiveType, mechanic, mechanicLabel, introTip, landmark, hazard, windStrength], i) => ({
    layoutId: `${LAYOUT_PREFIX[game][0]}_${i + 11}`,
    layoutSeed: LAYOUT_PREFIX[game][1] + i + 11,
    themeId, objectiveType, mechanic, mechanicLabel, introTip, windStrength,
    landmarks: [landmark],
    hazards: [hazard],
    difficulty: i + 11,
    iceCoverage: mechanic === 'thin_ice' ? 0.5 : undefined,
  }));

type BossRow = [name: string, title: string, maxHp: number, attacks: [string, string, string], accentHex: string];

/** Bosses of levels 15, 20, 25 and 30. */
const BOSSES: Record<GameKey, BossRow[]> = {
  frostwell3d: [
    ['Ember Tusk', 'Furnace of the Maw', 920, ['Ember Slam', 'Lava Rush', 'Rockfall'], '#fb923c'],
    ['Winter Herald', 'Voice of the Long Night', 1060, ['Herald’s Ring', 'Frost Meteor', 'Final Verse'], '#f43f5e'],
    ['Hollow Queen', 'She Who Sleeps in Glass', 1200, ['Glass Wave', 'Shard Storm', 'Queen’s Charge'], '#c084fc'],
    ['Heart of Winter', 'The Cold Itself', 1400, ['Endless Frost', 'Falling Sky', 'Last Winter'], '#7dd3fc'],
  ],
  buggy3d: [
    ['Eclipse Rider', 'Champion of the Dark Ring', 590, ['Shadow Boost', 'Mine Rain', 'Eclipse Dash'], '#a78bfa'],
    ['Crimson Duke', 'Lord of the Red Road', 660, ['Duke’s Cut', 'Mine Rain', 'Red Mist'], '#f43f5e'],
    ['Phantom Prime', 'Back With a Better Engine', 730, ['Prime Surge', 'Mine Rain', 'Afterburn'], '#e879f9'],
    ['Frost Emperor', 'Undefeated Since the Ice Age', 820, ['Royal Boost', 'Mine Rain', 'Absolute Zero'], '#7dd3fc'],
  ],
  beanRaid2d: [
    ['Crane Titan', 'Dockyard Heavy', 730, ['Hook Slam', 'Twin Burst', 'Titan Rush'], '#fbbf24'],
    ['Vault Warden', 'Keeper of the Red Vault', 820, ['Shield Volley', 'Air Strike', 'Lockdown'], '#f43f5e'],
    ['Twin Fang', 'Hunter in the Ice', 910, ['Fang Dash', 'Ice Burst', 'Double Bite'], '#67e8f9'],
    ['Shadow Tsar', 'Head of the Syndicate', 1050, ['Tsar’s Volley', 'Night Strike', 'Last Order'], '#c084fc'],
  ],
  roomEscape2d: [
    ['The Mimic', 'It Looks Like Your Friend', 680, ['Copycat Rush', 'False Lights', 'Mirror Burst'], '#e879f9'],
    ['Shadow Warden', 'Last Guard of the Airlock', 760, ['Thermal Sweep', 'Lockdown', 'Shadow Step'], '#f43f5e'],
    ['Hive Mother', 'She Built the Vents', 850, ['Hive Charge', 'Swarm Pulse', 'Frost Brood'], '#a3e635'],
    ['Station Mind', 'The Voice on Every Speaker', 980, ['System Purge', 'Red Alert', 'Total Shutdown'], '#22d3ee'],
  ],
  glacierRun2d: [
    ['Sky Serpent', 'Coiled Around the Stars', 1550, ['Star Throw', 'Double Throw', 'Comet Rain'], '#a78bfa'],
    ['Frost Colossus', 'The Mountain Stood Up', 1700, ['Icicle Throw', 'Double Throw', 'Avalanche'], '#f43f5e'],
    ['Storm Drake', 'Thunder With Wings', 1850, ['Thunder Throw', 'Double Throw', 'Storm Rush'], '#fbbf24'],
    ['World Serpent', 'Older Than the Ice', 2100, ['Quake Throw', 'Double Throw', 'Last Breath'], '#7dd3fc'],
  ],
  shooter3d: [
    ['Comet King', 'Rider of the Long Tail', 2800, ['Comet Fan', 'Ring Burst', 'Ram Call'], '#fb923c'],
    ['Dreadnought', 'A Fortress With Engines', 3300, ['Broadside', 'Ring Burst', 'Spiral Storm'], '#f43f5e'],
    ['Star Hydra', 'Three Heads, One Hunger', 3900, ['Hydra Fan', 'Star Rings', 'Triple Spiral'], '#a3e635'],
    ['Void Yeti', 'The Other Side of the Sky', 4800, ['Void Fan', 'Dark Rings', 'Last Light'], '#c084fc'],
  ],
};

export function bossBeyondTen(game: GameKey, level: number): BossConfig {
  const [name, title, maxHp, attackPatterns, accentHex] = BOSSES[game][level / 5 - 3];
  return { id: name.toLowerCase().replace(/[^a-z]+/g, '_'), name, title, maxHp, phases: 3, attackPatterns, accentHex };
}
