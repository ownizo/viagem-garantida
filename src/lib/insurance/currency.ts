export const DEFAULT_RESIDENCE = 'BR';

export function quoteCurrency(residence: string): 'BRL' | 'EUR' {
    return residence === DEFAULT_RESIDENCE ? 'BRL' : 'EUR';
}
