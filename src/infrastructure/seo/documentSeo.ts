import type { Perfume } from '../../domain/entities/Perfume';

export const SITE_ORIGIN = 'https://wikiparfum.cloud';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.jpg`;

export interface DocumentSeoPayload {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
  readonly ogImage?: string;
  readonly ogType?: 'website' | 'product';
  readonly robots?: string;
  readonly jsonLd?: unknown;
}

function upsertMetaTag(
  attributeName: 'name' | 'property',
  attributeValue: string,
  content: string,
): void {
  if (typeof document === 'undefined') return;
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attributeName}="${attributeValue}"]`,
  );
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attributeName, attributeValue);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(payload: unknown): void {
  if (typeof document === 'undefined') return;
  const scriptId = 'wiki-parfum-dynamic-jsonld';
  let script = document.getElementById(scriptId) as HTMLScriptElement | null;

  if (!payload) {
    script?.remove();
    return;
  }

  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function applyDocumentSeo(payload: DocumentSeoPayload): void {
  if (typeof document === 'undefined') return;

  const normalizedPath = payload.canonicalPath.startsWith('/')
    ? payload.canonicalPath
    : `/${payload.canonicalPath}`;
  const canonicalUrl = `${SITE_ORIGIN}${normalizedPath}`;
  const imageUrl = payload.ogImage?.trim() || DEFAULT_OG_IMAGE;

  document.title = payload.title;
  upsertCanonicalLink(canonicalUrl);

  upsertMetaTag('name', 'description', payload.description);
  upsertMetaTag('name', 'robots', payload.robots ?? 'index, follow');

  upsertMetaTag('property', 'og:type', payload.ogType ?? 'website');
  upsertMetaTag('property', 'og:title', payload.title);
  upsertMetaTag('property', 'og:description', payload.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', imageUrl);

  upsertMetaTag('name', 'twitter:title', payload.title);
  upsertMetaTag('name', 'twitter:description', payload.description);
  upsertMetaTag('name', 'twitter:url', canonicalUrl);
  upsertMetaTag('name', 'twitter:image', imageUrl);

  upsertJsonLd(payload.jsonLd);
}

export function buildPerfumeDetailSeo(perfume: Perfume): DocumentSeoPayload {
  const topNotes = [
    ...perfume.pyramid.topo.slice(0, 2),
    ...perfume.pyramid.coracao.slice(0, 2),
    ...perfume.pyramid.fundo.slice(0, 2),
  ]
    .filter(Boolean)
    .slice(0, 5);
  const topAccords = perfume.accords.slice(0, 3).map((item) => item.name);

  const notesSnippet = topNotes.length > 0 ? `Notas: ${topNotes.join(', ')}. ` : '';
  const accordsSnippet = topAccords.length > 0 ? `Acordes: ${topAccords.join(', ')}. ` : '';
  const rawDescription = `${perfume.name} de ${perfume.brand} (${perfume.concentrationType}). ${notesSnippet}${accordsSnippet}${perfume.summary}`;
  const description =
    rawDescription.length > 160 ? `${rawDescription.slice(0, 157).trimEnd()}...` : rawDescription;

  const canonicalPath = `/perfume/${encodeURIComponent(perfume.id)}`;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        name: perfume.name,
        brand: {
          '@type': 'Brand',
          name: perfume.brand,
        },
        category: perfume.olfactoryFamily || 'Perfume',
        description: perfume.summary,
        image: perfume.imageUrl || DEFAULT_OG_IMAGE,
        url: canonicalUrl,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Catálogo',
            item: `${SITE_ORIGIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: perfume.brand,
            item: `${SITE_ORIGIN}/?marca=${encodeURIComponent(perfume.brand)}`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: perfume.name,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return {
    title: `${perfume.name} de ${perfume.brand} | Notas, Acordes e Similares - Wiki Parfum`,
    description,
    canonicalPath,
    ogImage: perfume.imageUrl || DEFAULT_OG_IMAGE,
    ogType: 'product',
    jsonLd,
  };
}
