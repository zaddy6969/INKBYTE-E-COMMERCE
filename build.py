"""Produce a buildless development preview and a fully self-contained HTML."""
from pathlib import Path
from decimal import Decimal, ROUND_HALF_UP
import json, base64, hashlib, sys, re
from PIL import Image
ROOT=Path(__file__).parent
DIST=ROOT/'dist'
data=json.loads((ROOT/'catalogue.json').read_text())
additions = json.loads((ROOT / 'catalogue-additions.json').read_text(encoding='utf-8'))
categories = {category['id']: category for category in data['categories']}
product_ids = {item['id'] for item in data['products']}

for item in additions:
    if item['id'] in product_ids:
        raise ValueError(f"Duplicate product ID: {item['id']}")
    product_ids.add(item['id'])
    category = categories[item['category']]
    data['products'].append({
        **item,
        'division': category['division'],
        'art': category['art'],
        'min': None,
        'max': None,
        'unit': item.get('unit', 'pack of 100' if category['id'] == 'visiting-cards' else 'item'),
        'isNew': True,
    })

products = {item['id']: item for item in data['products']}
for product_id, item in products.items():
    price = item.get('price')
    # Store the regular unit price separately from the selling amount.
    if price is not None and item.get('regularPrice') is None:
        item['regularPrice'] = float((Decimal(str(price)) * Decimal('1.20')).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))
    regular_price = item.get('regularPrice')
    for amount in (price, regular_price):
        if amount is None:
            continue
        if type(amount) not in (int, float) or not (0 < amount < float('inf')) or Decimal(str(amount)).as_tuple().exponent < -2:
            raise ValueError(f'Invalid price for {product_id}. Use a positive INR amount with up to two decimal places.')
    if regular_price is not None and (price is None or regular_price <= price):
        raise ValueError(f'Regular price for {product_id} must be above its selling price.')
    if 'sizePrices' in item:
        variants = item['sizePrices']
        if not isinstance(variants, dict) or not variants or any(not isinstance(k,str) or not k or type(v) not in (int,float) or not 0 < v < float('inf') or Decimal(str(v)).as_tuple().exponent < -2 for k,v in variants.items()):
            raise ValueError(f'Invalid size prices for {product_id}')
        if price != min(variants.values()):
            raise ValueError(f'Starting price must match lowest size price for {product_id}')
    if 'gstExtra' in item and type(item['gstExtra']) is not bool:
        raise ValueError(f'gstExtra for {product_id} must be true or false.')
    if item.get('gstExtra') and price is None:
        raise ValueError(f'Selling price required to show GST for {product_id}.')
    if 'quantityOptions' in item:
        options = item['quantityOptions']
        if (not isinstance(options, dict) or set(options) != {'min', 'max', 'step'}
                or any(type(value) is not int for value in options.values())
                or not 1 <= options['min'] <= options['max'] <= 10000
                or options['step'] < 1
                or (options['max'] - options['min']) % options['step']):
            raise ValueError(f'Invalid quantity dropdown for {product_id}')

photo_manifest = json.loads((ROOT / 'product-photos.json').read_text(encoding='utf-8'))
photo_sheets = {}
photographed = set()

for sheet in photo_manifest['sheets']:
    key = sheet['id']
    if key in photo_sheets:
        raise ValueError(f'Duplicate photo sheet: {key}')
    if not (DIST / sheet['src']).is_file():
        raise FileNotFoundError(sheet['src'])
    if len(sheet['products']) != sheet['columns'] * sheet['rows']:
        raise ValueError(f'Photo sheet {key} must have one product per tile')
    photo_sheets[key] = {
        field: sheet[field] for field in ('src', 'width', 'height', 'columns', 'rows')
    }
    for index, product_id in enumerate(sheet['products']):
        if product_id in photographed:
            raise ValueError(f'Multiple photos assigned to {product_id}')
        products[product_id]['photo'] = {'sheet': key, 'index': index}
        photographed.add(product_id)

missing = products.keys() - photographed
if missing:
    raise ValueError(f'Missing product photos: {", ".join(sorted(missing))}')
# Keep the primary image stable for catalogue cards, saved items and the cart.
# Additional views are independent references, allowing both image sheets and
# individual product photographs to use the same gallery renderer.
for item in products.values():
    item['gallery'] = [{**item['photo'], 'label': 'Overview'}]

