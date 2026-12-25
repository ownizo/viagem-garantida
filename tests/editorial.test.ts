import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = (file:string) => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const data = JSON.parse(read('src/data/editorial.json'));
const slugs = (directory:string) => readdirSync(new URL('../src/content/'+directory,import.meta.url)).filter(s=>s.endsWith('.md')).map(s=>s.slice(0,-3));
test('catalogue classifies every article, keeps each unique destination and consolidates overlaps',()=>{
    assert.equal(Object.keys(data.clusters).length,6);
    assert.equal(Object.keys(data.guides).length,41);
    assert.equal(Object.keys(data.destinations).length,33);
    assert.deepEqual(Object.keys(data.destinations).sort(),slugs('destinos').sort());
    for (const slug of Object.keys(data.guides)) assert.ok(slugs('blog').includes(slug));
    for (const [from,to] of Object.entries(data.redirects)) {
        assert.ok(slugs('blog').includes(from));
        assert.ok(!data.guides[from]);
        assert.ok(data.guides[String(to)]);
        assert.match(read('public/_redirects'),new RegExp('/blog/'+from+'\\s+/blog/'+to+'\\s+301'));
    }
    for (const [from,toPath] of Object.entries(data.destinationRedirects)) {
        assert.ok(slugs('blog').includes(from));
        assert.ok(!data.guides[from]);
        assert.ok(!data.redirects[from]);
        assert.match(read('public/_redirects'),new RegExp('/blog/'+from+'\\s+'+String(toPath)+'\\s+301'));
    }
    assert.equal(slugs('blog').length-Object.keys(data.guides).length-Object.keys(data.redirects).length-Object.keys(data.destinationRedirects).length,13);
});
test('each decision has distinct practical evidence, 3 checks, official sources and no unreviewed public warning',()=>{
    const seen=new Set();
    for(const d of [...Object.values(data.guides),...Object.values(data.destinations)] as any[]){
        assert.ok(data.clusters[d.cluster]);
        assert.equal(d.checks.length,3);
        assert.equal(d.reviewedAt,null);
        assert.ok(d.example.length>80);
        assert.ok(!seen.has(d.example));seen.add(d.example);
        assert.ok(d.cta.length>8);
        for(const ref of d.sources) assert.match(data.sources[ref].url,/^https:\/\/[^/]*(?:gov\.br|europa\.eu)(?:\/|$)/);
    }
    assert.match(read('src/components/DecisionPage.astro'),/d\.reviewedAt \? \{ reviewedBy/);
    assert.doesNotMatch(read('src/components/DecisionPage.astro'),/Revisão humana pendente/);
    assert.doesNotMatch(read('src/lib/editorial.ts'),/revisão humana pendente/i);
});
test('commerce, full markdown content, archive, discovery and machine-readable guides use the same editorial catalogue',()=>{
    assert.match(read('src/components/DecisionPage.astro'),/<slot \/>/);
    assert.match(read('src/components/DecisionPage.astro'),/QuoteSection purpose=\{d.purpose\} destinations=\{d.destinations\} cancellation=\{d.cancellation\}/);
    assert.match(read('src/components/QuoteForm.astro'),/root.dataset.destinationsDefault/);
    assert.match(read('src/components/QuoteForm.astro'),/root.dataset.cancellationDefault/);
    assert.match(read('src/pages/blog/[slug].astro'),/noindex articleQuoteHref/);
    assert.match(read('astro.config.mjs'),/Object.hasOwn\(editorial.guides, slug\)/);
    assert.match(read('src/lib/llms.ts'),/decisionMarkdown\(GUIDES\[p.id\]\)/);
    assert.match(read('src/lib/mcp/tools.ts'),/isActiveGuide\(p.id\)/);
    assert.match(read('src/lib/mcp/tools.ts'),/decisionMarkdown\(decision\)/);
});
test('approved expert opinions appear once per cluster, with truthful professional identity',()=>{
    const opinions=Object.values(data.clusters).map((c:any)=>c.expertQuote);
    assert.equal(opinions.length,6);
    assert.equal(new Set(opinions).size,6);
    for(const quote of opinions) assert.ok(typeof quote==='string' && quote.length>50);
    assert.match(data.reviewer.role,/Mediador de seguros na União Europeia/);
    assert.match(read('src/pages/guias/[cluster].astro'),/ExpertQuote quote=\{cluster.expertQuote\}/);
    assert.match(read('src/components/ExpertQuote.astro'),/blockquote/);
    assert.match(read('src/components/ExpertQuote.astro'),/reviewer.role/);
    assert.match(read('src/pages/autores/hugo-goncalves.astro'),/425591790/);
});
