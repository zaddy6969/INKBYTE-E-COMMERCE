# INKBYTE storefront

Production: https://inkbyte.co

## Development

Node.js 22 or 24 is recommended. Install with `npm ci`, run `npm run dev`, and open http://localhost:3000. Run `npm run build` for the production build and `npm start` to serve it. Vercel builds the connected repository using `vercel.json`.

The storefront uses Next.js, React, TypeScript, Tailwind CSS and Framer Motion. The homepage, shared navigation and footer are React components in `components/storefront.tsx`; the visual system is in `app/globals.css`. Fonts are bundled locally. Reduced-motion preferences are respected.

Existing hash URLs, customisation, galleries, search, saved products, cart and quotation flows are retained through the delegated commerce runtime in `dist/app.js`, `dist/cards.js` and `dist/artwork.js`. The React shell owns the header, homepage and footer; the runtime owns only the route content and drawer. This bridge preserves existing product links and browser-local selections while the interface is modernised.

## Catalogue and images

The catalogue contains 231 products. Each section has a unique prefix and starts at 01. Assign the next unused code in `product-numbers.json` when adding a product. Keep existing assignments, including retired codes, so previous orders remain identifiable. The original INK codes in `legacy-product-numbers.json` are search aliases for older enquiries.

Source data and photo mappings remain in the root JSON files. Install Python build dependencies with `python -m pip install -r requirements-build.txt`, then run `python build.py` after changing catalogue data, photo mappings or the legacy template/runtime. Commit the generated `dist/index.html` alongside source changes.

`npm run build` runs `scripts/prepare-next.mjs`, which extracts the compiled catalogue and copies the existing optimised assets and versioned runtime into Next.js public files. The generated `public/` and `generated/` directories are ignored. Do not edit these generated files directly.

Run `npm run test:catalogue` for catalogue, drinkware, search, visiting-card pricing and keychain regression checks. These cover product routes, image references, quantity totals, 18% GST and existing quotation rules.

## Enquiries and account scope

Approved contacts: support@inkbyte.co and +91 96067 96764. Footer links use these details. Customers review their selection and explicitly submit directly to Inkbyte. Priced carts enter Orders as Pending. Bulk pricing, custom enquiries and carts with unpriced items enter Enquiries. Customers can download a PDF and attach artwork from the submitted receipt. Preparing a request does not submit an order or take payment. Guests keep their saved products and cart in the browser. Sign-in is optional and the cart stays local.

Firebase Authentication handles email and password sign-in, verification and password resets. After email verification, sign in once. Firebase restores verified accounts on this browser across tabs and restarts. Sign out before leaving a shared device. Signed-in favourites and quote reference numbers sync to the Singapore Realtime Database. Full signed-in drafts stay in session storage until sign-out. Guests and customers use separate lists.

The public Firebase web config lives in `lib/customer.ts`. Keep the deployed database rules aligned with `database.rules.json`. Store account data remains private to each verified user. Office data has separate permissions. Never put administrative credentials in the frontend. For the local account test, start the built app on 127.0.0.1:3202 and run `firebase emulators:exec --project demo-inkbyte --only auth,database "node tests/account.cjs"` with Firebase CLI and Java installed.

Search currently provides local ranked product/code/category matches, typo/alias handling and recent searches.

## Flyer pricing

Set the base price per 120 GSM flyer in the dashboard. Paper weight is applied first. Below 200 pieces the rate is unchanged. At 200 the rate falls 10%, then at 400 it falls 5% from that reduced rate. From 500 to 1,000 each additional full hundred takes off 4% of the 500-piece rate. This reaches 20% off that rate at 1,000 (31.6% off the original). The final rate continues above 1,000. Round each line total to paise before GST, retaining fractional paise in the unit rate.

Both the storefront and listing editor use `lib/flyer-rates.json`, indexed by full hundreds with 10,000 representing 100%. Regenerate the catalogue after changing this table. Run `node tests/flyers.cjs` and `node tests/listing-conflicts.cjs` to check the storefront and admin totals.

## Catalogue management

In Products, use Add product to publish a standard listing with a category code, photo, description and optional rate. Prices are entered in INR before GST. Leave the price blank for a quotation. Existing size and card pricing tables remain in the catalogue code. Use Remove from store to hide a listing and the Removed filter to restore it. Use the category filter to narrow the list. Flyer listings support minimum, maximum and quantity steps. Stock counts remain private and separate from visibility. Count in individual pieces.

