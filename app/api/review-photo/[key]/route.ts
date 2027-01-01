import { reviewImage } from '@/lib/office/shop';
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, {params}:{params: Promise<{key:string}>}) {
  const image = await reviewImage((await params).key);
  return new Response(image ? Uint8Array.from(image) : null, {
    status: image ? 200 : 404,
    headers: {'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'},
  });
}