gallery_path = ROOT / 'product-gallery.json'
gallery_manifest = json.loads(gallery_path.read_text(encoding='utf-8')) if gallery_path.exists() else {'sheets': []}
for sheet in gallery_manifest['sheets']:
    key = sheet['id']
    if key in photo_sheets:
        raise ValueError(f'Duplicate photo sheet: {key}')
    image_path = (DIST / sheet['src']).resolve()
    if not image_path.is_relative_to(DIST.resolve()) or not image_path.is_file():
        raise FileNotFoundError(sheet['src'])
    if image_path.suffix.lower() != '.webp':
        raise ValueError(f'Gallery image {key} must use WebP')
    for field in ('width', 'height', 'columns', 'rows'):
        if type(sheet[field]) is not int or sheet[field] <= 0:
            raise ValueError(f'Invalid {field} for gallery sheet {key}')
    if len(sheet['products']) != sheet['columns'] * sheet['rows']:
        raise ValueError(f'Gallery sheet {key} must have one product per tile')
    label = sheet.get('label', '').strip()
    if not label or len(label) > 80:
        raise ValueError(f'Gallery sheet {key} needs a short view label')
    photo_sheets[key] = {
        field: sheet[field] for field in ('src', 'width', 'height', 'columns', 'rows')
    }
    for index, product_id in enumerate(sheet['products']):
        if product_id not in products:
            raise ValueError(f'Unknown gallery product: {product_id}')
        gallery = products[product_id]['gallery']
        if any(view['label'].casefold() == label.casefold() for view in gallery):
            raise ValueError(f'Duplicate gallery view for {product_id}: {label}')
        if len(gallery) >= 4:
            raise ValueError(f'Too many gallery images for {product_id}; use up to four')
        gallery.append({'sheet': key, 'index': index, 'label': label})
# Finished visiting-card samples replace all old blank catalogue/gallery views.
card_samples = json.loads((ROOT / 'card-samples.json').read_text())['samples']
for product_id, sample in card_samples.items():
    item = products[product_id]
    if not item.get('cardType'):
        raise ValueError(f'Card sample assigned to non-card product: {product_id}')
    source = (DIST / sample['src']).resolve()
    if not source.is_relative_to(DIST.resolve()) or not source.is_file():
        raise FileNotFoundError(sample['src'])
    key = 'finished-card-' + product_id
    photo_sheets[key] = {**{k: sample[k] for k in ('src', 'width', 'height')}, 'columns': 1, 'rows': 1}
    item['photo'] = {'sheet': key, 'index': 0}
    item['gallery'] = [{**item['photo'], 'label': 'Finished sample · front & back'}]
    for index, view in enumerate(sample.get('gallery', []), 1):
        source = (DIST / view['src']).resolve()
        if not source.is_relative_to(DIST.resolve()) or not source.is_file():
            raise FileNotFoundError(view['src'])
        with Image.open(source) as image:
            if image.size != (view['width'], view['height']):
                raise ValueError(f'Wrong card gallery dimensions: {source}')
        view_key = f'{key}-{index}'
        photo_sheets[view_key] = {**{k: view[k] for k in ('src', 'width', 'height')}, 'columns': 1, 'rows': 1}
        item['gallery'].append({'sheet': view_key, 'index': 0, 'label': view['label']})
    if len(item['gallery']) != 3:
        raise ValueError(f'Visiting card {product_id} must have three finished gallery views')
    item['cardSample'] = {k: v for k, v in sample.items() if k not in ('src', 'width', 'height', 'gallery')}
# Retire listings without reusing their product numbers or moving atlas tiles.
retired = set(json.loads((ROOT / 'retired-products.json').read_text()))
if retired - products.keys():
    raise ValueError('Unknown retired product ID')
data['products'] = [item for item in data['products'] if item['id'] not in retired]
# Numbers are stored per product so reordering or retiring a listing cannot renumber others.
product_numbers = json.loads((ROOT / 'product-numbers.json').read_text())
legacy_numbers = json.loads((ROOT / 'legacy-product-numbers.json').read_text())
for numbers in (product_numbers, legacy_numbers):
    if len(set(numbers.values())) != len(numbers):
        raise ValueError('Product numbers must be unique')
