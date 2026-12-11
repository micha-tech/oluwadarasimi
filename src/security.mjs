import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const token = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('hex');
export const expiry = hours => new Date(Date.now() + hours * 3600000).toISOString();
export const now = () => new Date().toISOString();
export const passwordHash = (password, salt = randomBytes(16).toString('hex')) =>
  `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
const dummyHash = passwordHash('unused credentials');
export function verifyPassword(password, stored) {
  const known = stored || dummyHash;
  const calculated = passwordHash(password, known.split(':')[0]);
  return timingSafeEqual(Buffer.from(calculated), Buffer.from(known)) && Boolean(stored);
}
export function cookie(req, name) {
  return (req.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(name + '='))?.slice(name.length + 1) || '';
}
export function setCookie(res, name, value, age, secure) {
  const previous = res.getHeader('Set-Cookie') || [];
  res.setHeader('Set-Cookie', [...previous, `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`]);
}
export const roles = {
  super: ['content','membership','events','community','marketing','enquiries','settings','users','audit'],
  admin: ['content','membership','events','community','marketing','enquiries','settings','audit'],
  editor: ['content'], membership: ['membership'], events: ['events'], moderator: ['community']
};
export const allowed = (user, scope) => Boolean(user?.verified_at && roles[user.role]?.includes(scope));
export const memberActive = membership => membership?.status === 'active' &&
  ['paid', 'not_required'].includes(membership.payment_status) && (!membership.expires || membership.expires > now());
export function canAccess(level, user, membership) {
  if (level === 'public') return true;
  if (!user?.verified_at) return false;
  if (level === 'registered') return true;
  if (level === 'member') return memberActive(membership) || ['admin','super'].includes(user.role);
  return ['admin','super'].includes(user.role);
}
