import { defineMiddleware } from 'astro:middleware';

// Mesma regra do `security.checkOrigin` do Astro (bloquear envios de formulário de outros sites),
// exceto no servidor MCP (/mcp), que é chamado por assistentes de IA de outras origens e não usa cookies.
const FORM_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];
const SAFE = ['GET', 'HEAD', 'OPTIONS'];

export const onRequest = defineMiddleware((context, next) => {
    const { request, url, isPrerendered } = context;
    if (isPrerendered || SAFE.includes(request.method) || url.pathname === '/mcp' || url.pathname === '/mcp/') return next();
    const sameOrigin = request.headers.get('origin') === url.origin;
    const type = request.headers.get('content-type');
    const formLike = type === null || FORM_TYPES.some((t) => type.toLowerCase().includes(t));
    if (formLike && !sameOrigin) return new Response(`Cross-site ${request.method} form submissions are forbidden`, { status: 403 });
    return next();
});
