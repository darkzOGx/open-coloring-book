export const palettes=[
  ['Hibiscus','e44760 fa8490 f5a272 f6cc65 a5c873 4e9174 237872 5bb6bc 527ea9 8b71b1 b26089 703a56'],
  ['Golden hour','ffd8a3 ffb76d fa8649 ea634c c04751 913751 643864 4e447e 33437c 314560 a27758 522f37'],
  ['Sea glass','edf4f1 bbe8da 83d5c8 4ab4b4 187c8e 075265 233f62 4695c8 8bbdd8 cab798 edd2a0 ffe6c5'],
  ['Herb garden','ecd96d c8d37b 849c54 466334 224939 4a8576 9ac0a6 c7d3bd e2bd78 b8763e 6d4932 453425'],
  ['Macarons','feeab2 fbd4ae f6b2b4 e59aae dcacde b9afe7 abbfe4 a0cfe1 a2dfcb c5dfae cba988 b79493'],
  ['Riviera','ea4936 f68855 f6b600 ffe1a6 47aa82 27795b 55bfcf 397ac3 164196 162a59 ae5737 e1817b'],
  ['Wild berries','f5caca e78096 b53a66 802443 581d48 4b2c63 7757a4 a480bd a6b2d8 7782b2 444f80 353348'],
  ['Graphite','ffffff f9f3e7 e6ded4 c4bcb0 9b948c 6d655d 423b37 bbc6cd 82909c 4a535c 262a32 101013']
].map(([name,list])=>({name,colors:list.split(' ').map(c=>'#'+c)}))
