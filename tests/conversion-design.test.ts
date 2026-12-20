import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const css = read('src/styles/globals.css');
const color = (name: string) => {
    const hex = css.match(new RegExp('--color-' + name + ': (#\\w{6});'))?.[1];
    assert.ok(hex, name);
    return hex;
};
const luminance = (hex: string) => {
    const [r,g,b] = hex.slice(1).match(/../g)!.map(x => parseInt(x,16)/255).map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
    return .2126*r + .7152*g + .0722*b;
};
test('purchase buttons and primary copy meet WCAG AA text contrast', () => {
    for (const [a,b] of [
        [color('ink'), color('action')], [color('ink'), color('action-hover')],
        ['#ffffff',color('experience')], ['#ffffff',color('experience-hover')],
        ['#ffffff',color('sea')], [color('ink-soft'),color('paper')],
        [color('sunset-deep'),'#ffffff']
    ]) {
        const x = luminance(a), y = luminance(b);
        assert.ok((Math.max(x,y)+.05)/(Math.min(x,y)+.05) >= 4.5, a+' / '+b);
    }
});
test('homepage routes to the two sales funnels and preserves Brazil defaults', () => {
    const home = read('src/pages/index.astro');
    assert.match(home, /href="#cotacao" data-cta="hero"/);
    assert.match(home, /id="cotacao"/);
    assert.match(home, /href="#experiencias"/);
    assert.match(home, /id="experiencias"/);
    assert.match(home, /action="\/passeios"/);
    const quote = read('src/components/QuoteForm.astro');
    assert.match(quote, /selected=\{c\.code === DEFAULT_RESIDENCE\}/);
    assert.match(quote, /fetch\('\/api\/cotacao'/);
    const web = read('src/lib/insurance/web-quotes.ts');
    assert.match(web, /page_format', 'pt-br'/);
    assert.match(read('src/lib/insurance/currency.ts'), /DEFAULT_RESIDENCE = 'BR'/);
    const catalogue = read('src/pages/passeios.astro');
    assert.match(catalogue, /defaultCurrency: 'BRL'/);
    assert.match(catalogue, /id="reservar-passeio"/);
    assert.match(read('src/components/Header.astro'), /data-vg-experience-header/);
});
