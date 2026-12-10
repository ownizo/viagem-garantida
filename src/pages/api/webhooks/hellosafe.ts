import type { APIRoute } from 'astro';
import { verifyAtlasWebhook } from '../../../lib/insurance/atlas/client';
import { env } from '../../../lib/insurance/env';
import { sendGa4SaleConfirmed } from '../../../lib/insurance/ga4';
import { sendInternalEmail } from '../../../lib/insurance/notify';
import { isTestSale, saveSaleEvent } from '../../../lib/insurance/store';

export const prerender = false;

/**
 * Webhook de vendas HelloSafe Atlas (sale.confirmed / sale.cancelled).
 * Configurar no painel HelloSafe → Técnico → Webhooks com o URL
 * https://viagemgarantida.com/api/webhooks/hellosafe e salvar o segredo em ATLAS_WEBHOOK_SECRET.
 * Responder 2xx em menos de 10 s; entregas repetidas são deduplicadas pelo id do evento.
 */
export const POST: APIRoute = async ({ request }) => {
    const secret = env('ATLAS_WEBHOOK_SECRET');
    if (!secret) return new Response('Webhook não configurado', { status: 503 });

    const raw = await request.text(); // corpo em bruto: é sobre estes bytes que a assinatura é calculada
    const ok = verifyAtlasWebhook(raw, request.headers.get('x-atlas-timestamp'), request.headers.get('x-atlas-signature'), secret);
    if (!ok) return new Response('Assinatura inválida', { status: 401 });

    let event: any;
    try {
        event = JSON.parse(raw);
    } catch {
        return new Response('JSON inválido', { status: 400 });
    }

    const id = String(event?.id ?? request.headers.get('x-atlas-event-id') ?? '');
    if (!id) return new Response('Evento sem id', { status: 400 });

    const firstDelivery = await saveSaleEvent(id, { receivedAt: new Date().toISOString(), ...event });
    if (!firstDelivery) return new Response('ok', { status: 200 });

    // GA4 "sale_confirmed" (no servidor, só vendas reais; não faz nada até GA4_API_SECRET existir).
    await sendGa4SaleConfirmed(event);

    const d = event.data ?? {};
    const fmt = (m?: { amount?: number; currency?: string }) => (typeof m?.amount === 'number' && /^[A-Z]{3}$/.test(m.currency ?? '') ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: m.currency }).format(m.amount) : '—');
    await sendInternalEmail(`HelloSafe: ${event.type}${isTestSale(event) ? ' (teste)' : ''}`, [
        ['Evento', `${event.type} · ${id}`],
        ['Pedido', String(d.orderId ?? '—')],
        ['Referência da cotação', String(d.clickRef ?? '—')],
        ['Seguradora', String(d.insurer ?? '—')],
        ['Prêmio', fmt(d.premium)],
        ['Pago pelo cliente', fmt(d.paid)],
        ['Comissão', fmt(d.commission)],
        ['Estado', `${d.status ?? '—'}${d.reason ? ` (${d.reason})` : ''}`],
        ['Data', String(d.occurredAt ?? event.createdAt ?? '—')]
    ]);

    return new Response('ok', { status: 200 });
};
