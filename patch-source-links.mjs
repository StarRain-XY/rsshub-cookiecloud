const SOURCE_LINK_NAMESPACES = ['weibo', 'bilibili', 'youtube'];

function escapeHtml(str) {
    return String(str)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function appendSourceLinkToData(data) {
    if (!data || !Array.isArray(data.item)) {
        return data;
    }
    for (const item of data.item) {
        const link = typeof item?.link === 'string' ? item.link.trim() : '';
        if (!/^https?:\/\//i.test(link)) {
            continue;
        }
        const desc = typeof item.description === 'string' ? item.description : '';
        const escaped = escapeHtml(link);
        if (desc.includes(`href="${escaped}"`) || desc.includes(`href="${link}"`)) {
            continue;
        }
        const suffix = `<p>原文链接：<a href="${escaped}" target="_blank" rel="noopener noreferrer">${escaped}</a></p>`;
        item.description = desc ? `${desc}\n${suffix}` : suffix;
    }
    return data;
}

function wrapHandler(handler) {
    if (typeof handler !== 'function' || handler.__sourceLinkWrapped) {
        return handler;
    }
    const wrapped = async function (...args) {
        const result = await handler.apply(this, args);
        return appendSourceLinkToData(result);
    };
    wrapped.__sourceLinkWrapped = true;
    return wrapped;
}

export function patchSourceLinks(routes) {
    let count = 0;
    for (const ns of SOURCE_LINK_NAMESPACES) {
        const nsRoutes = routes?.[ns]?.routes;
        if (!nsRoutes || typeof nsRoutes !== 'object') {
            continue;
        }
        for (const routeData of Object.values(nsRoutes)) {
            if (!routeData || typeof routeData !== 'object') {
                continue;
            }
            if (typeof routeData.handler === 'function') {
                routeData.handler = wrapHandler(routeData.handler);
                count++;
            } else if (typeof routeData.module === 'function') {
                const origModule = routeData.module;
                routeData.module = async function (...args) {
                    const mod = await origModule.apply(this, args);
                    if (mod?.route && typeof mod.route.handler === 'function') {
                        return {
                            ...mod,
                            route: {
                                ...mod.route,
                                handler: wrapHandler(mod.route.handler),
                            },
                        };
                    }
                    return mod;
                };
                count++;
            }
        }
    }
    if (count === 0) {
        throw new Error('[SourceLink] failed to patch any weibo/bilibili/youtube routes');
    }
    console.log(`[SourceLink] patched ${count} routes for ${SOURCE_LINK_NAMESPACES.join(', ')}.`);
}
