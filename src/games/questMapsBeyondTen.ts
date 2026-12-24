import type { Build, QuestGoal } from './questMaps';

/** Frostwell maps 11 to 30. Distances follow the same jump limits as the first ten. */
export const MAPS_BEYOND_TEN: ((b: Build) => QuestGoal[])[] = [
  // 11 · South road: firewood for two hearths
  (b) => {
    b.land(1000).prop('cabin', 480).npc('oren', 'Elder Oren', 'walrus', 620, 'Two hearths are cold on the south road. Four bundles should do it.').row(720, 0, 5).prop('lamp', 860);
    b.land(700, 70).foe('wolf', 340).foe('stalker', 540).item('firewood', 620).prop('pine', 160, 1.4);
    b.gap(180).land(760, 40).ledge(160, 115, 170).ledge(400, 225, 180).item('firewood', 490, 225).foe('warden', 460).foe('sentry', 620).spikes(260, 100);
    b.land(620, -70).save(80).brazier(300).foe('golem', 480).prop('cabin', 180, 0.9).power('shield', 180);
    b.islands(3, 125, 120, { sway: 60 }).land(700, 30).item('firewood', 380).foe('wolf', 260).foe('warden', 560).row(120, 0, 4);
    b.land(640, 90).boulder(120, 360).foe('stalker', 520).ledge(420, 115, 160).item('firewood', 500, 115).power('heal', 80);
    b.gap(200).land(900, -80).save(70).foe('golem', 300).foe('sentry', 200).brazier(560).prop('cabin', 680, 1.2).exit(800);
    return [
      { kind: 'talk', npc: 'oren', label: 'Talk to Elder Oren' },
      { kind: 'collect', item: 'firewood', count: 4, label: 'Gather firewood' },
      { kind: 'light', count: 2, label: 'Light both hearths' },
      { kind: 'exit', label: 'Rest at the south lodge' },
    ];
  },
  // 12 · Canyon steps in a gale, one way out
  (b) => {
    b.land(860).prop('tent', 460).npc('kora', 'Mama Kora', 'scallop', 600, 'Pip chased a kite up the gale cliffs. Bring him down the far side.').row(700, 0, 3);
    b.land(480, 90).foe('wolf', 260).foe('sentry', 400).prop('ruin', 120);
    b.gap(190).land(520, 80).foe('stalker', 260).spikes(360, 100).row(140, 0, 4);
    b.islands(3, 115, 115, { lift: 60 }).land(640, 60).save(70).foe('warden', 340).foe('stalker', 520).power('triple_shot', 160);
    b.land(720, 90).ledge(160, 115, 170).ledge(380, 225, 190).lost(470, 225).foe('sentry', 420, 225).foe('golem', 520);
    b.gap(200).land(560, -90).boulder(140, 330).foe('wolf', 460).power('heal', 80);
    b.gap(210).land(620, -60).save(60).foe('stalker', 300).foe('warden', 480).row(140, 0, 4);
    b.islands(3, 120, 120, { sway: 70 }).land(860, -80).foe('golem', 340).foe('sentry', 220).prop('tent', 640).exit(760);
    return [
      { kind: 'rescue', label: 'Find Pip on the gale cliffs' },
      { kind: 'exit', label: 'Lead Pip down the far side' },
    ];
  },
  // 13 · Clock steeple: two climbs with a crossing between them
  (b) => {
    b.land(800).prop('lamp', 460).npc('borin', 'Wright Borin', 'cetus', 580, 'The steeple stopped at midnight. Five gears, top to bottom.').row(660, 0, 3);
    b.land(1100, 0).prop('ruin', 160, 1.6).foe('golem', 560).foe('warden', 800).spikes(360, 130)
      .ledge(110, 115, 200).ledge(400, 225, 190, { sway: 50 }).ledge(700, 335, 210).ledge(430, 445, 200).ledge(140, 555, 210).ledge(430, 660, 220, { lift: 40 })
      .item('gear', 800, 335).foe('sentry', 520, 445).item('gear', 230, 555).foe('stalker', 220, 555).row(470, 660, 4).power('heal', 200, 115);
    b.gap(200).land(520, 60).save(60).foe('stalker', 320).boulder(130, 300);
    b.islands(4, 110, 120, { lift: 75 }).land(1000, 40).save(60).foe('golem', 460).foe('sentry', 700)
      .ledge(160, 115, 190).ledge(440, 225, 180, { lift: 40 }).ledge(720, 335, 200).ledge(460, 450, 200).item('gear', 820, 335).item('gear', 560, 450).foe('warden', 500, 450).power('mega_shot', 260, 115);
    b.gap(210).land(900, -60).foe('stalker', 260).foe('warden', 480).item('gear', 600).row(660, 0, 4).prop('lamp', 740).exit(800);
    return [
      { kind: 'collect', item: 'gear', count: 5, label: 'Recover the steeple gears' },
      { kind: 'exit', label: 'Wind the clock' },
    ];
  },
  // 14 · Glass cave: five runes on ice, out of order
  (b) => {
    b.land(780).prop('crystal', 420, 1.3).npc('oren', 'Elder Oren', 'walrus', 540, 'Five notes make the song. Count the dots and strike them in turn.').row(640, 0, 3);
    b.land(640, 80).foe('sentry', 260).foe('stalker', 420).brazier(540, 0, 2).prop('crystal', 120, 1.5);
    b.gap(190).land(720, 60).ledge(150, 115, 170).ledge(380, 225, 180).brazier(470, 225, 4).foe('golem', 460).spikes(260, 90).power('shield', 90);
    b.land(620, -80).save(60).foe('warden', 300).foe('stalker', 480).brazier(180, 0, 1);
    b.islands(4, 120, 110, { ice: true, crumbles: true }).land(700, 40).save(60).foe('golem', 360).foe('sentry', 560).brazier(620, 0, 5).power('heal', 90);
    b.land(680, 90).ledge(160, 115, 170, { ice: true }).ledge(400, 225, 170, { ice: true }).brazier(480, 225, 3).foe('stalker', 300).foe('warden', 540).row(420, 225, 3);
    b.gap(200).land(820, -70).foe('golem', 300).foe('stalker', 480).row(560, 0, 4).prop('crystal', 660, 1.7).exit(720);
    return [
      { kind: 'light', count: 5, ordered: true, label: 'Light the five runes in order' },
      { kind: 'exit', label: 'Leave the choir' },
    ];
  },
  // 15 · Ember Maw: vents all the way down to the Tusk
  (b) => {
    b.land(760).prop('banner', 440).npc('bram', 'Scout Bram', 'ika', 560, 'Something huge is breathing down there. The vents time its breath.').power('shield', 680);
    b.land(560, -60).vent(160).vent(320).foe('stalker', 440).row(120, 60, 5, 40);
    b.gap(200).land(620, 40).foe('golem', 300).boulder(360, 200).foe('warden', 200);
    b.islands(4, 120, 115, { lift: 70 }).land(660, -40).save(60).vent(240).foe('sentry', 360).foe('golem', 520).row(120, 0, 3);
    b.land(600, 90).spikes(180, 130).foe('stalker', 400).foe('warden', 520).ledge(200, 120, 180).row(220, 120, 3);
    b.gap(210).land(440, -80).save(60).power('heal', 180).power('frost_blade', 320).prop('ruin', 380, 1.3);
    b.land(1660, 0).ring(180, 1240).ledge(400, 125, 180).ledge(720, 235, 180).ledge(1040, 125, 180).prop('ruin', 170, 1.7).prop('ruin', 1430, 1.7).exit(1560);
    return [
      { kind: 'boss', label: 'Reach the maw and defeat Ember Tusk' },
      { kind: 'exit', label: 'Climb out of the maw' },
    ];
  },
  // 16 · Long bridge: four timbers, one above every camp
  (b) => {
    b.land(900).prop('cabin', 440, 0.9).npc('borin', 'Wright Borin', 'cetus', 600, 'Longest span I ever built. Four good timbers this time.').row(700, 0, 4);
    b.land(720, 80).prop('tent', 260).foe('wolf', 340).foe('warden', 520).ledge(180, 115, 170).ledge(420, 225, 170).item('timber', 500, 225);
    b.gap(200).land(640, 50).foe('sentry', 300).foe('golem', 460).item('timber', 560).spikes(150, 100);
    b.islands(4, 115, 120, { sway: 70 }).land(700, 30).save(60).foe('stalker', 300).foe('warden', 560).ledge(260, 115, 180).item('timber', 350, 115).power('triple_shot', 140);
    b.land(620, -90).boulder(150, 340).foe('golem', 520).row(180, 0, 4);
    b.gap(210).land(660, 60).ledge(170, 115, 160, { lift: 40 }).ledge(390, 230, 170).item('timber', 480, 230).foe('stalker', 420).foe('sentry', 540).power('heal', 90);
    b.land(440, -40).save(120).prop('banner', 360);
    b.broken(760).land(1080, 0).foe('golem', 320).foe('stalker', 480).foe('warden', 640).row(160, 0, 4).prop('cabin', 820).exit(940);
    return [
      { kind: 'collect', item: 'timber', count: 4, label: 'Find bridge timber' },
      { kind: 'mend', label: 'Mend the long bridge' },
      { kind: 'exit', label: 'Cross under the lights' },
    ];
  },
  // 17 · Lantern row in the dark, burning down
  (b) => {
    b.land(820).prop('lamp', 460).npc('bram', 'Scout Bram', 'ika', 580, 'Three lanterns, all lit at once. The storm eats them in under a minute.').row(660, 0, 3);
    b.land(620, 60).foe('wolf', 260).foe('stalker', 440).prop('pine', 140, 1.6).prop('pine', 540, 1.4);
    b.gap(190).land(640, 50).save(60).foe('golem', 380).brazier(520).power('shield', 120).prop('pine', 240, 1.7);
    b.land(560, -80).spikes(200, 120).foe('sentry', 400).ledge(180, 115, 180).row(200, 115, 4);
    b.islands(3, 125, 115, { sway: 60 }).land(660, 40).foe('stalker', 260).foe('warden', 440).brazier(560).power('heal', 110);
    b.gap(210).land(600, 70).save(60).boulder(140, 320).foe('golem', 500);
    b.land(980, 60).foe('stalker', 260).foe('warden', 420).brazier(580).row(660, 0, 4).prop('lamp', 760).exit(860);
    return [
      { kind: 'light', count: 3, burnSec: 40, label: 'Keep three lanterns burning' },
      { kind: 'exit', label: 'Follow the lights home' },
    ];
  },
  // 18 · Low gravity: five keepers on falling shards
  (b) => {
    b.land(780).prop('crystal', 440, 1.5).npc('oren', 'Elder Oren', 'walrus', 560, 'Five stars fell, and five keepers woke with them.').power('rage', 700);
    b.gap(330).land(620, 80).foe('guardian', 400, 0, true).foe('stalker', 240).ledge(180, 180, 190).row(200, 180, 4);
    b.gap(350).land(600, 60).save(60).foe('guardian', 420, 0, true).foe('sentry', 260).power('heal', 110);
    b.islands(3, 120, 250, { lift: 90 }).land(760, 40).ledge(140, 185, 180).ledge(420, 365, 200).foe('guardian', 520, 365, true).foe('golem', 520).row(440, 365, 4).power('mega_shot', 230, 185);
    b.gap(370).land(560, -90).save(60).spikes(180, 180).foe('warden', 440).foe('stalker', 120);
    b.gap(360).land(680, 70).foe('guardian', 460, 0, true).foe('golem', 300).ledge(200, 185, 190).row(220, 185, 4);
    b.islands(3, 110, 260, { sway: 90 }).land(1060, 0).foe('guardian', 480, 0, true).foe('stalker', 320).foe('warden', 660).prop('crystal', 820, 1.8).exit(940);
    return [
      { kind: 'slay', label: 'Break the five star keepers' },
      { kind: 'exit', label: 'Step through the star gate' },
    ];
  },
  // 19 · Broken lake: more floe than ground
  (b) => {
    b.land(780).prop('tent', 440).npc('kora', 'Mama Kora', 'scallop', 580, 'The lake herbs bloom once a year, and the ice is going. Hurry.').row(660, 0, 3);
    b.islands(5, 125, 105, { crumbles: true, ice: true }).land(480, 20).foe('stalker', 280).item('herb', 400).foe('sentry', 160);
    b.islands(4, 120, 115, { crumbles: true, ice: true }).land(560, 40).save(60).foe('golem', 340).item('herb', 480).power('shield', 130);
    b.gap(200).land(620, 50).ledge(160, 115, 160, { crumbles: true }).ledge(370, 225, 170).item('herb', 450, 225).foe('warden', 440).spikes(250, 100);
    b.islands(5, 110, 118, { crumbles: true, ice: true }).land(560, -60).save(60).foe('stalker', 240).foe('golem', 420).item('herb', 500).power('heal', 90);
    b.gap(215).land(560, 40).foe('sentry', 220).foe('warden', 400).item('herb', 480);
    b.islands(6, 112, 110, { crumbles: true, ice: true }).land(860, 0).foe('golem', 300).foe('stalker', 460).item('herb', 580).prop('tent', 700).exit(780);
    return [
      { kind: 'collect', item: 'herb', count: 6, label: 'Pick the lake herbs' },
      { kind: 'exit', label: 'Get off the ice' },
    ];
  },
  // 20 · Herald's gate: a siege road, then three phases
  (b) => {
    b.land(720).prop('banner', 420).prop('banner', 620).power('shield', 640);
    b.land(620, 90).foe('warden', 300).foe('golem', 480).spikes(140, 100).row(160, 60, 4, 40);
    b.gap(215).land(620, 60).save(60).boulder(130, 360).foe('stalker', 520).item('flint', 580);
    b.islands(5, 110, 120, { crumbles: true }).land(740, 40).ledge(150, 115, 160).ledge(370, 230, 170, { lift: 40 }).item('flint', 460, 230).foe('golem', 420).foe('sentry', 600).foe('stalker', 250);
    b.land(600, 80).save(60).vent(180).vent(340).foe('warden', 460).power('heal', 90);
    b.gap(220).land(640, -90).foe('golem', 300).foe('stalker', 460).item('flint', 560).row(140, 0, 3);
    b.gap(200).land(420, 0).save(60).power('heal', 160).power('frost_blade', 300);
    b.land(1720, 0).ring(160, 1280).ledge(340, 125, 190).ledge(700, 240, 200).ledge(1060, 125, 190).prop('ruin', 150, 1.8).prop('ruin', 1450, 1.8).brazier(1530).exit(1630);
    return [
      { kind: 'collect', item: 'flint', count: 3, label: 'Take back the gate flints' },
      { kind: 'boss', label: 'Defeat the Winter Herald' },
      { kind: 'light', count: 1, label: 'Light the gate' },
      { kind: 'exit', label: 'Hold the gate' },
    ];
  },
  // 21 · Siege: six captains spread through the village
  (b) => {
    b.land(900).prop('cabin', 420).prop('fence', 560).npc('oren', 'Elder Oren', 'walrus', 620, 'Six captains hold the village. Break them and the rest will run.').power('rage', 760);
    b.land(720, 0).prop('cabin', 200).foe('warden', 380, 0, true).foe('wolf', 260).foe('wolf', 520).row(560, 0, 3);
    b.land(700, 90).ledge(160, 115, 180).ledge(400, 225, 190).foe('sentry', 490, 225, true).foe('stalker', 360).foe('golem', 560).prop('cabin', 620, 0.9);
    b.gap(200).land(640, -60).save(60).foe('golem', 380, 0, true).foe('stalker', 200).spikes(480, 100).power('shield', 120);
    b.islands(3, 120, 122, { sway: 70 }).land(700, 40).foe('stalker', 420, 0, true).foe('warden', 260).foe('sentry', 560).row(140, 0, 4);
    b.land(660, 80).save(60).boulder(140, 320).foe('golem', 520, 0, true).foe('wolf', 580).power('heal', 90);
    b.gap(215).land(1040, -90).foe('guardian', 460, 0, true).foe('stalker', 280).foe('warden', 640).prop('cabin', 800, 1.2).exit(920);
    return [
      { kind: 'slay', label: 'Defeat the six captains' },
      { kind: 'exit', label: 'Ring the village bell' },
    ];
  },
  // 22 · Wind altar: four torches on a rising path
  (b) => {
    b.land(780).prop('banner', 440).npc('bram', 'Scout Bram', 'ika', 560, 'Four winds, four torches. Clear the way, then run it in one go.').row(640, 0, 3);
    b.land(560, 80).foe('stalker', 260).foe('warden', 420).prop('ruin', 120);
    b.land(620, 90).save(60).brazier(460).foe('golem', 320).vent(180);
    b.gap(210).land(560, 50).foe('stalker', 240).brazier(460).power('triple_shot', 110).spikes(330, 80);
    b.islands(3, 115, 122, { lift: 70 }).land(600, 40).save(60).foe('sentry', 240).foe('golem', 400).power('heal', 120).brazier(520);
    b.land(560, 90).boulder(130, 320).foe('warden', 480);
    b.gap(218).land(980, -50).foe('stalker', 260).foe('golem', 420).brazier(580).row(660, 0, 4).prop('banner', 740).exit(860);
    return [
      { kind: 'light', count: 4, burnSec: 42, label: 'Keep four torches burning' },
      { kind: 'exit', label: 'Leave the altar' },
    ];
  },
  // 23 · Furnace: a hot climb between vents and boulders
  (b) => {
    b.land(780).prop('ruin', 440, 1.3).npc('borin', 'Wright Borin', 'cetus', 580, 'Five gears went into the furnace. They will be warm.').row(660, 0, 3);
    b.land(600, 70).vent(160).vent(300).vent(440).foe('stalker', 520).row(140, 60, 6, 40);
    b.land(1080, 60).foe('golem', 480).foe('warden', 860).spikes(320, 130)
      .ledge(110, 115, 190).ledge(390, 230, 190, { lift: 45 }).ledge(690, 345, 200).ledge(410, 455, 200, { sway: 50 }).ledge(700, 565, 220)
      .item('gear', 790, 345).foe('sentry', 760, 345).item('gear', 800, 565).foe('golem', 860, 565).power('shield', 200, 115).row(440, 455, 3);
    b.gap(215).land(640, -60).save(60).boulder(130, 380).item('gear', 580).foe('stalker', 540);
    b.islands(4, 105, 124, { lift: 85 }).land(640, 40).vent(200).foe('golem', 360).foe('warden', 520).item('gear', 600).power('heal', 90);
    b.land(640, 90).save(60).vent(180).vent(330).foe('stalker', 460).foe('sentry', 560);
    b.gap(220).land(940, -80).ledge(200, 120, 180).item('gear', 290, 120).foe('golem', 340).foe('guardian', 560).prop('ruin', 740, 1.5).exit(840);
    return [
      { kind: 'collect', item: 'gear', count: 5, label: 'Pull the gears from the furnace' },
      { kind: 'exit', label: 'Reach the cool air' },
    ];
  },
  // 24 · Glow market, there and back
  (b) => {
    b.land(1000).prop('cabin', 420).npc('kora', 'Mama Kora', 'scallop', 340, 'Pip followed the lights again. I will keep the door open.').prop('lamp', 560).exit(300).row(680, 0, 4);
    b.land(640, 80).foe('stalker', 300).foe('warden', 500).prop('lamp', 160);
    b.gap(200).land(640, 40).foe('golem', 340).foe('sentry', 520).spikes(160, 110).power('frost_blade', 440);
    b.islands(4, 120, 118, { sway: 70 }).land(620, 20).save(60).foe('stalker', 260).foe('stalker', 460).row(120, 0, 4);
    b.land(700, 90).ledge(160, 115, 180).ledge(400, 225, 180, { sway: 40 }).row(420, 225, 3).foe('warden', 360).foe('golem', 560).power('heal', 250, 115);
    b.gap(210).land(620, -70).save(60).boulder(140, 330).foe('sentry', 540);
    b.land(960, 60).foe('golem', 300).foe('guardian', 520).lost(760).prop('lamp', 840).prop('crystal', 640, 1.4);
    return [
      { kind: 'rescue', label: 'Find Pip in the glow market' },
      { kind: 'exit', label: 'Bring Pip all the way home' },
    ];
  },
  // 25 · Hollow throne on ice
  (b) => {
    b.land(740).prop('crystal', 420, 1.5).npc('oren', 'Elder Oren', 'walrus', 540, 'She hears every step on the glass. Two keepers hold her door.').power('shield', 660);
    b.land(620, -70).foe('stalker', 260).foe('golem', 420).spikes(500, 90).row(120, 0, 3);
    b.gap(205).land(660, 60).ledge(170, 115, 170, { ice: true }).ledge(400, 225, 180, { ice: true }).foe('warden', 340).foe('guardian', 540, 0, true).row(420, 225, 3);
    b.islands(5, 115, 116, { crumbles: true, ice: true }).land(620, 30).save(60).foe('sentry', 220).foe('golem', 380).foe('stalker', 520).power('triple_shot', 120);
    b.land(660, 80).boulder(120, 300).foe('guardian', 540, 0, true).foe('warden', 480);
    b.gap(215).land(440, -90).save(60).power('heal', 180).power('rage', 320).prop('crystal', 390, 1.4);
    b.land(1700, 0).ring(170, 1260).ledge(360, 125, 180).ledge(1080, 125, 180).ledge(720, 240, 190, { sway: 80 }).prop('crystal', 160, 1.9).prop('crystal', 1440, 1.9).exit(1600);
    return [
      { kind: 'slay', label: 'Break the two door keepers' },
      { kind: 'boss', label: 'Defeat the Hollow Queen' },
      { kind: 'exit', label: 'Leave the throne' },
    ];
  },
  // 26 · Singing stones: six runes scattered high and low
  (b) => {
    b.land(780).prop('ruin', 440).npc('oren', 'Elder Oren', 'walrus', 560, 'Six stones, six songs. Learn where each one stands before you begin.').row(640, 0, 3);
    b.land(640, 80).foe('golem', 340).foe('stalker', 520).brazier(200, 0, 3);
    b.land(720, 70).ledge(150, 115, 170).ledge(380, 225, 180).brazier(470, 225, 1).foe('warden', 380).foe('sentry', 580).spikes(240, 90);
    b.gap(205).land(620, -60).save(60).foe('golem', 340).foe('stalker', 500).brazier(560, 0, 5).power('shield', 130);
    b.islands(3, 118, 122, { lift: 75 }).land(720, 40).ledge(170, 115, 170, { sway: 50 }).ledge(410, 230, 180).brazier(500, 230, 2).foe('golem', 300).foe('warden', 560).power('heal', 90);
    b.land(620, 90).save(60).boulder(130, 320).foe('stalker', 520).brazier(560, 0, 6);
    b.gap(218).land(700, -70).ledge(180, 115, 170).ledge(410, 225, 180).brazier(500, 225, 4).foe('guardian', 440).foe('sentry', 600);
    b.land(720, -60).foe('stalker', 260).foe('warden', 420).row(480, 0, 3).prop('ruin', 560, 1.4).exit(640);
    return [
      { kind: 'light', count: 6, ordered: true, label: 'Wake the six stones in order' },
      { kind: 'exit', label: 'Leave while they sing' },
    ];
  },
  // 27 · Midnight span: timber and a bridge you can barely see
  (b) => {
    b.land(840).prop('cabin', 420, 0.9).npc('borin', 'Wright Borin', 'cetus', 580, 'Night work pays double. Five timbers, and mind the wolves.').row(680, 0, 3);
    b.land(660, 70).foe('wolf', 260).foe('stalker', 400).foe('wolf', 540).item('timber', 600).prop('pine', 160, 1.7);
    b.gap(205).land(700, 60).ledge(160, 115, 170).ledge(400, 225, 170).item('timber', 480, 225).foe('golem', 380).foe('warden', 580).prop('pine', 640, 1.5);
    b.land(600, -90).save(60).spikes(190, 130).foe('stalker', 440).item('timber', 540).power('triple_shot', 120);
    b.islands(4, 110, 124, { sway: 80 }).land(680, 30).foe('golem', 320).foe('sentry', 500).item('timber', 620).power('heal', 110);
    b.land(640, 90).save(60).boulder(130, 330).foe('stalker', 520).ledge(400, 118, 170).item('timber', 490, 118);
    b.gap(210).land(460, -60).save(120).foe('warden', 300).prop('banner', 380);
    b.broken(820).land(1080, 0).foe('guardian', 340).foe('stalker', 500).foe('golem', 680).row(140, 0, 4).prop('cabin', 840).exit(960);
    return [
      { kind: 'collect', item: 'timber', count: 5, label: 'Find timber in the dark' },
      { kind: 'mend', label: 'Mend the midnight span' },
      { kind: 'exit', label: 'Cross before dawn' },
    ];
  },
  // 28 · Low gravity: gears on the last shards
  (b) => {
    b.land(760).prop('crystal', 440, 1.6).npc('borin', 'Wright Borin', 'cetus', 560, 'Six star gears, drifting apart. Jump long and look first.').power('shield', 680);
    b.gap(350).land(560, 80).foe('golem', 320).foe('stalker', 460).item('gear', 500);
    b.islands(3, 120, 250, { lift: 85 }).land(640, 60).save(60).ledge(170, 185, 180).ledge(420, 365, 190).item('gear', 510, 365).foe('guardian', 440).foe('sentry', 560);
    b.gap(345).land(560, 40).spikes(170, 170).foe('warden', 420).item('gear', 500).power('mega_shot', 100);
    b.gap(365).land(660, -100).save(60).ledge(180, 188, 180).item('gear', 270, 188).foe('golem', 340).foe('stalker', 520).power('heal', 110);
    b.islands(4, 120, 240, { sway: 70 }).land(600, 40).foe('guardian', 360).foe('warden', 500).item('gear', 550);
    b.gap(350).land(960, 20).save(60).foe('guardian', 420).foe('stalker', 280).foe('golem', 600).item('gear', 700).prop('crystal', 800, 1.9).exit(860);
    return [
      { kind: 'collect', item: 'gear', count: 6, label: 'Catch the star gears' },
      { kind: 'exit', label: 'Reach the last gate' },
    ];
  },
  // 29 · Last floe: keepers first, then the fires
  (b) => {
    b.land(740).prop('banner', 420).npc('bram', 'Scout Bram', 'ika', 540, 'Everyone is waiting on the far shore. Break the keepers and light the path.').power('rage', 660);
    b.islands(5, 115, 118, { crumbles: true, ice: true }).land(620, 40).foe('guardian', 420, 0, true).foe('stalker', 260).brazier(540).foe('sentry', 160);
    b.gap(210).land(660, 60).save(60).foe('golem', 300).foe('warden', 460).boulder(520, 100).power('shield', 130);
    b.islands(5, 108, 122, { crumbles: true, ice: true }).land(680, 30).foe('guardian', 460, 0, true).foe('stalker', 300).foe('golem', 580).brazier(180);
    b.land(680, 90).save(60).ledge(170, 115, 170).ledge(400, 225, 180).foe('guardian', 490, 225, true).foe('warden', 380).foe('stalker', 560).spikes(230, 110).power('heal', 90);
    b.gap(220).land(620, -80).foe('golem', 320).foe('sentry', 480).brazier(540);
    b.islands(6, 102, 122, { crumbles: true, ice: true }).land(980, 0).save(60).foe('guardian', 480, 0, true).foe('stalker', 320).foe('warden', 660).prop('tent', 780).exit(880);
    return [
      { kind: 'slay', label: 'Break the four lake keepers' },
      { kind: 'light', count: 3, label: 'Light the path' },
      { kind: 'exit', label: 'Reach the far shore' },
    ];
  },
  // 30 · Winter's throne: all of it, once more
  (b) => {
    b.land(720).prop('banner', 400).prop('banner', 600).npc('oren', 'Elder Oren', 'walrus', 500, 'This is where winter comes from. Come back to us, little one.').power('shield', 640);
    b.land(640, 90).foe('guardian', 440).foe('stalker', 280).spikes(140, 90).item('flint', 580).row(120, 60, 4, 40);
    b.islands(5, 108, 122, { crumbles: true }).land(660, 50).save(60).foe('golem', 300).foe('warden', 440).foe('stalker', 560).boulder(140, 200);
    b.gap(220).land(760, 40).ledge(150, 115, 160).ledge(370, 230, 160, { lift: 45 }).ledge(590, 340, 160).item('flint', 670, 340).foe('sentry', 440, 230).foe('golem', 420).foe('guardian', 640).spikes(230, 130).power('mega_shot', 230, 115);
    b.land(620, -90).save(60).vent(170).vent(310).foe('warden', 450).foe('stalker', 550).power('heal', 90);
    b.islands(5, 100, 126, { lift: 90 }).land(700, 60).foe('golem', 280).foe('guardian', 480).item('flint', 620).foe('sentry', 380);
    b.gap(220).land(620, -70).save(60).boulder(120, 340).foe('stalker', 500).item('flint', 570);
    b.gap(205).land(440, 0).save(60).power('heal', 170).power('frost_blade', 320).prop('banner', 400);
    b.land(1800, 0).ring(160, 1340).ledge(340, 125, 190).ledge(740, 240, 200, { sway: 60 }).ledge(1140, 125, 190).prop('ruin', 150, 1.9).prop('ruin', 1510, 1.9).brazier(1610).exit(1720);
    return [
      { kind: 'collect', item: 'flint', count: 4, label: 'Gather the last flints' },
      { kind: 'boss', label: 'Defeat the Heart of Winter' },
      { kind: 'light', count: 1, label: 'Light the first fire of spring' },
      { kind: 'exit', label: 'Go home' },
    ];
  },
];
