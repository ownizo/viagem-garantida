import { collectPriceIndex, indexToken } from '../../src/lib/insurance/price-index';

// Função em segundo plano (até 15 minutos): recolhe o índice de preços.
// Só aceita pedidos com o token derivado do segredo da Atlas (enviado pela função agendada).
export default async (req: Request) => {
    const token = indexToken();
    if (!token || req.headers.get('x-indice-token') !== token) return new Response('forbidden', { status: 403 });
    await collectPriceIndex();
    return new Response('ok');
};
