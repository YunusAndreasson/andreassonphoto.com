// The hang: every print's place on the wall, written the way it hangs.
//
// The wall is walked through six rooms, with a wider breath of wall between
// them. A room is an idea, never a subject: each mixes landscape, street and
// close-up, and none is named on the page. Together they go from one boat in
// morning fog to two people walking into the lights at night.
//
// Inside a room, prints hang together because they share a line, a gesture or
// a light, and usually differ in everything else. The reasons are noted on the
// rows, so a change can keep them or knowingly break them:
//
//   - A row of one is a pause. It suits the panoramas.
//   - A bracketed pair inside a row is a stack: two prints one above the
//     other, beside a taller one that needs the space (see hangRow in
//     src/utils/layout.ts).
//   - Size follows from the company a print keeps. The ones with a small
//     subject and a strong story get the room to be read.
//   - Near-twins (the three shores, the two men among pigeons, the shafts of
//     light over mountains) hang in different rooms.
//   - Phones and the viewer show one print at a time, in this order, so each
//     print should also follow well from the one before it.
//
// Every print in images.json hangs exactly once, or the build fails.

export type Stack = readonly [string, string];
export type HangRow = readonly (string | Stack)[];
export type Room = readonly HangRow[];

export const HANG: readonly Room[] = [
  // One: a single thing, and the space around it.
  [
    ['03_the_lone_boat', '30_the_lone_tree'], // the horizon runs on from sea to field
    ['78_the_bench_cat'],
    ['12_man_and_pigeons', '13_pastoral_hills'], // two flocks
    ['68_lone_sail', '38_the_lone_pole'], // one upright on one shared horizon
    ['65_whooper_swan', '19_storm_over_mountains'], // white, held in black
    ['77_tree_in_fog', '17_ghost_flower', '34_misty_bog'], // one stem, one stone, going into mist
  ],

  // Two: pairs, doubles and company.
  [
    ['10_two_posts', '06_two_mushrooms', '15_two_trees'],
    ['43_misty_island', '73_cherry_in_blossom'], // black trees on white, a white tree on black
    ['61_rain_over_ridges', '35_mosque_silhouette'], // black shapes against a broken sky
    ['04_drooping_bloom', '09_birds_on_lamp'], // the same bent neck
    [['74_beyond_the_ridge', '11_geese_in_mist'], '83_out_of_reach'], // the cat sits level with the geese and looks their way
  ],

  // The way: roads, thresholds, and lines that lead somewhere.
  [
    ['87_you', '86_the_invitation'],
    ['53_black_sand', '25_the_winding_road', '47_silver_tide'], // one curve in sand, road and surf
    ['57_bridge_at_dusk'],
    ['70_the_minbar', '50_valley_light'], // the stair and the ridge fall at the same slope
    ['67_through_the_gate', '64_two_walkers', '21_the_old_alley'], // three ways in, a spire at the end of each
    ['82_the_procession'],
  ],

  // Many: crowds, and what stands out in them.
  [
    ['54_barn_in_snow', '28_mountain_village'], // one house, then a hundred
    ['84_standing_room_only', '80_the_look_back'], // someone pale among dark standing figures
    ['24_winter_reflections'],
    ['55_twisted_beeches', '76_flat_iron'], // worn wood
    ['79_dressed_for_the_weather', ['69_passing_rain', '18_white_anemones']], // the weather they dressed for
    ['62_peaks_under_cloud'],
  ],

  // Stillness: rest, and things lit where they stand.
  [
    ['07_three_posts', '52_quiet_shore'], // the horizon again
    ['44_sleeping_cat', '23_the_sleeper'],
    ['02_the_reader', ['14_ethereal_bloom', '16_rocks_in_mist']], // each alone in its own light
    ['60_light_over_the_peaks', '31_blooming_tree'],
    ['41_water_lilies', '26_the_vessel', '72_broom_and_bucket'], // pads, a rim, a rim
  ],

  // Night: the last light goes and the lamps come on.
  [
    ['48_the_cape', '49_the_sentinels', '27_twin_minarets'],
    ['66_night_alley', '08_night_restaurant'],
    ['36_stormy_shore', '37_town_at_night'], // broken light on moving water
    [['22_night_road', '39_sea_stones'], '01_pilgrims_at_night'],
  ],
];