category_prefixes = {}
for item in data['products']:
    product_id = item['id']
    code = product_numbers.get(product_id, '')
    if not re.fullmatch(r'[A-Z]+-(?:0[1-9]|[1-9][0-9]+)', code):
        raise ValueError(f'Missing or invalid product number for {product_id}')
    prefix = code.split('-')[0]
    if prefix == 'INK' or category_prefixes.setdefault(item['category'], prefix) != prefix:
        raise ValueError(f'Incorrect section prefix for {product_id}: {code}')
    item['productNumber'] = code
    if product_id in legacy_numbers:
        item['legacyProductNumber'] = legacy_numbers[product_id]
if len(set(category_prefixes.values())) != len(category_prefixes):
    raise ValueError('Each section needs its own product prefix')

active_sheets = {view['sheet'] for item in data['products'] for view in item['gallery']}
photo_sheets = {key: sheet for key, sheet in photo_sheets.items() if key in active_sheets}

# Catalogue cards download a small individual image, not the full studio atlas.
thumb_dir = DIST / 'assets/products/thumbnails'
thumb_dir.mkdir(parents=True, exist_ok=True)
images = {}
for item in data['products']:
    photo = item['photo']
    sheet = photo_sheets[photo['sheet']]
    source = DIST / sheet['src']
    if source not in images:
        image = Image.open(source)
        image.load()
        if image.size != (sheet['width'], sheet['height']):
            raise ValueError(f'Incorrect image dimensions: {source}')
        images[source] = (image, hashlib.sha256(source.read_bytes()).hexdigest()[:12])
    image, digest = images[source]
    col, row = photo['index'] % sheet['columns'], photo['index'] // sheet['columns']
    width, height = image.width / sheet['columns'], image.height / sheet['rows']
    tile = image.crop((round(col*width), round(row*height), round((col+1)*width), round((row+1)*height)))
    tile.thumbnail((480, 480), Image.Resampling.LANCZOS)
    target = thumb_dir / f'{item["id"]}-{digest}-480.webp'
    if not target.exists():
        tile.save(target, 'WEBP', quality=82, method=6)
    photo['thumbnail'] = target.relative_to(DIST).as_posix()
    photo['thumbnailWidth'], photo['thumbnailHeight'] = tile.size
    item['gallery'][0].update(photo)
data['photoSheets'] = photo_sheets
data['cardPricing'] = json.loads((ROOT / 'card-pricing.json').read_text())

template=(DIST/'template.html').read_text()
html=template.replace('__CATALOGUE__',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c'))
# Version CSS and scripts together so returning visitors cannot mix releases.
production = html
for filename in ('styles.css', 'artwork.js', 'cards.js', 'app.js'):
    digest = hashlib.sha256((DIST / filename).read_bytes()).hexdigest()[:12]
    production = production.replace(f'"{filename}"', f'"{filename}?v={digest}"')
(DIST/'index.html').write_text(production)
if '--standalone' not in sys.argv:
    print(f'Built {len(data["products"])} products with optimised catalogue thumbnails.')
    sys.exit(0)
standalone=html.replace('<link rel="stylesheet" href="styles.css">','<style>\n'+(DIST/'styles.css').read_text()+'\n</style>')
for script in ('artwork.js','cards.js','app.js'):
    standalone=standalone.replace(f'<script src="{script}"></script>','<script>\n'+(DIST/script).read_text()+'\n</script>')
for filename,mime in [('hero.webp','image/webp'),('inkbyte-logo.png','image/png')]:
    asset=DIST/'assets'/filename
    if asset.exists():
        standalone=standalone.replace('src="assets/'+filename+'"','src="data:'+mime+';base64,'+base64.b64encode(asset.read_bytes()).decode()+'"')
for sheet in photo_sheets.values():
    src = sheet['src']
    encoded = base64.b64encode((DIST / src).read_bytes()).decode()
    standalone = standalone.replace(json.dumps(src), json.dumps(f'data:image/webp;base64,{encoded}'), 1)
for item in data['products']:
    src = item['photo']['thumbnail']
    encoded = base64.b64encode((DIST / src).read_bytes()).decode()
    standalone = standalone.replace(json.dumps(src), json.dumps(f'data:image/webp;base64,{encoded}'))
(ROOT/'INKBYTE-preview.html').write_text(standalone)
print(f'Built {len(data["products"])} products; standalone HTML: {(ROOT/"INKBYTE-preview.html").stat().st_size:,} bytes')
