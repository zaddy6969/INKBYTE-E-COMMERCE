import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

// View positions are one-based in this review list. Keep the separate open-cap
// and mechanism photos. Similar catalogue poses become useful detail views.
const numbers = (prefix, list) => list.map(n => prefix+'-'+String(n).padStart(2,'0'));
const noThird = new Set([
  ...numbers('BT',[4,5,6,7,8,12,13,14,16,17,21,22,23,25,26,27,28,29]),
  ...numbers('M',[5,6,7,8,10,11,12,14,16,18]), 'T-03','T-04'
]);
const covers = new Set([...numbers('N',Array.from({length:19},(_,i)=>i+1)), 'GH-04','GH-05','GH-06','GH-07','GH-02']);
const rim = new Set([...noThird, ...numbers('M',[1,2,3,13,17,19,20,21]),...numbers('BT',[9,10,11,18]),'T-11','T-12']);
function framing(code,position){
  if (position===2 && rim.has(code)) return ['Top detail',0.5,0.33,0.66];
  if (position===3 && covers.has(code)) return ['Cover detail',0.53,0.48,0.68];
  if (position===3 && ['M-13','M-17','M-19','M-20','M-21'].includes(code)) return ['Handle detail',0.68,0.5,0.65];
  if (position===3 && ['K-03','K-04','K-05','K-11'].includes(code)) return ['Fob detail',0.5,0.63,0.66];
  return null;
}

