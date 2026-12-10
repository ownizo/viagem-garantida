import { createHash } from 'node:crypto';
import { env } from './env';
import { isTestSale } from './store';

/**
 * Server-side GA4 event "sale_confirmed" (GA4 Measurement Protocol) for a LIVE sale confirmed by the HelloSafe webhook.
 * The browser can only see a sale when the visitor stays on the page, so the webhook is the reliable source.
 *
 * Needs the GA4 API secret in Netlify env `GA4_API_SECRET` (GA4 → Admin → Data streams → Measurement Protocol API secrets).
 * Without it nothing is sent. Measurement ID: `GA4_MEASUREMENT_ID`, default below.
 * Consent: the event carries no browser identifier, cookie, IP or personal data. client_id is a hash of the order
 * number, so it is not linked to any visitor (GA4 shows it as a separate anonymous user), and no browser data is read.
 */
const DEFAULT_MEASUREMENT_ID = 'G-7L21MJD5FK';

export async function sendGa4SaleConfirmed(event: any): Promise<'sent' | 'skipped' | 'failed'> {
    const secret = env('GA4_API_SECRET');
    if (!secret) return 'skipped';
    if (event?.type !== 'sale.confirmed' || isTestSale(event)) return 'skipped';
    const d = event.data ?? {};
    const orderId = String(d.orderId ?? event.id ?? '');
    if (!orderId) return 'skipped';
    const params: Record<string, string | number> = { transaction_id: orderId, engagement_time_msec: 1, source_of_sale: 'hellosafe_webhook' };
    const c = d.commission;
    if (typeof c?.amount === 'number' && /^[A-Z]{3}$/.test(c.currency ?? '')) {
        params.value = c.amount; // our revenue = the commission
        params.currency = c.currency;
    }
    if (typeof d.premium?.amount === 'number') params.premium = d.premium.amount;
    if (d.insurer) params.insurer = String(d.insurer).slice(0, 100);
    const clientId = createHash('sha256').update(`sale:${orderId}`).digest('hex').slice(0, 20);
    const id = env('GA4_MEASUREMENT_ID') ?? DEFAULT_MEASUREMENT_ID;
    try {
        const res = await fetch(`https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(id)}&api_secret=${encodeURIComponent(secret)}`, {
            method: 'POST',
            body: JSON.stringify({ client_id: clientId, events: [{ name: 'sale_confirmed', params }] }),
            signal: AbortSignal.timeout(3000)
        });
        return res.ok ? 'sent' : 'failed';
    } catch {
        return 'failed';
    }
}
