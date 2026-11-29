import type { Config } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import { INDEX_STORE, indexToken, isStale, loadPriceIndex } from '../../src/lib/insurance/price-index';

// Corre de hora a hora; dispara uma nova recolha quando o índice tem mais de 7 dias (ou não existe),
// no máximo uma tentativa por dia para não gastar a quota da API em caso de falha.
export default async () => {
    const index = await loadPriceIndex();
    if (!isStale(index)) return;
    const store = getStore({ name: INDEX_STORE, consistency: 'strong' });
    const last = (await store.get('ultima-tentativa', { type: 'json' })) as { at: string } | null;
    if (last && Date.now() - new Date(last.at).getTime() < 86_400_000) return;

    const token = indexToken();
    const base = process.env.URL;
    if (!token || !base) {
        console.warn('[indice] Token ou URL indisponível: recolha não agendada.');
        return;
    }
    await store.setJSON('ultima-tentativa', { at: new Date().toISOString() });
    const res = await fetch(`${base}/.netlify/functions/indice-precos-background`, { method: 'POST', headers: { 'x-indice-token': token } });
    console.log(`[indice] Recolha pedida: ${res.status}`);
};

export const config: Config = { schedule: '@hourly' };