export async function prepareImages(data) {
  const sources=data.photoSheets, output={}, zoom={}, tasks=[], seenImages=new Map();
  const folder='assets/views';
  await mkdir('public/'+folder,{recursive:true});
  const studioPairs={
    shirts:['TS-01','TS-02'], totes:['B-01','B-02'], pouches:['B-03','B-04']
  };
  for(const [sheet,codes] of Object.entries(studioPairs)){
    sources[sheet+'Studio']={src:'assets/products/'+sheet+'-studio.webp',columns:2,rows:1,width:1774,height:887};
    codes.forEach((code,index)=>{
      const product=data.products.find(p=>p.productNumber===code);
      product.gallery[0]={sheet:sheet+'Studio',index,label:'Overview'};
    });
  }
  for (const p of data.products) {
    const code=p.productNumber;
    if(code==='F-01'){
      sources.flyerStudio={src:'assets/products/flyer-studio.webp',columns:2,rows:1,width:1774,height:887};
      p.gallery[0]={sheet:'flyerStudio',index:0,label:'Overview'};
      p.gallery.push({sheet:'flyerStudio',index:1,label:'Sample design'});
    }
    if(code==='B-06'){
      sources.jute={src:'assets/products/bags/jute-studio.webp',columns:2,rows:2,width:1254,height:1254};
      p.gallery=['Overview','Side view','Open top','Handle detail'].map((label,index)=>({sheet:'jute',index,label}));
    }
    if(code==='B-07'){
      sources.loopBag={src:'assets/products/bags/loop-bag-views.webp',columns:2,rows:2,width:1254,height:1254};
      p.gallery=['Overview','Side view','Open top','Handle detail'].map((label,index)=>({sheet:'loopBag',index,label}));
    }
    const seen=new Set();
    p.gallery=p.gallery.filter((view,i)=>{
      if ((noThird.has(code) && i===2) || (covers.has(code) && i===3) || (code==='M-03' && i===3))return false;
      const key=view.sheet+':'+view.index;
      if(seen.has(key))return false;
      seen.add(key);
      return true;
    });
    for (const [i,view] of p.gallery.entries()) tasks.push(async()=>{
      const sheet=sources[view.sheet];
      if(!sheet?.src?.startsWith('assets/products/') && sheet?.src!=='assets/catalogue-photos.webp')throw Error('Unknown image for '+code);
      if(sheet.src.includes('..') || view.index<0 || view.index>=sheet.columns*sheet.rows)throw Error('Invalid photo '+code);
      const source=await readFile('dist/'+sheet.src);
      const image=sharp(source);
      const info=await image.metadata();
      if(info.width!==sheet.width || info.height!==sheet.height)throw Error('Incorrect image dimensions for '+sheet.src);
      const tileW=sheet.width/sheet.columns,tileH=sheet.height/sheet.rows;
      const x=view.index%sheet.columns,y=Math.floor(view.index/sheet.columns);
      // Separate every tile before serving. Round each edge independently to
      // prevent fractional CSS offsets from bleeding adjacent products.
      let left=Math.round(x*tileW),top=Math.round(y*tileH);
      let width=Math.round((x+1)*tileW)-left,height=Math.round((y+1)*tileH)-top;
      // Exclude the narrow divider and outer edge of the diptychs.
      if(Object.hasOwn(studioPairs,view.sheet.replace(/Studio$/,'')) && view.sheet.endsWith('Studio')){
        left+=2;top+=2;width-=4;height-=4;
      }
      if(view.sheet==='launch-office'){
        const edges=[0,284,579,833,1122];
        top=edges[y];height=edges[y+1]-top;
      }
      const focus=framing(code,i+1);
      if(focus){
        const [label,cx,cy,scale]=focus;
        const side=Math.round(Math.min(width,height)*scale);
        left+=Math.max(0,Math.min(width-side,Math.round(cx*width-side/2)));
        top+=Math.max(0,Math.min(height-side,Math.round(cy*height-side/2)));
        width=height=side;
        view.label=label;
      }
      const single=sheet.columns===1 && sheet.rows===1 && !focus;
      const bytes=single ? source : await image.extract({left,top,width,height}).webp({quality:96,effort:2,smartSubsample:true}).toBuffer();
      const key=createHash('sha256').update(bytes).digest('hex').slice(0,20);
      if(seenImages.has(key))throw Error('Duplicate view for '+code+' and '+seenImages.get(key));
      seenImages.set(key,code);
      const src=folder+'/'+key+'.webp';
      await writeFile('public/'+src,bytes);
      zoom[key]=src;
      output[key]={src,width,height,columns:1,rows:1};
      // Produce a separate display rendition for small tiles, directly from
      // the input sheet. Preserve the real source size and the zoom master.
      if(Math.max(width,height)<800){
        const size=Math.min(1080,Math.max(width,height)*2);
        const enhanced=await sharp(source).extract({left,top,width,height})
          .resize(size,size,{fit:'inside',kernel:'lanczos3'}).sharpen()
          .webp({quality:91,smartSubsample:true,effort:2}).toBuffer({resolveWithObject:true});
        const hd=folder+'/'+key+'-detail.webp';
        await writeFile('public/'+hd,enhanced.data);
        view.detail=hd;
        view.detailWidth=enhanced.info.width;
      }
      view.sheet=key;
      view.index=0;
      // Tiny selectors should never download an entire product sheet.
      const thumb=folder+'/'+key+'-small.webp';
      await sharp(bytes).resize(176,176,{fit:'inside'}).webp({quality:84,effort:1}).toFile('public/'+thumb);
      view.small=thumb;
      if(i===0){
        const thumbnail=folder+'/'+key+'-card.webp';
        const card=width<=560 && height<=560 ? {width,height} : await sharp(bytes).resize(560,560,{fit:'inside',withoutEnlargement:true}).webp({quality:92,smartSubsample:true,effort:2}).toFile('public/'+thumbnail);
        Object.assign(view,{thumbnail:width<=560 && height<=560?src:thumbnail,thumbnailWidth:card.width,thumbnailHeight:card.height});
        p.photo={...view};
      }
    });
  }
  let next=0;
  await Promise.all(Array.from({length:5},async()=>{while(next<tasks.length)await tasks[next++]()}));
  for(const p of data.products){
    if(p.gallery.length<(p.studioSample?1:2) || new Set(p.gallery.map(v=>v.sheet)).size!==p.gallery.length)throw Error('Review gallery '+p.productNumber);
  }
  data.photoSheets=Object.fromEntries(Object.entries(output).sort());
  await writeFile('generated/zoom.json',JSON.stringify(Object.fromEntries(Object.entries(zoom).sort())));
  console.log('Validated '+tasks.length+' independent gallery images.');
}
