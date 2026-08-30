// 把 129 行按定好的口径收成 99 个品：复合系列 40 行 → 10 个（面布为品、底布做选项）。
const fs = require('fs');
const S = process.argv[2];
const data = JSON.parse(fs.readFileSync(S + '/inwell-real.json', 'utf8'));

const single = data.filter((p) => p.series !== '复合');
const bonded = data.filter((p) => p.series === '复合');

// 单层里同名的成分表，供复合面布继承（复合那 40 行报价表没给成分）
const compByName = new Map(single.filter((p) => p.composition).map((p) => [p.nameZh, p.composition]));
// 「T安踏条」这类前缀 T 的涤纶版，主推里可能记作「T安踏条」或「安踏条」，两个都试
const lookupComp = (face) => compByName.get(face) || compByName.get(face.replace(/^T/, '')) || '';

const groups = new Map();
for (const p of bonded) {
  const i = p.nameZh.indexOf('复合');
  const face = p.nameZh.slice(0, i);
  const back = p.nameZh.slice(i + 2);
  if (!groups.has(face)) groups.set(face, { face, backs: [], gsms: [], widths: [], faceGsm: p.faceGsm });
  const g = groups.get(face);
  g.backs.push(back);
  g.gsms.push(p.gsm);
  g.widths.push(p.widthCm);
}

const collapsed = [...groups.values()].map((g) => ({
  series: '复合',
  code: '',
  nameZh: g.face + '复合系列',
  widthCm: Math.round(g.widths.reduce((a, b) => a + b, 0) / g.widths.length),
  gsm: Math.min(...g.gsms),
  gsmMax: Math.max(...g.gsms),
  composition: lookupComp(g.face),
  faceGsm: g.faceGsm,
  backs: [...new Set(g.backs)],
  seenIn: ['复合'],
}));

const out = [...single, ...collapsed];
fs.writeFileSync(S + '/inwell-99.json', JSON.stringify(out, null, 1));
console.log('单层', single.length, '+ 复合', collapsed.length, '=', out.length, '个品');
console.log('复合面布及底布数：');
collapsed.forEach((c) => console.log('  ' + c.nameZh + '  底布 ' + c.backs.length + ' 种  克重 ' + c.gsm + '-' + c.gsmMax + '  成分' + (c.composition ? '已继承' : '仍缺')));
