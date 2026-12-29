import { loadEnv } from 'vite';

const env = loadEnv('production', process.cwd(), 'VITE_');
const email = env.VITE_SUPPORT_EMAIL?.trim() || '';
const operator = env.VITE_OPERATOR_NAME?.trim() || '';
const site = env.VITE_SUPPORT_URL?.trim().replace(/\/+$/, '') || '';
if (email && (email.length > 254 || !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)))
  throw new Error('Invalid public support email');
if (operator && (operator.length > 150 || /[<>\x00-\x1f]/.test(operator))) throw new Error('Invalid operator');
if (site) {
  const url = new URL(site);
  if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password || /[<>"'\s]/.test(site))
    throw new Error('Use an HTTPS base URL for the support site');
}
export const contact = { email, operator, site, configured: !!(email && operator && site) };
