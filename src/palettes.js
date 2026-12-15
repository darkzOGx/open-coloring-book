// Palette positions are stored in paintings and backups. Append new sets so
// existing colors keep their meaning, independently of the picker order.
export const palettes=[
  ['Hibiscus','e44760 fa8490 f5a272 f6cc65 a5c873 4e9174 237872 5bb6bc 527ea9 8b71b1 b26089 703a56'],
  ['Golden hour','ffd8a3 ffb76d fa8649 ea634c c04751 913751 643864 4e447e 33437c 314560 a27758 522f37'],
  ['Sea glass','edf4f1 bbe8da 83d5c8 4ab4b4 187c8e 075265 233f62 4695c8 8bbdd8 cab798 edd2a0 ffe6c5'],
  ['Herb garden','ecd96d c8d37b 849c54 466334 224939 4a8576 9ac0a6 c7d3bd e2bd78 b8763e 6d4932 453425'],
  ['Macarons','feeab2 fbd4ae f6b2b4 e59aae dcacde b9afe7 abbfe4 a0cfe1 a2dfcb c5dfae cba988 b79493'],
  ['Riviera','ea4936 f68855 f6b600 ffe1a6 47aa82 27795b 55bfcf 397ac3 164196 162a59 ae5737 e1817b'],
  ['Wild berries','f5caca e78096 b53a66 802443 581d48 4b2c63 7757a4 a480bd a6b2d8 7782b2 444f80 353348'],
  ['Graphite','ffffff f9f3e7 e6ded4 c4bcb0 9b948c 6d655d 423b37 bbc6cd 82909c 4a535c 262a32 101013'],
  ['Pastels','f6a8be ffc1c0 ffd6b4 ffeaa2 e2edab bce3b5 a2dfd2 b3e3f4 adc9fa c5b9ee dfb8e7 f7cdea'],
  ['Watercolors','db7483 f4a28c f5cc8f d9d8a0 8abd9a 589991 72acbf 4881b1 5766a0 957dad c592b8 97576c'],
  ['Soft skies','fff4d6 ffdbb9 f6c5ca e0cade c8c6ec b4c4e8 a4cfea 8ab9dc 78a4cd 718db7 65769a 405071'],
  ['Blush','fff1ef ffdde1 f7c1d2 fda7bb f78d9d d67985 c76674 a05068 81425a deb1ad c69087 976063'],
  ['Lavender mist','f5edf9 e5d8f4 d0bbed b69adf 9475cc 7b5eb0 5d4b85 47385d 8f95b5 b0c7ce c2dacb dce6c2'],
  ['Sorbet','fe8096 ff9c73 ffbd67 ffe276 f7fba7 c7ed85 85dfb3 70d7e6 79b4ff a49df4 d893f1 ff9ed5'],
  ['Rose garden','ffe3de f0b4af de8586 c94f61 a02c4a 701c3a e29c51 f6ce8b b4c894 83a776 507957 28583f'],
  ['Rainforest','e3ee83 b4d261 83b445 609443 387b40 1e5a39 193f34 206963 38958c 94c6ac ab6a3e 5b372a'],
  ['Desert bloom','fae7c9 f2cca1 e4a36c cc704d 994035 623343 d96c98 ec98a8 a0b886 60877b 446c81 2c4258'],
  ['Tide pools','e5fded acf4df 67d7c4 23b8b9 108797 155d7c 14385c 326ca2 78b9dd f6d685 f08f71 d25962'],
  ['Autumn leaves','ffe09b eeb94f d99525 f07f36 ce541f b63024 892636 592939 704226 99703a 8c8a39 4a5b32'],
  ['Northern lights','101534 1c2851 234575 226387 218994 25bfad 61edb1 b0fac7 7cc9fd 9286ec af62e1 f38ed7'],
  ['Jewel box','bb1742 811535 c4477b 71328c 402477 27399b 0762ac 038a99 00795a 08543e c0871e f7c74c'],
  ['Neon nights','ff157e fc4253 ff7127 ffe922 b8ff2f 22f598 01e1ff 1689fb 454dff 9946ff ea32ed 1e183a'],
  ['Warm coats','fff3d8 f4ddaf e7bc84 d09a61 b8733d a15327 813d1e 66331e 4e2b1f 37211b 241918 150f11'],
  ['Cool coats','f7f5ef e5e7e4 cccdc9 b6b7b1 989b98 787e81 565e62 41484e 30373e 212630 141b23 0a0c0e']
].map(([name,list])=>({name,colors:list.split(' ').map(c=>'#'+c)}))
