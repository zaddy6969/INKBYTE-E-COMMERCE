import sharp from 'sharp';
import { join } from 'node:path';
import sources from '@/generated/zoom.json';

// Only catalogue views are eligible. No user-supplied file paths, URLs or sizes.
const pending = new Map<string, Promise<Buffer>>();
// Keep memory bounded even when several visitors open galleries at once.
const lanes = Array.from({length: 2}, () => Promise.resolve());
let lane = 0;
async function enlargement(key: keyof typeof sources) {
  const input = join(process.cwd(), 'public', sources[key]);
  return sharp(input)
    .resize(3840, 3840, { fit: 'inside', kernel: 'lanczos3' })
    .sharpen()
    .webp({ quality: 92, effort: 1 })
    .toBuffer();
}

export async function GET(_request: Request, { params }: { params: Promise<{ image: string }> }) {
  const { image } = await params;
  if (!Object.hasOwn(sources, image)) return new Response(null, {status: 404});
  let work = pending.get(image);
  if (!work) {
    const slot = lane;
    lane = (lane + 1) % lanes.length;
    work = lanes[slot].then(() => enlargement(image as keyof typeof sources))
      .finally(() => pending.delete(image));
    lanes[slot] = work.then(() => {}, () => {});
    pending.set(image, work);
  }
  const bytes = await work;
  return new Response(new Uint8Array(bytes), {headers: {
    'Content-Type':'image/webp',
    'Cache-Control':'public, max-age=31536000, immutable',
    'Vercel-CDN-Cache-Control':'public, max-age=31536000',
  }});
}
