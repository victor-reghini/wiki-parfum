import { describe, expect, it } from 'vitest';
import {
  buildUrlFromRoute,
  parseRouteFromLocation,
  parseRouteFromSearch,
} from './urlNavigation';

describe('urlNavigation', () => {
  it('parses clean SEO paths and trailing slashes', () => {
    expect(parseRouteFromLocation('/perfume/malbec-tradicional', '')).toEqual({
      page: 'detail',
      perfumeId: 'malbec-tradicional',
    });
    expect(parseRouteFromLocation('/perfume/byredo-bal-dafrique/', '')).toEqual({
      page: 'detail',
      perfumeId: 'byredo-bal-dafrique',
    });
    expect(parseRouteFromLocation('/quiz', '')).toEqual({ page: 'quiz' });
    expect(parseRouteFromLocation('/guia/', '')).toEqual({ page: 'guide' });
    expect(parseRouteFromLocation('/comparar', '')).toEqual({ page: 'compare' });
    expect(parseRouteFromLocation('/favoritos', '')).toEqual({ page: 'favorites' });
    expect(parseRouteFromLocation('/admin', '')).toEqual({ page: 'admin' });
  });

  it('preserves backward compatibility with legacy query-string routes', () => {
    expect(parseRouteFromLocation('/', '?perfume=olympea-edp')).toEqual({
      page: 'detail',
      perfumeId: 'olympea-edp',
    });
    expect(parseRouteFromLocation('/', '?pagina=favoritos')).toEqual({
      page: 'favorites',
    });
    expect(parseRouteFromLocation('/', '?marca=O+Botic%C3%A1rio&linha=Malbec')).toEqual({
      page: 'catalog',
      brand: 'O Boticário',
      line: 'Malbec',
    });
    expect(parseRouteFromSearch('?pagina=quiz')).toEqual({ page: 'quiz' });
  });

  it('builds canonical clean URLs for routes', () => {
    expect(buildUrlFromRoute({ page: 'detail', perfumeId: 'malbec-tradicional' })).toBe(
      '/perfume/malbec-tradicional',
    );
    expect(buildUrlFromRoute({ page: 'quiz' })).toBe('/quiz');
    expect(buildUrlFromRoute({ page: 'guide' })).toBe('/guia');
    expect(buildUrlFromRoute({ page: 'compare' })).toBe('/comparar');
    expect(buildUrlFromRoute({ page: 'favorites' })).toBe('/favoritos');
    expect(buildUrlFromRoute({ page: 'admin' })).toBe('/admin');
    expect(buildUrlFromRoute({ page: 'catalog' })).toBe('/');
    expect(buildUrlFromRoute({ page: 'catalog', brand: 'O Boticário', line: 'Malbec' })).toBe(
      '/?marca=O+Botic%C3%A1rio&linha=Malbec',
    );
  });
});
