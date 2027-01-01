// The hang: every print's place on the wall, written the way it hangs.
//
// The wall is walked through six rooms, with a wider breath of wall between
// them. A room is an idea, never a subject: each mixes landscape, street and
// close-up, and none is named on the page. Together they go from one cat on an
// empty bench to two people walking into the lights at night.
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
//   - The strongest prints get the large places. Light over hills is the
//     commonest picture here, so only one of them hangs alone.
//   - Near-twins (the two shores, the two men among pigeons, the shafts of
//     light over mountains) hang in different rooms.
//   - Phones and the viewer show one print at a time, in this order, so each
//     print should also follow well from the one before it.
//
// Every print in images.json hangs exactly once, or the build fails.

type Stack = readonly [string, string];
type HangRow = readonly (string | Stack)[];
export type Room = readonly HangRow[];

export const HANG: readonly Room[] = [
  // One: a single thing, and the space around it.
  [
    ['78_the_bench_cat'],
    ['03_the_lone_boat', '02_the_reader'], // a small dark shape low in the light, a small light one low in the dark
    ['68_lone_sail', '38_the_lone_pole'], // one horizon, one upright, the tones reversed
    ['65_whooper_swan', '14_ethereal_bloom'], // a pale head on a thin stem, twice
    ['30_the_lone_tree', '19_storm_over_mountains'], // cloud fans up from the tree, light fans down on the hills
  ],

  // Two: pairs, doubles and company.
  [
    ['04_drooping_bloom', '09_birds_on_lamp'], // the same bent neck
    ['10_two_posts', '35_mosque_silhouette', '06_two_mushrooms'], // two and two and two, from white to black
    ['77_tree_in_fog', '12_man_and_pigeons'], // one dark upright each, on pale ground
    ['79_dressed_for_the_weather', '73_cherry_in_blossom'], // blotched coats, clotted blossom
    [['74_beyond_the_ridge', '11_geese_in_mist'], '83_out_of_reach'], // the cat sits level with the geese and looks their way
  ],

  // The way: roads, thresholds, and lines that lead somewhere.
  [
    ['87_you', '86_the_invitation'],
    ['67_through_the_gate', '64_two_walkers', '21_the_old_alley'], // three ways in, a spire at the end of each
    ['25_the_winding_road', '47_silver_tide'], // two pale edges wind to one horizon
    ['70_the_minbar', '50_valley_light'], // the stair and the ridge fall at the same slope
    ['82_the_procession'],
  ],

  // Many: crowds, and what stands out in them.
  [
    ['54_barn_in_snow', '28_mountain_village'], // one house, then a hundred
    ['15_two_trees', '69_passing_rain'], // an empty sky, then a full one
    ['84_standing_room_only'],
  ],

  // Stillness: rest, and things lit where they stand.
  [
    ['23_the_sleeper', '26_the_vessel'], // one swollen dark shape each, one thing in white
    ['34_misty_bog', '16_rocks_in_mist'], // the same stone in pale vapour, by day and in the dark
    ['60_light_over_the_peaks'],
    ['53_black_sand', '41_water_lilies'], // a curve of light, a loose curve of pads, on one black
    ['44_sleeping_cat', '55_twisted_beeches'], // a hanging leg and a tail, bent like the limbs beside them
    ['43_misty_island', '24_winter_reflections'], // two waterlines meet: the last white before the night
  ],

  // Night: the last light goes and the lamps come on.
  [
    ['27_twin_minarets', '61_rain_over_ridges'], // dark masses climb under one broken sky
    ['48_the_cape', '37_town_at_night'], // pale surf, then a pale river, running back into the dark
    ['22_night_road'],
    ['08_night_restaurant', '01_pilgrims_at_night'], // seen from behind, into the dark, then into the light
  ],
];
