// The animals, drawn by hand. Tones: k outline, d deep, s shade, b body, l light, m mark,
// 1 to 5 landscape, p paper. A mirrored sprite holds the left half and the middle column.
import { sprite } from "./pixel.js";

export const SPIDER_ABDOMEN = sprite(
  `
  ......ssbbb
  ....sbbbbbb
  ...sbblbbbb
  ..sbbllbbbd
  .sbbllbbbdd
  .sbblbbbddd
  .sbbbbbbbdd
  .sbbbbbbddd
  .ssbbbbbbdd
  .ssbbbbbddd
  ..ssbbbbbdd
  ..sssbbbbbd
  ...dssbbbbb
  ....ddsssss
  ......ddddd
  `,
  { mirror: true },
);
export const SPIDER_HEAD = sprite(
  `
  ....sbbbbb
  ..sbbbbbbb
  .sbbbbbbbb
  .bbbbbbbbb
  sbbbbbbbbb
  sbbbbbbbbb
  sbbbbbbbbb
  .sbbbbbbbb
  .ssbbbbbbb
  ...sssbbbs
  .....llk..
  .....l....
  `,
  { mirror: true },
);

export const MARMOT = sprite(
  `
  .......ssss
  ..ss.ssssss
  .sddsssssss
  .sddsssssss
  ..ssbbbssss
  ...bbbbbbbs
  ...bbkkbbbb
  ..bbbkkbbbb
  ..bbbkkblll
  ..bbbbbllkk
  ..sbbblllkk
  ...sbbllllk
  ...ssbllkpp
  ....ssblkpp
  ...ssbbbbkk
  ..sbbbbblll
  .ssbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .ssbbbbblll
  .ssbbbbblll
  .sssbbbbbll
  ..sssbbbbbb
  ..dssssssss
  .dddddd.ddd
  .dllldd....
  `,
  { mirror: true },
);
// The whistle: the head goes back, the mouth is round and open.
export const MARMOT_WHISTLE = sprite(
  `
  .......ssss
  ..ss.ssssss
  .sddsssssss
  .sddsbbbsss
  ..ssbbbbbbb
  ...bkkkbbll
  ..bbbbbblkk
  ..bbbbblllk
  ..sbbbllkkk
  ..sbbllkkmm
  ...sbllkkmm
  ...ssbllkkk
  ....sbbblll
  ....ssbbbll
  ...ssbbbbbl
  ...sbbbblll
  ..sbbbbllll
  .ssbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .sbbbbbllll
  .ssbbbbllll
  .ssbbbbblll
  .sssbbbbbll
  ..sssbbbbbb
  ..dssssssss
  .dddddd.ddd
  .dllldd....
  `,
  { mirror: true },
);
export const MARMOT_TAIL = sprite(`
  ..sss.
  .sbbss
  ssbbbs
  sbbbs.
  ssbbs.
  .ssbbs
  ..sssb
  ....ss
`);

export const SAOLA_FRONT = sprite(
  `
  .........dddd
  .......dsssdd
  ......dssssdd
  .....dllllsdd
  ....dlllsllsd
  ....dsskkklsd
  ....dsskklssd
  ....dssssssdd
  ....dslssssdd
  ....dsllsssdd
  ....ddslsssdd
  .....dsssssdd
  .....dslsssdd
  ......dslssdd
  ......dsllsdd
  ......dslskkk
  .......dskklk
  .......dllkkk
  .......dllllk
  ........lllll
  .........llll
  `,
  { mirror: true },
);
export const SAOLA_SIDE = sprite(`
  .....dddddd...............
  ...ddsssssddd.............
  ..ddsssssssssdd...........
  ..dssssslllllsssd.........
  ..dsssllsskkkllssdd.......
  ..dssssssskklkssssssdd....
  ..dsssssssskksssssssssdd..
  ..dsllssssssssssssssssssk.
  ..dslllssslllssssssssskkkk
  ..dsslssssslllsssssssskkkk
  ..dsssssssssslsssssslllkk.
  ..ddssssssssssssssllllllk.
  ...dsssslllsssssslllkkkl..
  ...ddsssslllssssslllllll..
  ....dddsssssssdddllllll...
  ......dddddddd..dddd......
`);
export const EAR_OUT = sprite(`
  .ddd......
  dsssddd...
  dslllssdd.
  .dslllssss
  ..ddssssss
  ....dddd..
`);
export const EAR_UP = sprite(`
  .dd.....
  dssd....
  dslsd...
  dsllsd..
  dsllssd.
  .dsllsss
  .ddslsss
  ..ddssss
  ....dds.
`);
export const EAR_BACK = sprite(`
  ddd.......
  dssddd....
  .dlllssd..
  ..dsllsssd
  ...ddsssss
  .....dddd.
`);

export const COCOON = sprite(`
  ..pp..
  .pllp.
  pl44lp
  plll4p
  p4lllp
  pl44lp
  plll4p
  .pllp.
  ..pp..
`);

export const SLIP = sprite(`
  ppppppppp.
  pppppppp4p
  p5555ppppp
  pppppppppp
  p555555ppp
  pppppppppp
  p55555pppp
  pppppppppp
  pppppppppp
`);
export const STUMP = sprite(`
  .kkkkkkkkkkkkkkkkkkkkk.
  k555555555555555555555k
  k4444444444444444444444
  .k43333433333343333332k
  .k33343333334333323332k
  .k33333333333333333222k
  .k43333343333332333322k
  .k33333333433333333222k
  .kkkkkkkkkkkkkkkkkkkkkk
`);
export const FLOWER = sprite(`
  ..mm...
  .mllm..
  mlkklm.
  mlkklm.
  .mllm..
  ..mm...
  ..b....
  ..b.bb.
  bbbbb..
  ..b....
  ..b....
`);