The server checks Firebase owner permissions before editing the private Vercel Blob catalogue. Keep BLOB_READ_WRITE_TOKEN server-side. Production uses the shop/ prefix. Previews use test/. The local Firebase emulator uses a separate temporary directory. Only upload product photos intended for public viewing. The public photo route serves processed WebP images by ID. Archive preserves existing images and product history.

Successful submissions clear the purchased lines. Unconfirmed submissions retain the bag and the original reference for retry. Edit items on a pending order to correct products, quantities or specifications. Confirm a new amount after editing. Confirmed orders lock the item list.

## Owner dashboard

Use `/admin` with the verified password account identified by the private Realtime Database string `/officeOwner`. Only a Firebase project administrator can set that key. Remove the key to revoke dashboard access. An absent value denies access. Opening or leaving the dashboard preserves the store login. Owner access requires re-verification after eight hours under the database rules. Explicit sign-out clears the shared login across tabs.

`/api/office` uses the caller's Firebase ID token and database rules. Do not log request bodies, bearer tokens or database URLs with query strings. A guest can submit a request. Their private receipt key opens only a limited order summary. Treat enquiries as untrusted and check customer details and quantities before confirming. A local draft, PDF or direct WhatsApp message is not a submitted request. The owner can enter phone or WhatsApp enquiries manually. No historic drafts are imported. Verified storefront login timestamps are recorded by account, with the latest 60 shown. The owner can search requests, record the agreed amount inclusive of extras and tax, track received payments, print summaries, advance production and export CSV. Open the dashboard after deployment to sync existing stock. Confirmations deduct pieces counted since the last stock update. Zero stock disables ordering, and uncounted products remain orderable. A pending request does not reserve stock.

Checkout supports full Indian delivery addresses and PIN-only estimates. Customers can review and edit their details before submission. Confirm the address before dispatch. The form checks required fields, state or union territory and PIN format only.

Open an order in the owner dashboard and select Delete order, then Confirm deletion. Use the Deleted filter in the same section to restore it. Deletion hides a record from the main list and preserves customer status, history, sales, stock and payments. Cancellation, refunds and personal data erasure are separate actions.

The office reads its full dataset per refresh. Monitor usage and archive old records as the dataset grows. Apply rate limits at the edge and monitor the write-only inbox for spam. Shoppers see the agreed balance and any active payment link. Internal notes stay private. When a customer requests erasure, review the office records separately from authentication and saved references.

Run `npm run build`, start `INKBYTE_EMULATOR=1 npx next start -H 127.0.0.1 -p 3202`, and use `firebase emulators:exec --project demo-inkbyte --only auth,database "INKBYTE_EMULATOR=1 node tests/office.cjs"`. The test resets demo users and office records only on loopback. Never enable emulator mode for deployed builds.

### Leads, customers and sales

Open **Leads** for website and manual enquiries. Save the quoted total in rupees, status and optional validity date. The saved enquiry stays open for printing. Use **Show on customer receipt** to publish a saved, current Sent or Accepted quotation to the original receipt and the linked account, if present. This shares the quoted total and validity without sending a message. Manual entries have no customer receipt. Use **Remove from receipt** to withdraw a quote. Changing the quote or its products clears sharing. If customer sync fails, retry **Sync customer view** before relying on a change. Hiding a record is internal and does not withdraw a quotation or revoke downloaded PDFs.

**Expiring soon** lists sent quotes valid through today or the next three days in India time. Acceptance does not book a sale or reserve inventory. Confirm the order separately. Revising the products clears the current quote.

Set a follow-up on an enquiry or a repeat-order reminder on a confirmed order. **Due now** includes overdue tasks in India time. Optional browser alerts work while admin is open. No customer message is sent by scheduling a reminder. **Customers** includes guest orders matched by phone. Check the customer and products before saving a repeat enquiry.

**Sales → Balance due** filters the order list and CSV to unpaid and partly paid orders. Summary totals still cover the whole period. **Sales** uses the confirmation date in India and payments received to date. Hidden sales count until cancelled. Open **Missing costs** to enter direct costs and the tax included in each agreed total. Gross profit equals the confirmed amount less included tax and direct costs, for costed orders only. Overheads are excluded.

## Connected orders

New requests use the private Blob store for receipt summaries, account history, addresses, artwork and promotions. The public availability endpoint exposes sold-out IDs and published reviews. Keep receipt keys private. If the dashboard reports a failed sync, retry from order details. The account shows the latest 100 synced orders. Earlier Firebase status records remain visible.

Customers can send one JPG, PNG or WebP up to 3 MB per line on the original receipt before production. Use email with the order reference for other formats. After confirmation, enter the courier, tracking number and HTTPS tracking link on the order. This does not book a shipment. The downloadable pro forma PDF is an estimate for confirmed work and cannot serve as a GST tax invoice.

