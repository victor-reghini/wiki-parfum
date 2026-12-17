export type NavigationRoute =
  | { readonly page: 'catalog'; readonly brand?: string; readonly line?: string }
  | { readonly page: 'favorites' }
  | { readonly page: 'compare' }
  | { readonly page: 'detail'; readonly perfumeId: string }
  | { readonly page: 'quiz' }
  | { readonly page: 'guide' }
  | { readonly page: 'admin' };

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

export function buildUrlFromRoute(route: NavigationRoute, pathname = '/'): string {
  const basePath = pathname || '/';

  if (route.page === 'detail') {
    const params = new URLSearchParams();
    params.set('perfume', route.perfumeId);
    return `${basePath}?${params.toString()}`;
  }

  if (route.page === 'favorites') {
    return `${basePath}?pagina=favoritos`;
  }

  if (route.page === 'compare') {
    return `${basePath}?pagina=comparar`;
  }

  if (route.page === 'quiz') {
    return `${basePath}?pagina=quiz`;
  }

  if (route.page === 'guide') {
    return `${basePath}?pagina=guia`;
  }

  if (route.page === 'admin') {
    return `${basePath}?pagina=admin`;
  }

  const params = new URLSearchParams();
  if (route.brand && route.brand !== 'todas') {
    params.set('marca', route.brand);
  }
  if (route.line && route.line !== 'todas') {
    params.set('linha', route.line);
  }
  const queryString = params.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
}

export function pushBrowserRoute(route: NavigationRoute): void {
  if (typeof window === 'undefined') return;
  const target = buildUrlFromRoute(route, window.location.pathname);
  const current = `${window.location.pathname}${window.location.search}`;
  if (target !== current) {
    window.history.pushState(route, '', target);
  }
}

export function replaceBrowserRoute(route: NavigationRoute): void {
  if (typeof window === 'undefined') return;
  const target = buildUrlFromRoute(route, window.location.pathname);
  const current = `${window.location.pathname}${window.location.search}`;
  if (target !== current) {
    window.history.replaceState(route, '', target);
  }
}
