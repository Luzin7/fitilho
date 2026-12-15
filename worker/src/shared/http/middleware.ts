export function mutationAllowed(request: Request): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) return true;
  const site = request.headers.get('Sec-Fetch-Site');
  if (site === 'cross-site' && !request.headers.get('Origin')) return false;
  return /^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('Content-Type') || '') || site === 'same-origin';
}
