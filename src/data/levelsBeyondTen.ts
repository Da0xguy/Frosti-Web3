import type { BossConfig, LevelObjectiveType, ProgressionGameKey, SignatureMechanicId } from '../types';
import type { LevelVarietyBlueprint } from './levelThemesAndVariety';

/** Levels 11 to 30 of every game: where they happen, what is special, and who waits at the end. */

type GameKey = Exclude<ProgressionGameKey, 'shooter3d'>;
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
    ['Dawn Demolition', 'dawn_village', 'standard_race', 'none', 'Armed Grid', 'Everyone is armed. A shield is worth more than a coin.', 'Demolition Row', 'Armed Rivals'],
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
    ['The Last Bean', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Final Boss · Shadow Tsar', 'Three phases, no mercy. Keep Slow-mo for the red rings.', 'Tsar’s Hall', 'Final Boss'],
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
    ['Second Wind', 'dawn_village', 'time_attack', 'none', 'Full Speed', 'It starts at top speed. Look two platforms ahead.', 'Fast Pines', 'Pure Speed'],
    ['Thunder Shelf', 'storm_canyon', 'survival', 'wind_gusts', 'Storm Winds', 'A headwind shortens your jump. Save the double.', 'Thunder Shelf', 'Strong Gusts', 0.8],
    ['Ember Steps', 'volcanic_vents', 'time_attack', 'steam_vents', 'Rockfall', 'Boulders land on their shadow. Jump late.', 'Ember Steps', 'Falling Rocks'],
    ['Lantern Drift', 'blizzard_night', 'collect', 'night_visibility', 'Night Sprint', 'Coins mark the safe line in the dark.', 'Lantern Drift', 'Darkness'],
    ['Sky Serpent', 'orbital_space', 'boss_battle', 'low_gravity_jumps', 'Boss · Sky Serpent', 'You hang longer than its shots do. Jump late.', 'Serpent Coil', 'Floating Boss'],
    ['Glass Stairs', 'ice_cave_tunnel', 'time_attack', 'thin_ice', 'Glass Stairs', 'Short steps, all uphill. Tap jump, do not hold.', 'Glass Stairs', 'Short Ledges'],
    ['Neon Freefall', 'neon_arcade', 'collect', 'shortcut_gate', 'Long Drop', 'Going down is faster than it looks. Slide early.', 'Neon Drop', 'Fast Descent'],
    ['Ribbon Bridge', 'aurora_ridge', 'survival', 'moving_obstacles', 'Icicle Bridge', 'Slide, jump, slide. The icicles keep a beat.', 'Ribbon Bridge', 'Icicle Rows'],
    ['Shatter Bay', 'frozen_lake', 'time_attack', 'crumbling_ice', 'Shatter Ice', 'Every ledge is falling. Do not wait for coins.', 'Shatter Bay', 'Crumbling Ice'],
    ['Frost Colossus', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Boss · Frost Colossus', 'Three phases, faster each time. Slide under the volleys.', 'Colossus Gate', '3-Phase Boss'],
    ['Wolf Mile', 'dawn_village', 'survival', 'none', 'Endless Mile', 'A long one. Heal late, not early.', 'Wolf Mile', 'Long Distance'],
    ['Comet Trail', 'orbital_space', 'collect', 'low_gravity_jumps', 'Comet Hops', 'One jump clears most canyons here. Keep the second for the rest.', 'Comet Trail', 'Wide Canyons'],
    ['Cinder Slide', 'volcanic_vents', 'time_attack', 'steam_vents', 'Cinder Slide', 'Boulders on a downhill. Watch the sky, not your feet.', 'Cinder Slide', 'Rocks at Speed'],
    ['Howl at Midnight', 'blizzard_night', 'survival', 'night_visibility', 'Black Canyon', 'You will hear boulders before you see them.', 'Black Canyon', 'Dark Canyons'],
    ['Storm Drake', 'storm_canyon', 'boss_battle', 'wind_gusts', 'Boss · Storm Drake', 'Fight the Drake between gusts.', 'Drake’s Perch', 'Gusts and Volleys', 0.7],
    ['Mirror Maze', 'ice_cave_tunnel', 'collect', 'thin_ice', 'Mirror Lifts', 'Lifts and ice together. Land in the middle.', 'Mirror Maze', 'Moving Ledges'],
    ['Skyline Panic', 'neon_arcade', 'time_attack', 'moving_obstacles', 'Skyline Panic', 'No flat ground for half the run. Keep a rhythm.', 'Panic Skyline', 'Islands Only'],
    ['Broken Aurora', 'aurora_ridge', 'survival', 'crumbling_ice', 'Falling Ridge', 'Crumbling ledges on a climb. Never look back.', 'Broken Ridge', 'Crumbling Climb'],
    ['The Long Thaw', 'frozen_lake', 'time_attack', 'crumbling_ice', 'The Long Thaw', 'The longest run in the game. Breathe on the bridges.', 'Thaw Line', 'Everything Falls'],
    ['Top of the World', 'monarch_citadel', 'boss_battle', 'boss_chase', 'Final Boss · World Serpent', 'The last climb and the last boss. Arrive with health.', 'World’s Peak', 'Final Boss'],
  ],
};

const LAYOUT_PREFIX: Record<GameKey, [string, number]> = {
  frostwell3d: ['quest', 1100], buggy3d: ['race', 6100], beanRaid2d: ['raid', 3100], roomEscape2d: ['esc', 4100], glacierRun2d: ['run', 5100],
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
    ['Sky Serpent', 'Coiled Around the Stars', 1550, ['Star Volley', 'Coil Rush', 'Comet Rain'], '#a78bfa'],
    ['Frost Colossus', 'The Mountain Stood Up', 1700, ['Icicle Rain', 'Colossus Stomp', 'Avalanche'], '#f43f5e'],
    ['Storm Drake', 'Thunder With Wings', 1850, ['Gale Push', 'Thunder Volley', 'Drake Dive'], '#fbbf24'],
    ['World Serpent', 'Older Than the Ice', 2100, ['World Quake', 'Crystal Volley', 'Last Breath'], '#7dd3fc'],
  ],
};

export function bossBeyondTen(game: GameKey, level: number): BossConfig {
  const [name, title, maxHp, attackPatterns, accentHex] = BOSSES[game][level / 5 - 3];
  return { id: name.toLowerCase().replace(/[^a-z]+/g, '_'), name, title, maxHp, phases: 3, attackPatterns, accentHex };
}
