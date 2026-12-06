import test from 'node:test';
import assert from 'node:assert/strict';
import { clientFromInitialize, clientFromUserAgent, clientFromSessionId, makeSessionId, resolveClient, makeClickRef, parseClickRef, withUtm, slugClient } from '../src/lib/mcp/clients.ts';
import { summarize, salesBySource, type UsageEvent } from '../src/lib/mcp/usage-aggregate.ts';

test('known assistants are normalised, unknown names are slugged', () => {
    assert.equal(clientFromInitialize('claude-ai'), 'claude');
    assert.equal(clientFromInitialize('Claude Code'), 'claude-code');
    assert.equal(clientFromInitialize('openai-mcp'), 'chatgpt');
    assert.equal(clientFromInitialize('Grok'), 'grok');
    assert.equal(clientFromInitialize('Visual Studio Code'), 'vscode');
    assert.equal(clientFromInitialize('My Agent v2!'), 'my-agent-v2');
    assert.equal(clientFromInitialize(''), 'unknown');
    assert.equal(clientFromInitialize({ a: 1 }), 'unknown');
    assert.equal(slugClient('x'.repeat(100)).length, 32);
});

test('user agent hints only for known assistants', () => {
    assert.equal(clientFromUserAgent('Mozilla/5.0 (compatible; ChatGPT-User/1.0)'), 'chatgpt');
    assert.equal(clientFromUserAgent('Claude-User'), 'claude');
    assert.equal(clientFromUserAgent('python-requests/2.31'), 'unknown');
    assert.equal(clientFromUserAgent(undefined), 'unknown');
});

test('session id carries the client and resolution order', () => {
    const id = makeSessionId('claude');
    assert.match(id, /^[\x21-\x7e]+$/);
    assert.equal(clientFromSessionId(id), 'claude');
    assert.equal(clientFromSessionId('abc'), undefined);
    assert.equal(clientFromSessionId('vg1~../../etc~x'), undefined);
    assert.equal(resolveClient({ initializeName: 'grok', sessionId: id, userAgent: 'ChatGPT' }), 'grok');
    assert.equal(resolveClient({ sessionId: id, userAgent: 'ChatGPT' }), 'claude');
    assert.equal(resolveClient({ userAgent: 'ChatGPT-User' }), 'chatgpt');
    assert.equal(resolveClient({}), 'unknown');
});

test('clickRef uses only characters HelloSafe accepts and round-trips', () => {
    const ref = makeClickRef('claude-code', 'abcdef123456');
    assert.equal(ref, 'mcp:claude-code:abcdef123456');
    assert.match(ref, /^[A-Za-z0-9._~\-:/+=]{1,200}$/);
    assert.deepEqual(parseClickRef(ref), { source: 'mcp', client: 'claude-code' });
    assert.deepEqual(parseClickRef('mcp-d7546b9e1336'), { source: 'mcp', client: 'unknown' });
    assert.equal(parseClickRef('Cj0KCQiA'), undefined);
    assert.equal(parseClickRef(undefined), undefined);
});

test('utm params are added without touching the existing query', () => {
    const u = withUtm('https://atlas.hellosafe.com/r/2wjs8i8a?quote=83395317-229e&offer=11', 'claude');
    const p = new URL(u).searchParams;
    assert.equal(p.get('quote'), '83395317-229e');
    assert.equal(p.get('offer'), '11');
    assert.equal(p.get('utm_source'), 'mcp');
    assert.equal(p.get('utm_medium'), 'ai_assistant');
    assert.equal(p.get('utm_campaign'), 'claude');
    assert.equal(withUtm('not a url', 'x'), 'not a url');
});

test('usage summary', () => {
    const ev: UsageEvent[] = [
        { d: '2026-12-01', t: 'initialize', c: 'claude', ok: true },
        { d: '2026-12-01', t: 'search_travel_insurance', c: 'claude', r: 'DE', to: ['JP', 'TH'], l: 'en', ok: true },
        { d: '2026-12-02', t: 'get_purchase_link', c: 'claude', r: 'DE', to: ['JP'], l: 'en', ok: true, ref: 'mcp:claude:aa' },
        { d: '2026-12-02', t: 'search_travel_insurance', c: 'chatgpt', r: 'FR', to: ['US'], l: 'fr', ok: false }
    ];
    const s = summarize(ev);
    assert.equal(s.tool_calls, 3);
    assert.equal(s.initializations, 1);
    assert.equal(s.errors, 1);
    assert.deepEqual(s.by_destination, { JP: 2, TH: 1, US: 1 });
    assert.deepEqual(s.funnel_by_client.claude, { initialize: 1, searches: 1, offer_details: 0, purchase_links: 1, errors: 0 });
    assert.equal(s.by_day['2026-12-02'], 2);
});

test('sales by source uses data.clickRef and ignores test events', () => {
    const sales = [
        { type: 'sale.confirmed', livemode: true, data: { clickRef: 'mcp:claude:abc', commission: { amount: 4.5, currency: 'EUR' }, occurredAt: '2026-12-02T10:00:00Z' } },
        { type: 'sale.confirmed', livemode: true, data: { clickRef: 'mcp:claude:abd', commission: { amount: 1.1, currency: 'EUR' }, occurredAt: '2026-12-03T10:00:00Z' } },
        { type: 'sale.confirmed', livemode: false, data: { clickRef: 'mcp:claude:test', commission: { amount: 9, currency: 'EUR' } } },
        { type: 'sale.confirmed', livemode: true, data: { clickRef: null, commission: { amount: 2, currency: 'EUR' } } },
        { type: 'sale.cancelled', livemode: true, data: { clickRef: 'mcp:claude:abc' } }
    ];
    const r = salesBySource(sales, parseClickRef, () => true);
    assert.deepEqual(r['mcp:claude'], { confirmed: 2, cancelled: 1, commission: { EUR: 5.6 } });
    assert.equal(r['other (widget and other channels)'].confirmed, 1);
});
