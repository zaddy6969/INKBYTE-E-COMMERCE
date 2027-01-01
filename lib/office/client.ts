import type { User } from 'firebase/auth';
export async function office<T>(
  action: string,
  user: User | null,
  data: unknown = {},
): Promise<T> {
  const token = user && (await user.getIdToken());
  const res = await fetch('/api/office', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(action === 'review' ? { 'x-inkbyte-review': '1' } : {}),
      ...(action === 'listing' ? { 'x-inkbyte-listing': '1' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    signal: AbortSignal.timeout(action === 'listing' ? 40000 : 16000),
    body: JSON.stringify({ action, data }),
  });
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(result.error || 'Please try again.'), {
      status: res.status,
    });
  return result;
}
