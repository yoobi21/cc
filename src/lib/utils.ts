// Shared helpers: API client, permission list, health status/score.
export const PERMS = ['vehicle:create', 'vehicle:edit', 'vehicle:delete', 'service:create'];
export const api = (p: string, m = 'GET', b?: any) =>
  fetch('/api/' + p, {
    method: m,
    headers: {'content-type': 'application/json'},
    body: b ? JSON.stringify(b) : undefined,
  }).then(async (r) => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw j.error ?? 'server';
    return j;
  });
export const statusOf = (h: number) =>
  h >= 70 ? ['good', 'ok'] : h >= 40 ? ['attention', 'wn'] : ['critical', 'cr'];
export const healthScore = (v: any) => Math.round(v.h.reduce((a: number, b: number) => a + b) / 5);
