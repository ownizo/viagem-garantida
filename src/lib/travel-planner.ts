export const DAY = 86_400_000;
export const supportedCurrencies = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF'] as const;
export type Currency = typeof supportedCurrencies[number];

export interface BudgetInput {
    travelers: number; days: number; nights: number;
    flights: number; hotelPerNight: number; dailyPerPerson: number; activities: number;
    insurance: number; otherBRL: number; exchangeRate: number; exchangeMarkup: number; reservePercent: number;
}
export function calculateBudget(input: BudgetInput) {
    if (Object.values(input).some(n => !Number.isFinite(n) || n < 0) ||
        !Number.isInteger(input.travelers) || input.travelers < 1 ||
        !Number.isInteger(input.days) || input.days < 1 || !Number.isInteger(input.nights) ||
        input.nights > input.days || input.exchangeRate <= 0 ||
        input.reservePercent > 100 || input.exchangeMarkup > 100) throw new Error('Confira os valores.');
    const domestic = input.flights + input.insurance + input.otherBRL;
    const foreign = input.hotelPerNight * input.nights + input.dailyPerPerson * input.days * input.travelers + input.activities;
    const converted = foreign * input.exchangeRate * (1 + input.exchangeMarkup / 100);
    const subtotal = domestic + converted;
    const reserve = subtotal * input.reservePercent / 100;
    return { domestic, foreign, converted, reserve, total: subtotal + reserve, perPerson: (subtotal + reserve) / input.travelers };
}

export function parseDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Preencha as datas.');
    const timestamp = Date.parse(value + 'T00:00:00Z');
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) throw new Error('Data inválida.');
    return timestamp / DAY;
}
export type Stay = { entry: string; exit: string };
export function checkSchengen(prior: Stay[], planned: Stay) {
    const start = parseDate(planned.entry), end = parseDate(planned.exit);
    if (end < start || end - start >= 366 || prior.length > 30) throw new Error('Confira o período planejado (até 366 dias).');
    const days = new Set<number>();
    for (const {entry, exit} of prior) {
        const first = parseDate(entry), last = parseDate(exit);
        if (last < first || last >= start) throw new Error('As estadias anteriores devem terminar antes da nova entrada.');
        for (let d = Math.max(first, start - 179); d <= last; d++) days.add(d);
    }
    let peak = 0, firstExcess: string | null = null;
    const usedOnEntry = [...days].filter(d => d >= start - 179 && d < start).length;
    for (let d = start; d <= end; d++) {
        days.add(d);
        let count = 0;
        for (let p = d - 179; p <= d; p++) if (days.has(p)) count++;
        peak = Math.max(peak, count);
        if (count > 90 && !firstExcess) firstExcess = new Date(d * DAY).toISOString().slice(0, 10);
    }
    return { plannedDays: end - start + 1, usedOnEntry, peak, firstExcess };
}
