import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPERIENCE_DESTINATIONS, experienceForGuide, experienceSearchHref } from '../src/data/experiencias.ts';
test('each destination has a unique route, three editorial ideas and a country code', () => {
    assert.equal(EXPERIENCE_DESTINATIONS.length, 8);
    assert.equal(new Set(EXPERIENCE_DESTINATIONS.map(d => d.slug)).size, 8);
    assert.ok(EXPERIENCE_DESTINATIONS.every(d => d.ideas.length === 3 && /^[A-Z]{2}$/.test(d.code)));
});
test('article CTAs point to a relevant city when known and keep a catalogue fallback', () => {
    assert.equal(experienceForGuide('roteiro-portugal-10-dias','PT'), '/passeios/lisboa');
    assert.equal(experienceForGuide('orlando-15-dias-roteiro-familia','US'), '/passeios/orlando');
    assert.equal(experienceForGuide('seguro-viagem-europa','PT,FR'), '/passeios');
    assert.equal(experienceForGuide('sem-destino','US'), '/passeios');
});
test('catalogue links encode destination query', () => {
    assert.equal(experienceSearchHref('Buenos Aires'), '/passeios?q=Buenos%20Aires');
    assert.equal(experienceSearchHref(), '/passeios');
});