Under Settings, enable desktop alerts while the dashboard is open, create or pause percentage coupons and moderate reviews. Coupon expiry follows Indian time. Check all estimates, discounts, tax and delivery charges before entering the agreed total. Only delivered purchases are eligible for review.

Optional production integrations use server-only Vercel environment variables. Redeploy after changing them.

- Set `RESEND_API_KEY` and `INKBYTE_FROM` with a verified sender for receipt and confirmation emails. Set `INKBYTE_ALERT_EMAIL` for new request alerts to the owner.
- Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` together. Create a payment link for a confirmed order from order details. Use Check payment to verify settlement against the reference, INR amount and outstanding balance. Reconcile with the provider if a request times out. Cancel outstanding links before making changes. Refunds and courier bookings remain manual.

After building, run `node tests/connected.cjs --api` with ports 9000 and 3217 free. Omit `--api` to include the Chromium checkout flow. Run `node tests/providers.cjs` for isolated email and payment simulations. With Playwright Chromium installed, run `node tests/session.cjs` for login persistence, tab sync, owner access and explicit sign-out checks.

## Publishing

Build and regression checks must pass before publishing. Verify home, catalogue, product galleries, search, saved items, cart and visiting-card customisation at desktop and mobile sizes. Deploy through the existing Git-connected Vercel project. Keep production aliases on the verified production build.

## Product discovery

As confirmed on 19 December 2026, all priced products are Inkbyte branded and available to order. The catalogue preparation step supplies these facts to both product page renderers and the Google Product schema. The latest stock snapshot overrides default availability. Review it when adding brands or changing availability. Keep internal product numbers as SKUs. Only publish product reviews, ratings, shipping fees, delivery windows and returns after verification. Run `node tests/seo.cjs` after the production build to audit each page.

Next.js generates the product and collection pages, canonical metadata and sitemap from the prepared catalogue. Keep shared names and group membership in sync between lib/catalogue.ts and the browser runtime. Missing descriptions are filled from scripts/product-copy.mjs by section code. The first 32 matching products render immediately and subsequent batches append on scroll.

After a production build, run node tests/filters.cjs, node tests/orders.cjs and node tests/storefront.cjs. With Next listening on port 3202, run node tests/discovery.cjs to check sitemap URLs, direct product links, mobile search, quotation drafts and catalogue behaviour. These checks never send a message.

## Loading and asset checks

Run `node tests/loading.cjs` against a production build on port 3202. It checks the first HTML response for every collection, delayed scripts, a failed thumbnail, saved items across tabs and recovery after a blocked script. Build preparation renders the initial product grid with the same catalogue functions as the browser. Only active sheets, thumbnails, campaigns, branding and PDF assets are published. The public assets and runtime directories are regenerated on every build. Keep source images referenced by the Python build manifests even if a finished card sample supersedes them online.

## Product image delivery

The Next.js build runs `scripts/product-images.mjs` on the approved catalogue sources. It separates contact-sheet tiles, curates similar views, builds close-ups, and prepares dedicated thumbnails and individual photos under `public/assets/views`. B-06, B-07 and F-01 use illustrative studio renderings. Check framing when replacing a source or changing a gallery order.

The enlarged viewer shows that view immediately and requests a cached 3840-pixel long-edge WebP from `/zoom/[image]`. These are upscaled renditions. Use higher-resolution photography wherever available. The route accepts only content keys in the generated manifest. Run `node tests/gallery.cjs` on port 3202 after a production build to verify gallery assets and enlarged-view behaviour.

## Shopping and quotes

F-05 is retired and redirects to F-01. Product codes are reserved. Only the regular prices explicitly stored on products are displayed. Quote-only items, branding, shipping and hamper packaging require confirmation.

The hamper builder shares quantities across components in a set. Customers can compare three products and keep eight recent drafts per browser. Receipts are shown after the store acknowledges the same reference. Retrying a submission reuses that reference. Treat the displayed customer estimate as unverified and agree the final total before confirming the order.

With the production build on port 3202, run `node tests/shopping.cjs` to check the retired link, comparison, cart editing, logo mockups, hamper quantities, multilingual messages, history and PDF download.

## Search visibility

Keep the category copy in `lib/collection-guides.json` aligned with the catalogue. After a production build, run `node tests/seo.cjs` to check the link graph without JavaScript, image sitemap, titles, descriptions, breadcrumbs and price data. Items sold by quotation alone use ItemPage markup until accurate offer details are available. The sitemap remains at https://inkbyte.co/sitemap.xml.
