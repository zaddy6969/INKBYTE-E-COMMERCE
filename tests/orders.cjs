// Run after npm run build. Optional INKBYTE_CHROMIUM_MODULE points to a serverless Chromium module.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
(async () => {
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3124'], {stdio:'ignore'});
  let browser;
  try {
    for (let i=0;i<60;i++) {try {await fetch('http://127.0.0.1:3124',{signal:AbortSignal.timeout(1000)});break;} catch {await new Promise(r=>setTimeout(r,250));}}
    const binary=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
    browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args,headless:true}:{headless:true});
    const page=await browser.newPage({viewport:{width:1440,height:1000}}), errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error',page.url(),error.stack);});
    await page.goto('http://127.0.0.1:3124');
    await page.waitForSelector("#mobile-drawer",{state:"attached"});
    page.setDefaultTimeout(35000);
    const go=async route=>{await page.evaluate(route=>location.hash=route,route)};
    const detail=async id=>{await go('/product/'+id);await page.waitForSelector('[data-gallery="'+id+'"]')};
    const click=async selector=>page.locator(selector).click();
    const check=async (selector,pattern)=>assert.match(await page.locator(selector).innerText(),pattern,selector);
    await go('/shop?collection=printing&category=flyers');
    await page.waitForSelector('#paper-p16');
    assert.equal(await page.locator('[data-flyer-id]').count(),12);
    await page.selectOption('#paper-p16','200');
    await check('.product-card:has(#paper-p16) .price-guide',/₹1,020/);
    await click('.product-card:has(#paper-p16) h3 a');
    await page.waitForSelector('#product-gsm');
    assert.equal(await page.inputValue('#product-gsm'),'200');
    await check('#order-sum',/₹1,020/);
    await click('.order-add');
    await page.selectOption('#product-gsm','300');
    await page.selectOption('#product-quantity','200');
    await check('.detail-price',/₹2,142/);
    await click('.order-add');
    await click('.order-checkout');
    await page.waitForSelector('#checkout-form');
    await check('.checkout-items',/200 GSM/);
    await check('.checkout-items',/300 GSM/);
    await check('.summary-row.total',/3,731\.16/);
    for(const [name,value] of Object.entries({name:'Sample',email:'test@example.com',phone:'9999999999',address:'Test address',city:'Bengaluru',postcode:'560001',locality:'Peenya Main Road',landmark:'Near park'})){
     await page.locator('#checkout-form [name="'+name+'"]').fill(value);
    }
    await page.selectOption('#checkout-form [name=state]','Karnataka');
    await page.check('[name="acknowledge"]');
    await click('#checkout-form button[type="submit"]');
    await page.waitForSelector('.success-panel');
    const review=await page.innerText('.success-panel');
    for(const pattern of [/300 GSM/,/200 GSM/,/3,731\.16/,/Karnataka/,/Submit order/])assert.match(review,pattern);
    assert.equal(await page.locator('.success-panel a[href*="wa.me"]').count(),0);
    await go('/cart');await page.waitForSelector('.cart-layout');await page.reload();await page.waitForSelector('.cart-layout');
    assert.equal(await page.locator('.cart-item').count(),2);
    await check('.summary-row.total',/3,731\.16/);
    await page.setViewportSize({width:390,height:844});
    await detail('cobalt-and-chrome-pen');
    await click('label:has(input[value="Name"])');
    await page.fill('#brand-name','Arun');
    await click('label:has(input[value="Blue"])');
    await click('[data-action="product-plus"]');
    await check('#order-sum',/₹124/);
    await click('.order-add');
    await detail('g44');
    await click('label:has(input[value="Both sides"])');
    await page.fill('#option1','25 × 30');
    await click('.order-add');
    await detail('p32');
    await click('[data-card-panel="design"]');
    await page.fill('#design-name','Test Design');
    await click('[data-card-panel="design"]');
    await click('#card-add-button');
    await click('.order-checkout');
    await page.waitForSelector('.checkout-items');
    await check('.checkout-items',/Arun/);await check('.checkout-items',/Blue/);
    await check('.checkout-items',/Both sides/);await check('.checkout-items',/25 × 30/);
    await check('.checkout-items',/100 cards/);
    await check('.checkout-items',/Test Design/);
    assert.doesNotMatch(await page.locator('.checkout-items').innerText(),/Dr Mohan|XYZ FAMILY CLINIC/);
    assert.equal(await page.locator('.checkout-items>div').count(),5);
    for(const width of [360,768,1366]){
     await page.setViewportSize({width,height:844});
     const sections=await page.evaluate(()=>Object.values(Object.fromEntries(window.INKBYTE.products.map(p=>[p.category,p.id]))));
     assert.equal(sections.length,30);
     for(const id of sections){
      await detail(id);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+width+' '+id);
      assert.equal(await page.locator('.order-add:visible').count(),1,id);
     }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: 30 sections on three screen sizes, selected paper weight to checkout, mixed cart, direct order review, pen, bag and visiting card options.');
  } finally {await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
