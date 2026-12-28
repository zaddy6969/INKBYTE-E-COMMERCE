// Isolated real listing saves and server estimate checks. No remote services.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os');
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const tmp=fs.mkdtempSync(os.tmpdir()+'/inkbyte-tiers-');
(async()=>{
 await (await import('../scripts/pricing.mjs')).buildPricing();
 const code=require('esbuild').buildSync({
  stdin:{contents:`export * from './lib/office/estimate';export * from './lib/listing-store';export * from './generated/pricing'`,resolveDir:process.cwd()},
  format:'cjs',platform:'node',bundle:true,write:false,
  external:['@/generated/catalogue.json','next/cache','sharp','react','@vercel/blob'],
  define:{'process.env.INKBYTE_EMULATOR':'"1"','process.env.VERCEL':'""'}
 }).outputFiles[0].text;
 const mocks={'@/generated/catalogue.json':data,'node:os':{tmpdir:()=>tmp},'next/cache':{unstable_cache:f=>f,revalidateTag(){},revalidatePath(){}}};
 const mod={};
 new Function('module','require',code)(mod,k=>mocks[k]||require(k));
 const {prices,recalculate,saveListing,snapshot}=mod.exports;
 async function save(id,volumeRates){
  const p=data.products.find(x=>x.id===id);
  return (await saveListing({mode:'save',revision:0,id,name:p.name,description:'Test print item',price:Math.round(p.price*100),volumeRates},await snapshot()))[0];
 }
 function verify(p,line,amount){
  const payload={items:[{id:p.id,revision:p.revision,...line}],estimate:amount,source:'Order'};
  recalculate(payload,[p]);assert.equal(payload.estimate,amount);
  assert.throws(()=>recalculate({...payload,estimate:amount+1},[p]),{status:409});
 }
 const flyer=await save('p16',[{from:200,paise:600}]);
 verify(flyer,{qty:250,gsm:200},212400);
 verify(flyer,{qty:100,gsm:120},100300);
 assert.throws(()=>verify(flyer,{qty:250,gsm:150},0),{status:400});
 const flat=await save('p46',[{from:100,paise:80000},{from:500,paise:199900}]);
 verify(flat,{qty:599},235882);
 assert.equal(flat.initialPrice,800);
 const engine=prices(data,data.products);
 for(const p of data.products.filter(x=>x.cardType)){
  const config=engine.normaliseCard({},p.cardType);
  const key=[config.material,config.finish,config.side].join('/');
  assert(engine.options(p).some(x=>x.value===key));
  const card=await save(p.id,[{from:100,paise:41950,variant:key}]);
  assert.equal(card.initialPrice,419.5);
  verify(card,{qty:2,batch:100,card:config},83900);
  assert.throws(()=>verify(card,{qty:2,batch:500,card:config},83900),{status:400});
 }
 await assert.rejects(save('p25',[{from:100,paise:400},{from:100,paise:800}]),{status:400});
 const window=data.products.find(x=>x.id==='window-business-envelopes');
 verify(window,{qty:299},352820);
 verify(window,{qty:300},300900);
 console.log('PASS: admin price overrides, GSM, exact card options, flat tiers and server totals.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
