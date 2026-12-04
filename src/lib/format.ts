const fmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export const formatDateTime = (iso: string | null | undefined) => (iso ? fmt.format(new Date(iso)) : '');

/** Turns database errors into plain messages. */
export function friendlyError(err: unknown): string {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return 'Something went wrong';
  if (e.code === '23505') return 'This product code is already used by another product.';
  if (e.code === '42501') return 'You do not have permission to do this.';
  return e.message || 'Something went wrong';
}
