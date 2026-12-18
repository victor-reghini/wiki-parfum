export type NavigationRoute =
  | { readonly page: 'catalog'; readonly brand?: string; readonly line?: string }
  | { readonly page: 'favorites' }
  | { readonly page: 'compare' }
  | { readonly page: 'detail'; readonly perfumeId: string }
  | { readonly page: 'quiz' }
  | { readonly page: 'guide' }
  | { readonly page: 'admin' };

const CLEAN_PAGE_ROUTES: Readonly<Record<string, NavigationRoute>> = {
  '/favoritos': { page: 'favorites' },
  '/comparar': { page: 'compare' },
  '/quiz': { page: 'quiz' },
  '/guia': { page: 'guide' },
  '/admin': { page: 'admin' },
};

export function parseRouteFromSearch(search: string): NavigationRoute {
  const params = new URLSearchParams(search);
  const perfumeId = params.get('perfume')?.trim();
  if (perfumeId) {
    return { page: 'detail', perfumeId };
  }

  const pagina = params.get('pagina')?.trim().toLowerCase();
  if (pagina === 'favoritos') {
    return { page: 'favorites' };
  }
  if (pagina === 'comparar') {
    return { page: 'compare' };
  }
  if (pagina === 'quiz') {
    return { page: 'quiz' };
  }
  if (pagina === 'guia') {
    return { page: 'guide' };
  }
  if (pagina === 'admin') {
    return { page: 'admin' };
  }

  const brand = params.get('marca')?.trim() || undefined;
  const line = params.get('linha')?.trim() || undefined;
  return { page: 'catalog', brand, line };
}

export function parseRouteFromLocation(pathname: string, search: string): NavigationRoute {
  const normalizedPath = pathname.trim().replace(/\/+$/, '') || '/';

  if (normalizedPath.startsWith('/perfume/')) {
    const rawId = normalizedPath.slice('/perfume/'.length);
    let decodedId = rawId;
    try {
      decodedId = decodeURIComponent(rawId);
    } catch {
      decodedId = rawId;
    }
    const perfumeId = decodedId.trim();
    if (perfumeId) {
      return { page: 'detail', perfumeId };
    }
  }

  const directPage = CLEAN_PAGE_ROUTES[normalizedPath.toLowerCase()];
  if (directPage) {
    return directPage;
  }

  return parseRouteFromSearch(search);
}

export function buildUrlFromRoute(route: NavigationRoute): string {
  if (route.page === 'detail') {
    return `/perfume/${encodeURIComponent(route.perfumeId)}`;
  }

  if (route.page === 'favorites') {
    return '/favoritos';
  }

  if (route.page === 'compare') {
    return '/comparar';
  }

  if (route.page === 'quiz') {
    return '/quiz';
  }

  if (route.page === 'guide') {
    return '/guia';
  }

  if (route.page === 'admin') {
    return '/admin';
  }

  const params = new URLSearchParams();
  if (route.brand && route.brand !== 'todas') {
    params.set('marca', route.brand);
  }
  if (route.line && route.line !== 'todas') {
    params.set('linha', route.line);
  }
  const queryString = params.toString();
  return queryString ? `/?${queryString}` : '/';
}

export function pushBrowserRoute(route: NavigationRoute): void {
  if (typeof window === 'undefined') return;
  const target = buildUrlFromRoute(route);
  const current = `${window.location.pathname}${window.location.search}`;
  if (target !== current) {
    window.history.pushState(route, '', target);
  }
}

export function replaceBrowserRoute(route: NavigationRoute): void {
  if (typeof window === 'undefined') return;
  const target = buildUrlFromRoute(route);
  const current = `${window.location.pathname}${window.location.search}`;
  if (target !== current) {
    window.history.replaceState(route, '', target);
  }
}
