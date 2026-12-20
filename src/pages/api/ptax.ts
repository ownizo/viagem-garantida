import type { APIRoute } from 'astro';
import { supportedCurrencies, type Currency } from '../../lib/travel-planner';
export const prerender = false;
const source = 'https://dadosabertos.bcb.gov.br/dataset/taxas-de-cambio-todos-os-boletins-diarios';
const endpoint = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)';
const mmddyyyy = (date: Date) => new Intl.DateTimeFormat('en-US', {timeZone:'America/Sao_Paulo', month:'2-digit', day:'2-digit', year:'numeric'}).format(date).replaceAll('/', '-');
function result(body: object, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':status === 200 ? 'public, max-age=900, s-maxage=3600' : 'no-store', 'X-Robots-Tag':'noindex'} });
}
export const GET: APIRoute = async ({ url }) => {
    const currency = url.searchParams.get('currency')?.toUpperCase() ?? 'USD';
    if (!supportedCurrencies.includes(currency as Currency)) return result({error:'Moeda não disponível.'}, 400);
    const query = new URLSearchParams({'@moeda': "'"+currency+"'", '@dataInicial':"'"+mmddyyyy(new Date(Date.now()-14*86_400_000))+"'", '@dataFinalCotacao':"'"+mmddyyyy(new Date())+"'", '$format':'json'});
    try {
        const response = await fetch(endpoint+'?'+query, {signal: AbortSignal.timeout(7000), headers:{Accept:'application/json'}});
        if (!response.ok) throw new Error('BCB unavailable');
        const data = await response.json() as {value?: {cotacaoVenda:number; dataHoraCotacao:string; tipoBoletim:string}[]};
        const closing = (data.value ?? []).filter(row => row.tipoBoletim === 'Fechamento' && Number.isFinite(row.cotacaoVenda) && row.cotacaoVenda > 0 && /^\d{4}-\d{2}-\d{2}/.test(row.dataHoraCotacao)).sort((a,b)=>b.dataHoraCotacao.localeCompare(a.dataHoraCotacao))[0];
        if (!closing) throw new Error('No closing rate');
        return result({ currency, rate: closing.cotacaoVenda, date: closing.dataHoraCotacao.slice(0,10), source, type:'PTAX venda de fechamento' });
    } catch { return result({error:'PTAX indisponível. Informe a cotação do seu banco manualmente.', source}, 503); }
};
