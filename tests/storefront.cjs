// Run after npm run build. Optional INKBYTE_CHROMIUM_MODULE points to a serverless Chromium module.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
(async () => {
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3100'], {stdio:'ignore'});
  let browser;
  try {
    for (let i=0;i<60;i++) {try {await fetch('http://127.0.0.1:3100',{signal:AbortSignal.timeout(1000)});break;} catch {await new Promise(r=>setTimeout(r,250));}}
    const binary=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
    browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args,headless:true}:{headless:true});
    const page=await browser.newPage({viewport:{width:1440,height:1000}}), errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error',page.url(),error.stack);});
    await page.goto('http://127.0.0.1:3100');
    await page.waitForSelector('#mobile-drawer',{state:'attached'});
    assert.match(await page.locator('h1').innerText(),/Corporate gifts\s+& custom print/);
    assert.equal(await page.locator('#inkbyte-search-guide').count(),0);
    assert.ok(await page.locator('#footer a[href="mailto:support@inkbyte.co"]').count());
    const save=page.locator('.editor-product .save-btn').first(), id=await save.getAttribute('data-id');
    await save.click();assert.equal(await save.getAttribute('aria-pressed'),'true');
    await page.evaluate(()=>location.hash='/saved');await page.waitForFunction(()=>document.querySelector('#main h1'));
    await page.evaluate(()=>location.hash='/');await page.waitForSelector('.editor-product');
    await page.waitForFunction(id=>document.querySelector(`.editor-product .save-btn[data-id="${id}"]`)?.getAttribute('aria-pressed')==='true',id);
    await page.evaluate(()=>scrollTo(0,700));
    const input=page.locator('.premium-search input');await input.focus();const y=await page.evaluate(()=>scrollY);
    for(const [query,code,name] of [['p01','P-01','Cobalt and chrome pen'],['B-01','B-01','Cotton Tote Bags'],['ink034','B-01','Cotton Tote Bags']]){
      await input.fill(query);
      const result=page.locator('#premium-search-results .search-product');
      await result.first().waitFor();
      assert.equal(await result.count(),1);
      const text=await result.innerText();
      assert.ok(text.includes(code)&&text.includes(name),text);
    }
    await input.fill('INK265');await page.waitForSelector('#premium-search-results:not([hidden])');
    assert.equal(await page.evaluate(()=>scrollY),y);assert.equal(await page.evaluate(()=>location.hash),'#/');
    assert.match(await page.locator('#premium-search-results').innerText(),/Metro Flip Spout Tumbler White/);
    await input.press('Escape');
    await page.evaluate(()=>location.hash='/product/dw-white-flip-spout-travel-tumbler');
    await page.waitForSelector('.product-gallery');
    const arrow=page.locator('.product-gallery .gallery-next');const a=await arrow.boundingBox();await arrow.click();const b=await arrow.boundingBox();assert.ok(Math.abs(a.y-b.y)<2&&Math.abs(a.x-b.x)<2);
    await page.locator('[data-action="image-enlarge"]').click();await page.waitForSelector('dialog.image-viewer[open]');await page.keyboard.press('Escape');assert.equal(await page.locator('dialog.image-viewer[open]').count(),0);
    await page.getByRole('button',{name:'Add to cart',exact:false}).click();
    await page.evaluate(()=>location.hash='/cart');await page.waitForSelector('.cart-layout');assert.match(await page.locator('#main').innerText(),/589/);assert.match(await page.locator('#main').innerText(),/GST/);
    await page.evaluate(()=>location.hash='/product/p35');await page.waitForSelector('.product-gallery');assert.match(await page.locator('h1').innerText(),/Laminated/);
    const cards=await page.evaluate(()=>window.INKBYTE.products.filter(p=>p.category==='visiting-cards').map(p=>p.id));
    for(const id of cards){
      await page.evaluate(id=>location.hash='/product/'+id,id);await page.waitForSelector('.product-gallery');
      assert.equal(await page.locator('.gallery-thumbnail').count(),3,id);
      const arrow=page.locator('.product-gallery .gallery-next');
      const positionOf=()=>arrow.evaluate(el=>{const a=el.getBoundingClientRect(),g=el.closest('.product-gallery').getBoundingClientRect();return {x:a.x-g.x,y:a.y-g.y}});
      const position=await positionOf();
      for(let i=0;i<3;i++){
        await page.locator('.gallery-thumbnail').nth(i).click();
        await page.waitForFunction(()=>{const image=document.querySelector('.product-gallery .detail-artwork img');return image?.complete&&image.naturalWidth>0;});
        assert.equal(await page.locator('.product-gallery .gallery-count').innerText(),`${i+1} / 3`);
        const current=await positionOf();assert.ok(Math.abs(current.x-position.x)<2&&Math.abs(current.y-position.y)<2,id+' stable arrows');
      }
      await page.locator('[data-action="image-enlarge"]').click();await page.waitForSelector('dialog.image-viewer[open]');
      assert.equal(await page.locator('.image-viewer .gallery-count').innerText(),'3 / 3');await page.keyboard.press('Escape');
    }
    console.log('PASS: all 15 visiting cards have three loaded views, stable gallery controls and working enlargement.');
    assert.ok(!/Printo|reference price/i.test(await page.locator('#main').innerText()));
    await page.evaluate(()=>location.hash='/product/a6-note-envelopes');await page.waitForSelector('#product-form');
    assert.match(await page.locator('.detail-price-note').innerText(),/25 envelopes · ≈₹18 each · ₹451 per pack · ₹532[.]48 incl[.] GST/);
    await page.locator('#product-quantity').fill('2');await page.getByRole('button',{name:'Add to cart',exact:false}).click();
    await page.evaluate(()=>location.hash='/cart');await page.waitForSelector('.cart-layout');assert.match(await page.locator('#main').innerText(),/50 envelopes total/);
    await page.evaluate(()=>location.hash='/shop?collection=printing&category=envelopes');await page.waitForSelector('.products-grid');assert.equal(await page.locator('.products-grid>.product-card').count(),9);
    await page.screenshot({path:'/tmp/inkbyte-envelopes.png',fullPage:true});
    await page.evaluate(()=>location.hash='/shop?collection=all');await page.waitForSelector('.products-grid');assert.equal(await page.locator('.products-grid>.product-card').count(),32);
    for(const [id,min,max,price,total] of [['p16','100','1000','₹850','₹5,814'],['p24','100','1000','₹3,400','₹23,256'],['p25','100','1000','₹5,000','₹34,200']]) {
      await page.evaluate(id=>location.hash='/product/'+id,id);await page.waitForSelector(`.product-gallery[data-gallery="${id}"]`);
      assert.equal(await page.locator('#product-quantity').inputValue(),min);
      assert.match(await page.locator('.detail-price').innerText(),new RegExp(price.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
      await page.locator('#product-quantity').selectOption(max);assert.ok((await page.locator('.detail-price').innerText()).includes(total));
      await page.getByRole('button',{name:'Add to cart',exact:false}).click();
      await page.evaluate(()=>location.hash='/cart');await page.waitForSelector('.cart-layout');
      const item=page.locator('.cart-item').filter({has:page.locator(`a:has([data-product-image="${id}"])`)});
      assert.equal(await item.locator('select[data-cart-quantity]').inputValue(),max);
      await item.locator('select[data-cart-quantity]').selectOption(min);
      assert.ok((await item.locator('.cart-item-end strong').innerText()).includes(price));
      await page.reload();await page.waitForSelector('.cart-layout');assert.equal(await item.locator('select[data-cart-quantity]').inputValue(),min);
    }
    await page.evaluate(()=>location.hash='/product/p23');await page.waitForSelector('.product-gallery[data-gallery="p23"]');
    assert.match(await page.locator('.detail-price').innerText(),/Request price as per design/);
    await page.locator('#product-quantity').selectOption('1000');await page.getByRole('button',{name:'Add to quote',exact:false}).click();
    await page.evaluate(()=>location.hash='/shop?category=flyers');await page.waitForSelector('.products-grid');assert.equal(await page.locator('.products-grid>.product-card').count(),12);
    assert.equal(await page.locator('a[href="#/product/a5-handout-flyer"]').count(),0);
    for (const width of [1440,768,390,360]) {
      await page.setViewportSize({width,height:844});
      for (const route of ['/','/product/dw-white-flip-spout-travel-tumbler','/product/a6-note-envelopes','/product/p16','/product/p24','/product/p25','/shop?category=tumblers&collection=all','/contact','/quote','/about','/help','/cart']) {
        await page.evaluate(route=>location.hash=route,route);await page.waitForTimeout(180);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Overflow at ${width}: ${route}`);
      }
    }
    await page.setViewportSize({width:390,height:844});await page.evaluate(()=>location.hash='/');await page.waitForSelector('.premium-home');await page.screenshot({path:'/tmp/inkbyte-mobile.png',fullPage:true});
    await page.getByRole('button',{name:'Open menu',exact:true}).click();await page.waitForSelector('.drawer-backdrop.open');await page.getByRole('button',{name:'Close menu',exact:true}).click();
    await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'/tmp/inkbyte-desktop.png',fullPage:true});
    assert.deepEqual(errors,[]);console.log('PASS: React/runtime navigation, saved state, search without scrolling, gallery geometry and zoom, cart/GST, card product, 231-product continuous catalogue, footer email, mobile drawer and no overflow at 360/390/768/1440px.');
  } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
