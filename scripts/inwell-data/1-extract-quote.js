const XLSX=require('E:/Projects/英维尔独立站（shopify平台）/scripts/import/node_modules/xlsx');
const fs=require('fs');
const wb=XLSX.readFile('C:/Users/Moonl1ght7/Desktop/2026年6-17日报价表.xls');
const rowsOf=n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,blankrows:false,defval:''});
// "160*160" / "165cm*200g/㎡" / "175cmx220g/㎡" / "170cm*170g/m2" 都要吃下来
const WH=/(\d+(?:\.\d+)?)\s*(?:cm)?\s*[*x×]\s*(\d+(?:\.\d+)?)/i;
const wh=s=>{const m=String(s).match(WH);return m?{w:+m[1],gsm:+m[2]}:null;};
const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
const norm=s=>clean(s).replace(/[\s#＃]/g,'').toLowerCase();
const push=(list,o)=>{ if(o.nameZh&&o.gsm) list.push(o); };
const all=[];

// 通用：A 列 "编码/名称" 合写的行
const splitCode=a=>{const i=a.indexOf('/');return i>0?{code:clean(a.slice(0,i)),nameZh:clean(a.slice(i+1)).replace(/^\/+/,'')}:{code:'',nameZh:clean(a)};};

for(const r of rowsOf('主推--已确认报价')){
  const a=clean(r[0]); if(!a||a.includes('编码')||a.includes('报价表')||a.startsWith('日期'))continue;
  const g=wh(r[1]); if(!g)continue;
  const {code,nameZh}=splitCode(a);
  push(all,{series:'主推',code,nameZh,widthCm:g.w,gsm:g.gsm,composition:clean(r[2])});
}
for(const r of rowsOf('T提花系列-已确认报价')){
  const a=clean(r[0]); if(!a||a.includes('编码'))continue;
  const b=clean(r[1]);
  if(b){ const g=wh(r[2]); if(!g)continue;
    push(all,{series:'T提花',code:a,nameZh:b,widthCm:g.w,gsm:g.gsm,composition:clean(r[3])}); }
  else { const {code,nameZh}=splitCode(a); const g=wh(r[2]); if(!g)continue;
    push(all,{series:'T提花',code,nameZh,widthCm:g.w,gsm:g.gsm,composition:clean(r[3])}); }
}
for(const r of rowsOf('印花底--已确认报价')){
  const name=clean(r[1]);
  if(!name||name==='产品名称'||String(r[0]).trim()===''||name.includes('系列'))continue;
  let w=0,gsm=0;
  const g=wh(r[2]);                     // 系列-4 把 "160*140" 塞在幅宽列
  if(g){w=g.w;gsm=g.gsm;} else {w=Number(r[2])||0;gsm=Number(r[3])||0;}
  push(all,{series:'印花底',code:'',nameZh:name,widthCm:w,gsm,composition:clean(r[5])});
}
for(const r of rowsOf('复合--已确认报价')){
  const name=clean(r[0]);
  if(!name||name==='产品名称'||name.includes('报价表'))continue;
  const g=wh(r[1]); if(!g)continue;
  push(all,{series:'复合',code:'',nameZh:name,widthCm:g.w,gsm:g.gsm,composition:'',
    faceGsm:Number(r[5])||0,backGsm:Number(r[6])||0});
}

// 去重：同名视为同一款（表内多个 sheet 互相重复），保留信息最全的一条
const map=new Map();
for(const p of all){
  const k=norm(p.nameZh);
  const score=(p.code?2:0)+(p.composition?1:0);
  const old=map.get(k);
  if(!old){ map.set(k,{...p,seenIn:[p.series]}); continue; }
  if(!old.seenIn.includes(p.series)) old.seenIn.push(p.series);
  const oldScore=(old.code?2:0)+(old.composition?1:0);
  if(score>oldScore) map.set(k,{...p,seenIn:old.seenIn});
}
const uniq=[...map.values()];
fs.writeFileSync(process.argv[2],JSON.stringify(uniq,null,1));
const by=s=>uniq.filter(p=>p.series===s).length;
console.log('原始行', all.length, '→ 去重后', uniq.length);
console.log('按系列（去重后归属）:', JSON.stringify(['主推','T提花','印花底','复合'].reduce((a,s)=>((a[s]=by(s)),a),{})));
console.log('跨表重复款:', uniq.filter(p=>p.seenIn.length>1).length);
console.log('有货号', uniq.filter(p=>p.code).length, '| 有成分', uniq.filter(p=>p.composition).length, '| 幅宽缺', uniq.filter(p=>!p.widthCm).length);
console.log('克重', Math.min(...uniq.map(p=>p.gsm)),'~',Math.max(...uniq.map(p=>p.gsm)));
const mat=uniq.reduce((a,p)=>{const m=/锦纶|聚酰胺/.test(p.composition)?'锦纶系':/涤纶|聚酯/.test(p.composition)?'涤纶系':p.composition?'其他':'无成分';a[m]=(a[m]||0)+1;return a;},{});
console.log('材质分布:', JSON.stringify(mat));
