import { fit, hex } from "../../core/index.js";

export const DEFAULT_BLADE = ["#6d758d", "#8b93af", "#b3b9d1", "#dae0ea"];
export const DEFAULT_HILT = ["#5b3138", "#71413b", "#bb7547", "#dba463", "#f4d29c"];
export const DRAGON_CLEAVER_ANCHORS = { grip: [0, 0], guard: [8, 0], tip: [57, -13] };

const ORIGIN = [6, 13];
const GLINT = hex("#ffffff");

// 64 x 29 pixel map, facing right: 0-3 are the blade ramp dark to bright, a-e the hilt ramp dark to bright.
const ROWS = [
  "...............................................................3",
  "..............................................................33",
  ".............................................................323",
  "............................................................2223",
  "...........................................................22223",
  ".........................................................1222223",
  "..........................................1.............12200222",
  ".......................eedc..............121....1.....3322000222",
  "................dddeeedcccc.............12223..1211333222000022.",
  "...............ecbdcccccccdddd.........322222312222222200000222.",
  "..............ecccbdbbbcccccbddb113333320002222222222000000022..",
  "..ddd........dbdccaeeddbbbbbbba2222222200000022000000000000222..",
  ".dcccdbdeebcdccbdabdWedbb00cda0000000000000000000000000000122...",
  "ccbbbbabbbabbbbcbabdddbcbd00000000000000000000000000000000222...",
  "abbaaaaaaaaaaaabcbabbbcccbd000000000000000000000000000001222....",
  ".aaa..........abcccaabaaabbd0000000000000000000000000001222.....",
  "...............abcddcc000aa0000000000000000000000000001222......",
  "...............abddbb000000000000000000000000000000001222.......",
  "...............abdebb11111111111111100000000000000001222........",
  "..............aabdebb0001122222222232011131100000001222.........",
  ".............abccddebbbb111111111132111232211100011122..........",
  "............abbbccdeeba..11..11..11111000011211011111...........",
  "...............bbccdbb...1...1....111.....022211111.............",
  "...............bbbcbbbba...........1......02211100..............",
  "..............aaabbbbaa...................021110................",
  ".................aaba....................02110..................",
  "...................a.....................210....................",
  "........................................210.....................",
  ".......................................20.......................",
];

export const meta = {
  name: "Dragon cleaver",
  desc: "A dragon-hilted fantasy cleaver: a wrapped grip and coiled bronze dragon guard holding a wide, jagged blue-steel blade with an upswept point. Static model facing right.",
  tags: ["weapon", "sword", "cleaver", "falchion", "dragon", "fantasy", "prop", "sprite"],
  static: true,
  size: [64, 29],
  origin: ORIGIN, // the grip, where a hand or mount attaches
  bg: "dark",
  options: { blade: DEFAULT_BLADE, hilt: DEFAULT_HILT },
  anchors: DRAGON_CLEAVER_ANCHORS,
};

export function draw(p, t, o) {
  const B = fit(o.blade, 4), H = fit(o.hilt, 5);
  const colors = {
    0: B[0], 1: B[1], 2: B[2], 3: B[3],
    a: H[0], b: H[1], c: H[2], d: H[3], e: H[4],
    W: GLINT,
  };
  for (let y = 0; y < ROWS.length; y++) {
    const row = ROWS[y];
    for (let x = 0; x < row.length; x++) {
      const c = colors[row[x]];
      if (c) p.px(x - ORIGIN[0], y - ORIGIN[1], c);
    }
  }
}
