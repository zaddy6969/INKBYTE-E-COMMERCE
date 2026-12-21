// Only against the isolated demo-inkbyte Firebase emulators and a local Next server.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:3202';
const auth = 'http://127.0.0.1:9099';
const db = 'http://127.0.0.1:9000';
const ns = 'demo-inkbyte-default-rtdb';
const password = 'Local-only-test-3792';
const owner = 'owner@example.com',
  buyer = 'buyer@example.com';
const json = { 'content-type': 'application/json' };
async function account(email) {
  const operation = async (action, data) => {
    const r = await fetch(
      auth +
        '/identitytoolkit.googleapis.com/v1/accounts:' +
        action +
        '?key=demo',
      { method: 'POST', headers: json, body: JSON.stringify(data) },
    );
    const body = await r.json();
    assert(r.ok, body.error?.message);
    return body;
  };
  const user = await operation('signUp', {
    email,
    password,
    returnSecureToken: true,
  });
  await operation('sendOobCode', {
    idToken: user.idToken,
    requestType: 'VERIFY_EMAIL',
  });
  const codes = await (
    await fetch(auth + '/emulator/v1/projects/demo-inkbyte/oobCodes')
  ).json();
  await operation('update', {
    oobCode: codes.oobCodes.find((c) => c.email === email).oobCode,
  });
  const result = await operation('signInWithPassword', {
    email,
    password,
    returnSecureToken: true,
  });
  return result.idToken;
}
async function call(action, token, data = {}, status = 200) {
  const r = await fetch(base + '/api/office', {
    method: 'POST',
    // Keep the API fixture traffic separate from the browser checkout quota.
    headers: {
      ...json,
      'x-real-ip': action === 'listing' || action === 'dashboard' ? '192.0.2.32' : '192.0.2.31',
      ...(token && { authorization: 'Bearer ' + token }),
    },
    body: JSON.stringify({ action, data }),
  });
  const result = await r.json();
  assert.equal(
    r.status,
    status,
    action + ' ' + r.status + ' ' + (result.error || ''),
  );
  return result;
}
(async () => {
  assert(process.env.INKBYTE_EMULATOR === '1');
  await fetch(auth + '/emulator/v1/projects/demo-inkbyte/accounts', {
    method: 'DELETE',
  });
  const setup = await fetch(db + '/.json?ns=' + ns, {
    method: 'PATCH',
    headers: { ...json, authorization: 'Bearer owner' },
    body: JSON.stringify({ office: null, officeOwner: owner }),
  });
  assert(setup.ok);
  const a = await account(owner),
    b = await account(buyer);
  assert.equal((await call('access', a)).owner, true);
  assert.equal((await call('access', b)).owner, false);
  await call('access', null, {}, 401);
  await call('dashboard', null, {}, 401);
  await call('dashboard', b, {}, 403);
  await call('stock', b, {}, 403);
  await call('login', b, { registered: Date.now() - 1000 });
  const req = {
    ref: 'IB-QUOTE-12345ZZZZ',
    contact: { name: 'Local Buyer', phone: '9999999999', postcode: '560001' },
    items: [{ id: 'p16', qty: 100, details: '200 GSM' }],
    paid: 90000,
    stage: 'Delivered',
  };
  await call('submit', b, req);
  await call('submit', b, req);
  await call('submit', null, req, 403);
  await call('submit', null, { ...req, ref: 'IB-QUOTE-987654321' });
  await call(
    'submit',
    null,
    { ...req, ref: 'IB-QUOTE-A12345', items: [{ id: 'p16', qty: -1 }] },
    400,
  );
  await call(
    'submit',
    null,
    {
      ...req,
      ref: 'IB-QUOTE-12345TEST',
      contact: { ...req.contact, deliveryMode: 'address' },
    },
    400,
  );
  const state = await call('dashboard', a);
  assert.equal(state.entries.length, 2);
  assert.equal(state.people[0].email, buyer);
  const row = state.entries.find((x) => x.uid);
  assert.equal(row.stage, 'Enquiry');
  assert.equal(row.paid, 0);
  assert.equal(row.items[0].code, 'F-01');
  const change = {
    ref: row.ref,
    version: 1,
    stage: 'Confirmed',
    paid: 50000,
    total: 120000,
    notes: 'Internal only',
  };
  await call('update', b, change, 403);
  await call('update', a, { ...change, stage: 'Shipped' }, 400);
  await call('update', a, { ...change, paid: 140000 }, 400);
  await call('update', a, change);
  await call('update', a, change, 409);
  const own = await call('login', b, { registered: Date.now() - 1000 });
  assert.deepEqual(own.orders, [{ ref: row.ref, stage: 'Confirmed' }]);
  for (const path of [
    'office',
    'office/changes',
    'office/inbox/' + row.ref,
    'officeOwner',
  ]) {
    const r = await fetch(db + '/' + path + '.json?ns=' + ns + '&auth=' + b);
    assert(!r.ok, path);
  }
  await call('manual', a, {
    ...req,
    ref: 'IB-QUOTE-MANUAL1',
    contact: { name: 'Manual', phone: '9999999999' },
  });
  await call('stock', a, { id: 'p16', version: 0, count: 1000, threshold: 10 });
  const bin = process.env.INKBYTE_CHROMIUM_MODULE
    ? require(process.env.INKBYTE_CHROMIUM_MODULE).default
    : null;
  const browser = await chromium.launch(
    bin ? { executablePath: await bin.executablePath(), args: bin.args } : {},
  );
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 840 },
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(18000);
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.host === 'identitytoolkit.googleapis.com') {
        if (route.request().method() === 'OPTIONS')
          return route.fulfill({
            headers: {
              'access-control-allow-origin': '*',
              'access-control-allow-methods': 'POST, GET, OPTIONS',
              'access-control-allow-headers': '*',
            },
          });
        const r = await route.fetch({
          url: auth + '/' + url.host + url.pathname + '?key=demo',
        });
        return route.fulfill({
          response: r,
          headers: { ...r.headers(), 'access-control-allow-origin': '*' },
        });
      }
      if (url.origin === base && url.pathname.endsWith('.js')) {
        const r = await route.fetch();
        return route.fulfill({
          response: r,
          body: (await r.text()).replaceAll(
            'https://inkbyte-store-default-rtdb.asia-southeast1.firebasedatabase.app',
            db + '?ns=' + ns,
          ),
        });
      }
      if (url.origin !== base && url.origin !== db) return route.abort();
      await route.continue();
    });
    const shot = async (name) => {
      if (process.env.SHOT)
        await page.screenshot({ path: process.env.SHOT + name + '.png' });
    };
    await page.goto(base + '/admin');
    await page.waitForSelector('.ib-gate');
    await shot('gate');
    await page.goto(base + '/collections/all');
    assert.equal(await page.locator('a[href="/admin"]').count(), 0);
    await page.click('.ib-user');
    await page.fill('#ib-email', owner);
    await page.fill('#ib-password', password);
    await page.click('.ib-account [type=submit]');
    await page.waitForSelector('dialog[open] a[href="/admin"]');
    await page.click('.ib-close');
    await page.reload();
    await page.waitForSelector('.ib-admin-shortcut');
    await shot('ownerHeader');
    for (const width of [320, 390, 768, 1024, 1200, 1360]) {
      await page.setViewportSize({ width, height: 840 });
      const link = page.locator('.ib-admin-shortcut');
      await link.click({ trial: true });
      assert(
        await page.evaluate(
          () =>
            document.querySelector('.header-actions').getBoundingClientRect()
              .right <= innerWidth,
        ),
      );
      if (width === 390) await shot('ownerMobile');
    }
    await page.click('.ib-admin-shortcut');
    await page.waitForSelector('.ib-stats');
    await shot('dashboard');
    await page.click('.ib-nav:has-text("Orders")');
    await page.click('.ib-line');
    await page.selectOption('.ib-sheet select', 'Printing');
    await page.click('.ib-sheet .primary');
    await page.waitForSelector('.stage-Printing');
    await page.setViewportSize({ width: 375, height: 820 });
    await page.click('[aria-label=Menu]');
    await page.click('.ib-nav:has-text("Customers")');
    await page.click('.ib-jump');
    await page.waitForSelector('.ib-sheet');
    await shot('customer');
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.keyboard.press('Escape');
    await page.click('[aria-label=Menu]');
    await page.click('button:has-text("Sign out")');
    await page.waitForSelector('.ib-gate');
    await page.goto(base + '/quote');
    await page.waitForSelector('#enquiry-form:not([inert])');
    for (const [key, value] of Object.entries({
      name: 'Custom test',
      phone: '9999999999',
      message: 'Test quotation only',
    }))
      await page.fill('#enquiry-form [name=' + key + ']', value);
    await page.check('#enquiry-form input[required][type=checkbox]');
    await page.click('#enquiry-form [type=submit]');
    await page.waitForSelector('[data-submit-request]');
    assert.equal(
      await page.locator('.success-panel a[href*="wa.me"]').first().isVisible(),
      false,
    );
    await page.click('[data-submit-request]');
    await page.waitForSelector('h1:has-text("Enquiry received")');
    assert.equal((await call('dashboard', a)).entries.length, 4);
    // Real guest checkout. Simulate losing the first receipt after a successful write.
    await page.goto(base + '/products/a3-flyer');
    await page.selectOption('#product-gsm', '200');
    await page.click('.order-checkout');
    for (const [key, value] of Object.entries({
      name: 'Guest Sale',
      address: '204, Rose Apartments',
      locality: '5th Main, Peenya',
      landmark: 'Near city park',
      city: 'Bengaluru',
      phone: '9999999999',
      postcode: '560001',
    }))
      await page.fill('#checkout-form [name=' + key + ']', value);
    assert.equal(
      await page.locator('#state').evaluate((el) => el.checkValidity()),
      false,
    );
    await page.selectOption('#checkout-form [name=state]', 'Karnataka');
    if (process.env.SHOT)
      await page
        .locator('.ib-delivery')
        .screenshot({ path: process.env.SHOT + 'delivery.png' });
    await page.check('[name=acknowledge]');
    await page.click('#checkout-form button[type=submit]');
    await page.waitForSelector('[data-submit-request]');
    await page.waitForFunction(
      () => document.querySelector('.ib-review-line img')?.naturalWidth > 0,
    );
    assert.match(await page.innerText('.success-panel'), /5th Main, Peenya/);
    await shot('orderReview');
    await page.click('[data-edit-checkout]');
    await page.waitForSelector('#checkout-form');
    assert.equal(
      await page.inputValue('#checkout-form [name=locality]'),
      '5th Main, Peenya',
    );
    await page.fill('#checkout-form [name=landmark]', 'Opposite City Park');
    await page.check('[name=acknowledge]');
    await page.click('#checkout-form button[type=submit]');
    await page.waitForSelector('[data-submit-request]');
    const id = await page.innerText('.reference-code');
    assert.equal((await call('dashboard', a)).entries.length, 4);
    await page.route(
      '**/api/office',
      async (route) => {
        const result = await route.fetch();
        assert.equal(result.status(), 200);
        await route.fulfill({
          status: 503,
          json: { error: 'Simulated interruption' },
        });
      },
      { times: 1 },
    );
    await page.click('[data-submit-request]');
    await page.waitForSelector('button:has-text("Retry submission")');
    assert.equal(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem('inkbyte-v1-cart')).length,
      ),
      1,
    );
    await page.click('[data-submit-request]');
    await page.waitForSelector('h1:has-text("Order received")');
    assert.equal(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem('inkbyte-v1-cart')).length,
      ),
      0,
    );
    assert.equal(
      await page.locator('.success-panel a[href*="wa.me"]').count(),
      0,
    );
    await shot('orderResult');
    const after = await call('dashboard', a);
    assert.equal(after.entries.length, 5);
    const sale = after.entries.find((e) => e.ref === id);
    assert.equal(sale.contact.locality, '5th Main, Peenya');
    assert.equal(sale.contact.landmark, 'Opposite City Park');
    await call('delete', b, { ref: id, version: 1 }, 403);
    await call('delete', null, { ref: id, version: 1 }, 401);
    await call('delete', a, { ref: id, version: 42 }, 409);
    assert.equal(sale.source, 'Order');
    assert.equal(sale.estimate, 120360);
    assert.match(sale.items[0].details, /200 GSM/);
    assert.equal(sale.confirmed, 0);
    assert.equal(sale.paid, 0);
    await page.goto(base + '/admin');
    await page.fill('input[name=email]', owner);
    await page.fill('input[name=password]', password);
    await page.click('.ib-login .primary');
    await page.waitForSelector('h2:has-text("Orders awaiting confirmation")');
    await page.click('button:has-text("View pending")');
    await page.waitForSelector('.ib-line:has-text("Guest Sale")');
    await shot('pendingOrders');
    await page.click('.ib-line:has-text("Guest Sale")');
    assert.match(await page.innerText('.ib-sheet'), /200 GSM/);
    assert.match(
      await page.innerText('.ib-destination address'),
      /Opposite City Park/,
    );
    await page.waitForFunction(
      () => document.querySelector('.ib-order-product img')?.naturalWidth > 0,
    );
    await shot('addressDetail');
    const button = (name) =>
      page.getByRole('button', { name, exact: true }).click();
    await button('Delete order');
    await button('Keep order');
    await button('Delete order');
    await button('Confirm deletion');
    await page.waitForSelector('.ib-sheet', { state: 'detached' });
    const guestRow = page.locator('.ib-line:has-text("Guest Sale")');
    await guestRow.waitFor({ state: 'hidden' });
    await page.selectOption('select[aria-label="Filter"]', 'Deleted');
    await guestRow.waitFor();
    assert.ok(
      await guestRow
        .locator('img')
        .first()
        .evaluate(async (img) => {
          await img.decode();
          return img.naturalWidth > 0;
        }),
    );
    await guestRow.click();
    await button('Restore order');
    await page.waitForSelector('.ib-sheet', { state: 'detached' });
    await guestRow.waitFor({ state: 'hidden' });
    const restored = (await call('dashboard', a)).entries.find(
      (e) => e.ref === id,
    );
    assert.equal(restored.version, 3);
    assert.equal(restored.stage, sale.stage);
    assert.ok(!restored.deletedAt);
    const paidOrder = after.entries.find((e) => e.ref === row.ref);
    const hidden = await call('delete', a, {
      ref: row.ref,
      version: paidOrder.version,
    });
    const deleted = hidden.entries.find((e) => e.ref === row.ref);
    assert.ok(deleted.deletedAt);
    for (const key of ['paid', 'total', 'confirmed', 'items', 'stage'])
      assert.deepEqual(deleted[key], paidOrder[key]);
    assert.deepEqual(hidden.inventory, after.inventory);
    const status = await call('login', b, { registered: Date.now() - 1000 });
    assert.deepEqual(status.orders, [{ ref: row.ref, stage: paidOrder.stage }]);
    await call('restore', a, { ref: row.ref, version: deleted.version });
    // Verify list editing against the same order submitted by the customer.
    await page.selectOption('select[aria-label="Filter"]', 'Pending');
    await guestRow.click();
    await button('Edit items');
    await page.fill('.ib-adjust [name=quantity]', '300');
    await button('Add item');
    await page
      .locator('.ib-adjust select')
      .last()
      .selectOption('cobalt-and-chrome-pen');
    await page.locator('.ib-adjust [name=quantity]').last().fill('5');
    await button('Save items');
    await page.waitForSelector('.ib-order-product:has-text("P-01")');
    assert.match(await page.innerText('.ib-sheet'), /× 300/);
    await button('Edit items');
    await button('Remove item 1');
    await button('Save items');
    await page.waitForSelector('.ib-adjust', { state: 'detached' });
    assert.equal(await page.locator('.ib-order-product').count(), 1);
    await button('Close panel');
    await page.click('[aria-label=Menu]');
    await page.click('.ib-nav:has-text("Products")');
    await button('Add product');
    await page.fill('.ib-editor [name=name]', 'Sample blue pen');
    await page.fill(
      '.ib-editor [name=description]',
      'Only in the local test catalogue.',
    );
    await page.fill('.ib-editor [name=price]', '55');
    await page.setInputFiles('.ib-editor input[type=file]', 'dist/favicon.png');
    await page.waitForSelector('.ib-photo-preview');
    await shot('addProduct');
    await button('Publish product');
    const entry = page.locator('.ib-jump:has-text("Sample blue pen")');
    await entry.waitFor({ timeout: 12000 });
    await entry.click();
    const link = await page
      .getByRole('link', { name: 'View product' })
      .getAttribute('href');
    assert.match(link, /^\/products\/sku-p-/);
    await page.waitForFunction(
      () =>
        document.querySelector('.ib-sheet .ib-order-thumb')?.naturalWidth > 0,
    );
    await shot('productEditor');
    const productPage = await browser.newPage();
    productPage.setDefaultTimeout(18000);
    productPage.on('pageerror', (e) => console.log(e.message));
    await productPage.goto(base + link);
    await productPage.waitForSelector('#product-form', { timeout: 18000 });
    assert.match(
      await productPage.innerText('.detail-info'),
      /Sample blue pen/,
    );
    assert.match(await productPage.innerText('.detail-price'), /55/);
    await productPage.waitForFunction(
      () => document.querySelector('.detail-artwork img')?.naturalWidth > 0,
    );
    const gridResponse = await productPage.goto(base + '/collections/pens');
    const gridHtml = (await gridResponse.text()).split(
      '<script>self.__next_f',
    )[0];
    assert.match(gridHtml, /class="product-card"/);
    assert.match(gridHtml, /Sample blue pen/);
    await productPage.waitForSelector('.product-card');
    await productPage.waitForFunction(() => !!window.INKBYTE);
    const found = await productPage.evaluate(() =>
      window.INKBYTE.products.some((p) => p.name === 'Sample blue pen'),
    );
    assert.equal(found, true);
    const saved = (await call('dashboard', a)).listings.find(
      (x) => x.name === 'Sample blue pen',
    );
    const penOrder = {
      ...req,
      ref: 'IB-QUOTE-PENBUY1',
      source: 'Order',
      estimate: 6490,
      items: [{ id: saved.id, qty: 1, revision: saved.revision }],
    };
    await call('submit', null, penOrder);
    await page.fill('.ib-stock-edit [name=count]', '38');
    await page.click('.ib-stock-edit .primary');
    await entry.filter({ hasText: '38 remaining' }).click();
    await page.selectOption('.ib-stock-edit select', 'remove');
    await page.fill('.ib-stock-edit [name=count]', '8');
    await page.click('.ib-stock-edit .primary');
    await entry.filter({ hasText: '30 remaining' }).click();
    await button('Remove from store');
    await button('Confirm removal');
    await entry.waitFor({ state: 'detached' });
    await page.selectOption('select[aria-label="Filter"]', 'Removed');
    await entry.click();
    await productPage.goto(base + link);
    assert.equal(await productPage.locator('#product-form').count(), 0);
    await call('submit', null, { ...penOrder, ref: 'IB-QUOTE-OLDPEN1' }, 409);
    await button('Restore to store');
    await page.waitForSelector('.ib-sheet', { state: 'detached' });
    await entry.waitFor();
    await productPage.goto(base + link);
    await productPage.waitForSelector('#product-form');
    await entry.click();
    await page.fill('.ib-editor [name=price]', '67.50');
    await button('Save product');
    await entry.filter({ hasText: '67.50' }).waitFor();
    await productPage.reload();
    await productPage.waitForSelector('#product-form');
    assert.match(await productPage.innerText('.detail-price'), /67.50/);
    await entry.click();
    await button('Remove from store');
    await button('Confirm removal');
    await entry.waitFor({ state: 'detached' });
    const change = {
      mode: 'save',
      id: saved.id,
      revision: saved.revision + 4,
      name: 'Revised test pen',
      description: 'Updated description',
      price: null,
    };
    const changed = await call('listing', a, change);
    const original = changed.entries.find((x) => x.ref === penOrder.ref);
    assert.equal(original.source, 'Order');
    assert.equal(original.items[0].name, 'Sample blue pen');
    await call('listing', a, change, 409);
    const result = (await call('dashboard', a)).entries.find(
      (x) => x.ref === penOrder.ref,
    );
    assert.equal(result.source, 'Order');
    assert.equal(result.items[0].name, 'Sample blue pen');
    await productPage.close();
    await call('listing', b, { mode: 'archive', id: 'p16', revision: 0 }, 403);
    await call(
      'listing',
      null,
      { mode: 'archive', id: 'p16', revision: 0 },
      401,
    );
    assert.deepEqual(errors, []);
    console.log(
      'PASS private office, customer isolation, guest submission, deduplication, stock, order progression address editing, thumbnails, owner deletion, restoration and mobile session.',
    );
  } catch (error) {
    if (process.env.SHOT)
      for (const [i, page] of browser
        .contexts()
        .flatMap((c) => c.pages())
        .entries()) {
        await page
          .screenshot({ path: process.env.SHOT + 'error' + i + '.png' })
          .catch(() => {});
        console.log((await page.locator('body').innerText()).slice(-430));
      }
    throw error;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
