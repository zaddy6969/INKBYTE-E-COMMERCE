import { photo } from '@/lib/listing-store';
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const body = await photo((await params).key);
  return body
    ? new Response(body, {
        headers: {
          'Content-Type': 'image/webp',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      })
    : new Response(null, { status: 404 });
}
