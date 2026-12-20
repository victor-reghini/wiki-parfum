// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { AuthUser, UserAccountProfile } from './domain/entities/UserAccount';
import type { IAuthGateway } from './domain/repositories/AuthGateway';
import type { IUserProfileRepository } from './domain/repositories/UserProfileRepository';
import { PERFUMES_CATALOG } from './infrastructure/data/perfumesCatalog';
import { createAppDependencies, type AppDependencies } from './infrastructure/di/container';

async function selectAtelierFilter(
  user: ReturnType<typeof userEvent.setup>,
  triggerPattern: RegExp,
  optionName: string,
  searchQuery?: string,
) {
  await user.click(screen.getByRole('button', { name: triggerPattern }));
  const listbox = screen.getByRole('listbox', { name: triggerPattern });
  if (searchQuery) {
    const searchInput = within(listbox).getByRole('searchbox');
    await user.type(searchInput, searchQuery);
  }
  await user.click(within(listbox).getByRole('option', { name: optionName }));
}

describe('Wiki Parfum interactive flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
  }, 30_000);

  it('supports accord sliders, brand/origin/concentration/occasion filters, pagination, and search empty state', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });
    expect(screen.getAllByText('Wiki Parfum').length).toBeGreaterThan(0);
    expect((screen.getByRole('button', { name: /Limpar filtros/i }) as HTMLButtonElement).disabled).toBe(true);

    // Filters start collapsed by default; expand and verify collapse toggle
    expect(screen.queryByRole('group', { name: /Filtrar por origem/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    expect(screen.getByRole('group', { name: /Filtrar por origem/i })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Recolher filtros/i }));
    expect(screen.queryByRole('group', { name: /Filtrar por origem/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    expect(screen.getByRole('group', { name: /Filtrar por origem/i })).toBeTruthy();

    // Pagination is active with 85 perfumes
    expect(screen.getByRole('button', { name: /Mostrar mais fragrâncias/i })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Nacionais' }));
    await selectAtelierFilter(user, /Filtrar por marca/i, 'Jequiti', 'Jeq');
    expect(screen.getByText('Aire Azure')).toBeTruthy();
    expect(screen.getByText('Aire Altitude')).toBeTruthy();
    expect(screen.getByText('Aire Connection')).toBeTruthy();
    expect(screen.getByText('Aire Energy')).toBeTruthy();
    expect(screen.getByText('Caminho das Águas Lavanda')).toBeTruthy();
    expect(screen.queryByText('Bleu de Chanel Eau de Parfum')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Limpar filtro de marca/i }));
    await selectAtelierFilter(user, /Filtrar por concentração/i, 'Body Splash');
    await selectAtelierFilter(user, /Filtrar por marca/i, 'O Boticário');
    expect(screen.getByText('Cuide-se Bem Deleite Body Splash')).toBeTruthy();
    // A marca tem mais body splashes do que cabem na primeira página.
    await user.click(screen.getByRole('button', { name: /Mostrar mais fragrâncias/i }));
    expect(screen.getByText('Nativa SPA Ameixa Body Splash')).toBeTruthy();
    await selectAtelierFilter(user, /Filtrar por marca/i, 'Natura');
    expect(screen.getByText('Tododia Ameixa e Flor de Baunilha')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Limpar filtro de marca/i }));

    await user.click(screen.getByRole('button', { name: /Limpar filtro de concentração/i }));
    await user.click(screen.getByRole('button', { name: 'Todas' }));

    // Test cascading Marca -> Linha filter and Escape closing popover
    await user.click(screen.getByRole('button', { name: /Filtrar por marca/i }));
    expect(screen.getByRole('listbox', { name: /Filtrar por marca/i })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox', { name: /Filtrar por marca/i })).toBeNull();

    await selectAtelierFilter(user, /Filtrar por marca/i, 'Dior');
    await selectAtelierFilter(user, /Filtrar por linha/i, 'Sauvage');
    expect(screen.getByText('Sauvage Elixir')).toBeTruthy();
    expect(screen.queryByText('Miss Dior Eau de Parfum (2021)')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Limpar filtro de marca/i }));

    await user.click(screen.getByRole('button', { name: /Adicionar acorde/i }));
    await user.click(screen.getByRole('button', { name: '+ cítrico' }));
    expect(await screen.findByText('Ranking de Compatibilidade Olfativa')).toBeTruthy();

    const citrusSlider = screen.getByLabelText('Intensidade desejada de cítrico');
    fireEvent.change(citrusSlider, { target: { value: '30' } });
    expect((citrusSlider as HTMLInputElement).value).toBe('30');

    await user.click(screen.getByRole('button', { name: /Adicionar acorde/i }));
    expect(screen.getByRole('dialog', { name: /Escolher acorde para adicionar/i })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Escolher acorde para adicionar/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Adicionar acorde/i }));
    await user.click(screen.getByRole('button', { name: '+ amadeirado' }));
    expect(screen.getByLabelText('Intensidade desejada de amadeirado')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Remover filtro de amadeirado' }));
    expect(screen.queryByLabelText('Intensidade desejada de amadeirado')).toBeNull();

    const searchInput = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchInput, 'zzzzz');
    await user.click(screen.getByRole('button', { name: /^Buscar$/i }));
    expect(screen.getByText('Nenhum perfume encontrado com esses filtros')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Mostrar todos os perfumes' }));
    expect(screen.getByRole('heading', { name: 'Catálogo' })).toBeTruthy();

    // Test pagination expansion
    await user.click(screen.getByRole('button', { name: /Mostrar mais fragrâncias/i }));
    expect(
      screen.getByText(new RegExp(`Exibindo 48 de ${PERFUMES_CATALOG.length} fragrâncias`, 'i')),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Inspirados' }));
    expect(screen.getByText('9 AM Dive')).toBeTruthy();
    expect(screen.getByText('9 PM')).toBeTruthy();
    expect(screen.queryByText('Bleu de Chanel Eau de Parfum')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Todos' }));
    await selectAtelierFilter(user, /Filtrar por público/i, 'Infantil');
    expect(screen.getByText('Cebolinha Desodorante Colônia')).toBeTruthy();
    expect(screen.queryByText('Bleu de Chanel Eau de Parfum')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Limpar filtro de público/i }));

    await selectAtelierFilter(user, /Filtrar por público/i, 'Unissex (Compartilhável)');
    expect(screen.getAllByText('Unissex').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /Limpar filtro de público/i }));

    await selectAtelierFilter(user, /Filtrar por ocasião/i, 'Inverno');
    await user.click(screen.getByRole('button', { name: /Ver todas/i }));
    expect(screen.getByText('Sauvage Elixir')).toBeTruthy();
  }, 90_000);

  it('displays $ price tiers on cards with click/hover reference popover and supports filtering and sorting', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    const resultsRegion = screen.getByRole('region', { name: 'Resultados do catálogo' });
    expect(within(resultsRegion).getAllByText(/Faixa de preço:/i).length).toBeGreaterThan(0);

    // Click on a $ badge to reveal the underlying reference price without opening the detail page
    const priceTierButtons = within(resultsRegion).getAllByRole('button', {
      name: /Faixa de preço \$/i,
    });
    expect(priceTierButtons.length).toBeGreaterThan(0);
    await user.click(priceTierButtons[0]);
    const priceTooltip = await screen.findByRole('tooltip');
    expect(priceTooltip.textContent).toMatch(/R\$/);
    expect(screen.getByRole('heading', { name: 'Catálogo' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    await selectAtelierFilter(user, /Filtrar por faixa de preço/i, '$ (Até R$ 100)');
    const cheapResults = screen.getByRole('region', { name: 'Resultados do catálogo' });
    expect(within(cheapResults).getAllByRole('button', { name: /Faixa de preço \$ \(Até R\$ 100\)/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText('Bleu de Chanel Eau de Parfum')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Limpar filtros/i }));
    const sortSelect = screen.getByLabelText('Ordenar catálogo por') as HTMLSelectElement;
    await user.selectOptions(sortSelect, 'marca-asc');
    expect(sortSelect.value).toBe('marca-asc');
    await user.selectOptions(sortSelect, 'preco-asc');
    expect(sortSelect.value).toBe('preco-asc');
    await user.selectOptions(sortSelect, 'nome-desc');
    expect(sortSelect.value).toBe('nome-desc');
  }, 15_000);

  it('supports comparison tray, detail view sibling line navigation, partial sheets, and search by accords', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    const compareButtons = screen.getAllByRole('button', { name: /^Comparar$/i });
    await user.click(compareButtons[0]);
    await user.click(compareButtons[1]);

    const openCompareBtn = screen.getByRole('button', {
      name: /Abrir comparador com 2 fragrâncias/i,
    });
    await user.click(openCompareBtn);
    expect(await screen.findByRole('dialog', { name: /Mesa Comparadora \(2\/3\)/i })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Mesa Comparadora/i })).toBeNull();

    // Mobile bottom nav Comparar has no count badge and opens dedicated full page (?pagina=comparar)
    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });
    const mobileCompareButton = within(mobileNav).getByRole('button', { name: /Comparar/i });
    expect(mobileCompareButton.textContent).toBe('Comparar');
    await user.click(mobileCompareButton);

    expect(
      await screen.findByRole('heading', { level: 1, name: /Mesa Comparadora \(2\/3\)/i }),
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/comparar');
    expect(screen.queryByRole('dialog', { name: /Mesa Comparadora/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Explorar catálogo' }));
    await screen.findByRole('heading', { name: 'Catálogo' });

    // Search Malbec Tradicional and inspect sibling line navigation
    const searchInput = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchInput, 'Malbec Tradicional');
    await user.click(screen.getByRole('button', { name: 'Malbec Tradicional' }));
    expect(await screen.findByText('Outros perfumes da linha Malbec', undefined, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText('Napoleão Bastos')).toBeTruthy();

    const lineSection = screen.getByRole('region', { name: 'Outros perfumes da linha Malbec' });
    await user.click(within(lineSection).getByRole('button', { name: /Malbec Black(?! Legend)/i }));
    expect(await screen.findByRole('heading', { name: 'Malbec Black' })).toBeTruthy();

    // Verify redundant back button and quick selector were removed from detail view
    expect(screen.queryByRole('button', { name: /Voltar ao catálogo/i })).toBeNull();
    expect(screen.queryByLabelText(/Trocar ficha/i)).toBeNull();

    // Check honest partial sheet rendering on Chico Bento via breadcrumb Catálogo
    const detailBreadcrumb = screen.getByRole('navigation', { name: 'Navegação estrutural' });
    await user.click(within(detailBreadcrumb).getByRole('button', { name: 'Catálogo' }));
    await user.click(screen.getByRole('button', { name: /Limpar filtros/i }));
    const searchAgain = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchAgain, 'Chico Bento');
    await user.click(screen.getByRole('button', { name: 'Chico Bento Desodorante Colônia' }));
    expect(await screen.findByText(/Ficha resumida: as notas abaixo refletem apenas o que é divulgado oficialmente/i)).toBeTruthy();
    expect(screen.getByText('Não detalhado oficialmente pela marca.')).toBeTruthy();

    // Open linked sibling Cascão and jump to accord search
    const monicaLine = screen.getByRole('region', { name: 'Outros perfumes da linha Turma da Mônica' });
    await user.click(within(monicaLine).getByRole('button', { name: /Cascão Desodorante Colônia/i }));
    expect(await screen.findByRole('heading', { name: 'Cascão Desodorante Colônia' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Buscar por estes acordes/i }));
    await waitFor(() => {
      expect(screen.getByText(/Perfil carregado de:/i)).toBeTruthy();
    });
    expect(screen.getByText(/Cascão Desodorante Colônia \(Jequiti\)/i)).toBeTruthy();
  }, 15_000);

  it('supports educational guide tabs, concentration slider, bottle color inspector and category jump', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    const mainNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(mainNav).getByRole('button', { name: 'Guia da Perfumaria' }));
    expect(await screen.findByText('Fundamentos da Perfumaria')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /Notas de Fundo/i }));
    expect(screen.getByText('4 horas até 12+ horas')).toBeTruthy();

    const concSlider = screen.getByLabelText('Nível de concentração de essência');
    fireEvent.change(concSlider, { target: { value: '4' } });
    expect(screen.getByText('Parfum / Extrait de Parfum')).toBeTruthy();
    expect(screen.getByText('12h a 16h+')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Fumê, Azul Noturno e Preto Opaco/i }));
    expect(screen.getByText(/bloqueia raios UV/i)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Filtrar Inspirados no catálogo' }));
    expect(await screen.findByText('9 AM Dive')).toBeTruthy();

    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });
    await user.click(within(mobileNav).getByRole('button', { name: 'Guia' }));
    expect(await screen.findByText('Fundamentos da Perfumaria')).toBeTruthy();
  });

  it('renders transparent-background perfume bottle photos across catalog, detail, and comparison views with SVG fallback on error', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    const searchInput = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchInput, 'Bleu de Chanel Eau de Parfum');

    const catalogImg = screen.getByAltText(
      'Frasco do perfume Bleu de Chanel Eau de Parfum de Chanel',
    ) as HTMLImageElement;
    expect(catalogImg.getAttribute('src')).toBe('/images/perfumes/bleu-de-chanel-edp.png');

    // Catalog card shows flat notes without differentiating Topo / Coração / Fundo
    const bleuCard = screen
      .getByRole('button', { name: 'Bleu de Chanel Eau de Parfum' })
      .closest('article')!;
    expect(within(bleuCard).getByText('Notas')).toBeTruthy();
    expect(within(bleuCard).getByText('Toranja')).toBeTruthy();
    expect(within(bleuCard).getByText('Limão')).toBeTruthy();
    expect(within(bleuCard).getByText('+10')).toBeTruthy();
    expect(within(bleuCard).queryByText('Topo')).toBeNull();
    expect(within(bleuCard).queryByText('Coração')).toBeNull();
    expect(within(bleuCard).queryByText('Fundo')).toBeNull();

    const compareButtons = screen.getAllByRole('button', { name: /^Comparar$/i });
    await user.click(compareButtons[0]);
    await user.click(
      screen.getByRole('button', { name: /Abrir comparador com 1 fragrâncias/i }),
    );
    const comparisonDialog = await screen.findByRole('dialog', { name: /Mesa Comparadora \(1\/3\)/i });
    expect(within(comparisonDialog).getByRole('img')).toBeTruthy();
    expect(within(comparisonDialog).queryByText('Top 3 Acordes')).toBeNull();
    expect(within(comparisonDialog).getByText('Acordes')).toBeTruthy();
    expect(within(comparisonDialog).getByText('cítrico 92%')).toBeTruthy();
    expect(within(comparisonDialog).getByText('amadeirado 88%')).toBeTruthy();
    expect(within(comparisonDialog).getByText('âmbar 80%')).toBeTruthy();
    expect(within(comparisonDialog).getByText('aromático 78%')).toBeTruthy();
    expect(within(comparisonDialog).getByText('especiado 72%')).toBeTruthy();
    expect(within(comparisonDialog).getByText('fresco 66%')).toBeTruthy();
    expect(within(comparisonDialog).getByText('Notas')).toBeTruthy();
    expect(within(comparisonDialog).getByText('Topo')).toBeTruthy();
    expect(within(comparisonDialog).getByText('Coração')).toBeTruthy();
    expect(within(comparisonDialog).getByText('Fundo')).toBeTruthy();
    expect(within(comparisonDialog).getByText('Toranja')).toBeTruthy();
    expect(within(comparisonDialog).getByText('Gengibre')).toBeTruthy();
    expect(within(comparisonDialog).getByText('Incenso')).toBeTruthy();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Bleu de Chanel Eau de Parfum' }));
    const [detailImg] = await screen.findAllByAltText(
      'Frasco do perfume Bleu de Chanel Eau de Parfum de Chanel',
    );
    expect(detailImg.getAttribute('src')).toBe('/images/perfumes/bleu-de-chanel-edp.png');

    fireEvent.error(detailImg);
    expect(
      screen.getByRole('img', { name: 'Ilustração do frasco de Bleu de Chanel Eau de Parfum' }),
    ).toBeTruthy();
  });

  it('supports the 6-axis Olfactory Quiz flow with allergy restrictions, explain modal, multi-tier report, and notable figures', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    await user.click(screen.getByRole('button', { name: 'Fazer Quiz Olfativo' }));
    expect(
      await screen.findByText(
        /Descubra sua matriz olfativa e os perfumes ideais/i,
        undefined,
        { timeout: 4000 },
      ),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Rinite ou espirros fáceis/i }));
    await user.selectOptions(
      screen.getByLabelText(/Para você usar \(sua coleção pessoal\)/i),
      'Masculino',
    );

    await user.click(screen.getByRole('button', { name: /Iniciar Quiz Olfativo \(18 perguntas\)/i }));
    expect(await screen.findByText('Pergunta 1 de 18')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Sobre esta pergunta' }));
    expect(screen.getByRole('dialog', { name: 'Sobre esta pergunta' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Sobre esta pergunta' })).toBeNull();

    // Answer all 18 quick questions (first 17 advance automatically; 18th stays for submit)
    for (let i = 0; i < 18; i += 1) {
      await user.click(
        screen.getByRole('radio', { name: i % 2 === 0 ? 'Concordo' : 'Discordo' }),
      );
    }

    await user.click(screen.getByRole('button', { name: 'Gerar Relatório Olfativo' }));

    expect(await screen.findByText('Proporção dos 4 Arquétipos Olfativos')).toBeTruthy();
    expect(screen.getByText('Os 6 Eixos de Personalidade e Gosto Olfativo')).toBeTruthy();
    expect(screen.getByText(/Filtros de sensibilidade e alergia ativos/i)).toBeTruthy();
    expect(screen.getByText('Personalidades Históricas e Famosas Compatíveis')).toBeTruthy();

    // Switch strategic objective tabs
    await user.click(screen.getByRole('tab', { name: 'Para te Impressionar' }));
    expect(screen.getByText('O que outra pessoa deve usar para te impressionar')).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Para Você Impressionar' }));
    expect(screen.getByText('O que você deve usar quando quiser impressionar')).toBeTruthy();

    // Switch occasion in price-tier matrix
    await user.click(screen.getByRole('button', { name: 'Noite e Encontros' }));
    expect(screen.getByText('Acessível')).toBeTruthy();
    expect(screen.getByText('Intermediário')).toBeTruthy();
    expect(screen.getByText('Importado & Nicho')).toBeTruthy();

    // Apply derived accords directly back into catalog
    await user.click(screen.getByRole('button', { name: /Carregar meus acordes no Catálogo/i }));
    await waitFor(() => {
      expect(screen.getByText(/Seu Relatório do Quiz Olfativo/i)).toBeTruthy();
    });
  });

  it('supports clicking anywhere on a perfume card, bottle images in buying suggestions, breadcrumb navigation, and URL history Back traversal', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    const searchInput = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchInput, 'Malbec Tradicional');

    // Click Comparar without opening detail view
    const compareBtn = screen.getByRole('button', { name: /^Comparar$/i });
    await user.click(compareBtn);
    expect(screen.queryByRole('navigation', { name: 'Navegação estrutural' })).toBeNull();

    // Click inside card summary (outside the title button) to open detail via full-card click area
    const summarySnippet = screen.getByText(/pioneiro no uso de álcool vínico envelhecido/i);
    await user.click(summarySnippet);

    // Wait for detail view + URL update, and verify scroll + focus are at the top of the detail page
    expect(await screen.findByRole('heading', { name: 'Malbec Tradicional' })).toBeTruthy();
    expect(window.location.pathname).toBe('/perfume/malbec-tradicional');
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
    const breadcrumb = screen.getByRole('navigation', { name: 'Navegação estrutural' });
    expect(document.activeElement).toBe(breadcrumb.parentElement);
    expect(within(breadcrumb).getByRole('button', { name: 'Catálogo' })).toBeTruthy();
    expect(within(breadcrumb).getByRole('button', { name: 'O Boticário' })).toBeTruthy();
    expect(within(breadcrumb).getByRole('button', { name: 'Malbec' })).toBeTruthy();
    expect(within(breadcrumb).getByText('Malbec Tradicional')).toBeTruthy();

    // Verify bottle images inside buyingGuide suggestions (Hero + Versão Original + Similares + Inspirados)
    expect(
      screen.getAllByAltText('Frasco do perfume Malbec Tradicional de O Boticário').length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByAltText("Frasco do perfume Terre d'Hermès de Hermès"),
    ).toBeTruthy();
    expect(
      screen.getAllByAltText('Frasco do perfume Malbec Club Intenso de O Boticário').length,
    ).toBeGreaterThanOrEqual(1);

    // Navigate to another perfume (Malbec Black) and verify scroll/focus reset + multi-step URL history Back
    const scrollCallsBeforeSibling = (window.scrollTo as ReturnType<typeof vi.fn>).mock.calls.length;
    const lineSection = screen.getByRole('region', { name: 'Outros perfumes da linha Malbec' });
    await user.click(within(lineSection).getByRole('button', { name: /Malbec Black(?! Legend)/i }));
    expect(await screen.findByRole('heading', { name: 'Malbec Black' })).toBeTruthy();
    expect(window.location.pathname).toBe('/perfume/malbec-black');
    expect((window.scrollTo as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(
      scrollCallsBeforeSibling,
    );
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
    expect(document.activeElement).toBe(
      screen.getByRole('navigation', { name: 'Navegação estrutural' }).parentElement,
    );

    // Simulate browser Back: Malbec Black -> Malbec Tradicional
    window.history.replaceState(null, '', '/?perfume=malbec-tradicional');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(await screen.findByRole('heading', { name: 'Malbec Tradicional' })).toBeTruthy();

    // Use Breadcrumb Line filter (Malbec) to jump back to filtered catalog
    const crumbAfterBack = screen.getByRole('navigation', { name: 'Navegação estrutural' });
    await user.click(within(crumbAfterBack).getByRole('button', { name: 'Malbec' }));
    expect(await screen.findByRole('heading', { name: 'Catálogo' })).toBeTruthy();
    const lineSearchParams = new URLSearchParams(window.location.search);
    expect(lineSearchParams.get('marca')).toBe('O Boticário');
    expect(lineSearchParams.get('linha')).toBe('Malbec');
    expect(screen.getByText('Malbec Pure Gold')).toBeTruthy();

    // Simulate browser Back to Malbec Tradicional detail
    window.history.replaceState(null, '', '/?perfume=malbec-tradicional');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(await screen.findByRole('heading', { name: 'Malbec Tradicional' })).toBeTruthy();

    // Test Breadcrumb Brand filter (O Boticário)
    const crumbBrand = screen.getByRole('navigation', { name: 'Navegação estrutural' });
    await user.click(within(crumbBrand).getByRole('button', { name: 'O Boticário' }));
    expect(await screen.findByRole('heading', { name: 'Catálogo' })).toBeTruthy();
    const brandSearchParams = new URLSearchParams(window.location.search);
    expect(brandSearchParams.get('marca')).toBe('O Boticário');
    expect(brandSearchParams.get('linha')).toBeNull();
  }, 15_000);

  it('always starts with no active filters unless restoring an active previous session', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });
    expect((screen.getByRole('button', { name: /Limpar filtros/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText(/Intensidade desejada de/i)).toBeNull();
    expect(window.localStorage.getItem('wiki-parfum:catalog-filters-v1')).toBeNull();

    // Apply filters and accord sliders in this session
    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    await user.click(screen.getByRole('button', { name: 'Internacionais' }));
    await selectAtelierFilter(user, /Filtrar por marca/i, 'Dior');
    await user.click(screen.getByRole('button', { name: /Adicionar acorde/i }));
    await user.click(screen.getByRole('button', { name: '+ cítrico' }));
    await user.click(screen.getByRole('button', { name: '+ Bergamota' }));

    expect(await screen.findByText('Ranking de Compatibilidade Olfativa')).toBeTruthy();
    expect(window.localStorage.getItem('wiki-parfum:catalog-filters-v1')).not.toBeNull();

    firstRender.unmount();

    // Reopen app: filters from previous active session are restored
    const secondRender = render(<App />);
    expect(await screen.findByText('Ranking de Compatibilidade Olfativa')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    expect(screen.getByLabelText('Intensidade desejada de cítrico')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remover nota Bergamota' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Limpar filtros/i })).toBeTruthy();
    expect(screen.getByText('Dior Homme Sport')).toBeTruthy();
    expect(screen.queryByText('Dior Homme Cologne')).toBeNull();
    expect(screen.queryByText('Malbec Tradicional')).toBeNull();

    // Clear all filters and remount: app starts cleanly without filters
    await user.click(screen.getByRole('button', { name: /Limpar filtros/i }));
    await screen.findByRole('heading', { name: 'Catálogo' });
    expect(window.localStorage.getItem('wiki-parfum:catalog-filters-v1')).toBeNull();

    secondRender.unmount();

    render(<App />);
    await screen.findByRole('heading', { name: 'Catálogo' });
    expect((screen.getByRole('button', { name: /Limpar filtros/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText(/Intensidade desejada de/i)).toBeNull();
  }, 15_000);

  it('filters catalog by olfactory pyramid notes via searchable popover and quick-picks', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    // Open note selector dialog and search for a note
    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    await user.click(screen.getByRole('button', { name: /Adicionar nota/i }));
    const noteDialog = screen.getByRole('dialog', { name: /Escolher notas olfativas para filtrar/i });
    const noteSearch = within(noteDialog).getByLabelText('Buscar nota olfativa');
    await user.type(noteSearch, 'Íris');

    await user.click(within(noteDialog).getByRole('button', { name: /^Íris\s*\d+$/i }));
    await user.clear(noteSearch);
    await user.type(noteSearch, 'Baunilha');
    await user.click(within(noteDialog).getByRole('button', { name: /^Baunilha\s*\d+$/i }));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Escolher notas olfativas para filtrar/i })).toBeNull();

    expect(screen.getByRole('button', { name: 'Remover nota Íris' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remover nota Baunilha' })).toBeTruthy();
    expect(screen.getByText('5th Avenue Eau de Parfum')).toBeTruthy();
    expect(screen.getByText('24 Faubourg')).toBeTruthy();
    expect(screen.queryByText('Bleu de Chanel Eau de Parfum')).toBeNull();
    const resultsRegion = screen.getByRole('region', { name: 'Resultados do catálogo' });
    expect(within(resultsRegion).getAllByText('2/2 em comum').length).toBeGreaterThan(0);
    expect(within(resultsRegion).getAllByText('Baunilha').length).toBeGreaterThan(0);
    expect(within(resultsRegion).getAllByText('Íris').length).toBeGreaterThan(0);
    expect(within(resultsRegion).queryByText(/Baunilha \((Topo|Coração|Fundo)/i)).toBeNull();

    // Remove single note chip
    await user.click(screen.getByRole('button', { name: 'Remover nota Íris' }));
    expect(screen.queryByRole('button', { name: 'Remover nota Íris' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remover nota Baunilha' })).toBeTruthy();

    // Clear all note filters
    await user.click(screen.getByRole('button', { name: /Limpar notas/i }));
    expect(screen.queryByRole('button', { name: 'Remover nota Baunilha' })).toBeNull();
    expect(screen.getByText('Populares:')).toBeTruthy();
  }, 15_000);

  it('scopes Coleção e Variações strictly to the same brand and matches own prices between recommendations and comparator', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?perfume=tania-bulhoes-1989');
    const firstRender = render(<App />);

    expect(
      await screen.findByRole('heading', { name: '1989 (Antigo Tania Nº 30)' }),
    ).toBeTruthy();

    const altaLineSection = screen.getByRole('region', {
      name: 'Outros perfumes da linha Alta Perfumaria',
    });
    expect(within(altaLineSection).getByText('4 variações catalogadas')).toBeTruthy();
    expect(within(altaLineSection).getByText('À Flor da Pele')).toBeTruthy();
    expect(within(altaLineSection).queryByText('Ashore')).toBeNull();
    expect(within(altaLineSection).queryByText('Blossom Love')).toBeNull();
    expect(within(altaLineSection).queryByText('Dia')).toBeNull();

    firstRender.unmount();

    // Open perfume referencing Sacratu Euforia in buying recommendations, then open Sacratu Euforia in comparator
    window.history.replaceState(null, '', '/?perfume=amouage-guidance-46');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Guidance 46 Exceptional Extrait' })).toBeTruthy();
    const recCardButton = screen.getByRole('button', { name: 'Euforia' });
    const recCardContainer = recCardButton.closest('div.bg-white') as HTMLElement;
    const recPriceBtn = within(recCardContainer).getByRole('button', { name: /Faixa de preço \$\$/i });
    await user.click(recPriceBtn);
    expect(screen.getByRole('tooltip').textContent).toContain(
      'R$ 135 a R$ 169 (ref. BR)',
    );

    await user.click(recCardButton);
    expect(await screen.findByRole('heading', { level: 1, name: 'Euforia' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Comparar' }));
    await user.click(screen.getByRole('button', { name: /Abrir mesa comparadora/i }));

    const comparisonDialog = await screen.findByRole('dialog', {
      name: /Mesa Comparadora/i,
    });
    const compPriceBtn = within(comparisonDialog).getByRole('button', { name: /Faixa de preço \$\$/i });
    await user.click(compPriceBtn);
    const compTooltip = screen.getByRole('tooltip');
    expect(compTooltip.textContent).toContain('R$ 135 a R$ 169 (ref. BR)');
    expect(compTooltip.textContent).not.toContain('R$ 490 a R$ 650 (ref. BR)');
  });

  it('shows the viewed contratipo with its official store link at the top alongside a clickable Versão Original card, and Amazon affiliate links for international brands', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?perfume=ohana-kameala-afriq');
    const firstRender = render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Afriq' })).toBeTruthy();
    expect(screen.getByText('Perfume Visualizado')).toBeTruthy();

    // Hero KPI shows BRL currency range directly, and icon-only quick actions sit above the standalone Principais Acordes card
    expect(screen.getByText('R$ 135 a R$ 185')).toBeTruthy();
    const quickActions = screen.getByLabelText('Avaliação, favoritos e comparação');
    expect(within(quickActions).getByRole('button', { name: 'Favoritar' })).toBeTruthy();
    expect(within(quickActions).getByRole('button', { name: 'Comparar' })).toBeTruthy();
    expect(within(quickActions).getByRole('button', { name: /Amei Afriq/i })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Principais Acordes' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buscar por estas notas' })).toBeTruthy();

    // Top-of-page purchase link for Ohana Kameala routes to its official store
    const topBuyRegion = screen.getByLabelText('Links de compra do perfume');
    const topOhanaLink = within(topBuyRegion).getByRole('link', {
      name: /Loja Oficial Ohana Kameala/i,
    });
    expect(decodeURIComponent(topOhanaLink.getAttribute('href') ?? '')).toContain(
      'ohanakameala.com.br',
    );
    expect(decodeURIComponent(topOhanaLink.getAttribute('href') ?? '')).toContain('Afriq');

    expect(screen.getByText('Versão Original')).toBeTruthy();
    const origPriceBtn = screen.getByRole('button', { name: /Faixa de preço \$\$\$\$\$/i });
    await user.click(origPriceBtn);
    expect(screen.getByRole('tooltip').textContent).toContain('R$ 1.450 a R$ 1.950 (ref. BR)');
    expect(screen.getByRole('button', { name: "Bal d'Afrique" })).toBeTruthy();
    expect(screen.getAllByText('Byredo').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /Ver ficha da versão original/i }));
    expect(await screen.findByRole('heading', { level: 1, name: "Bal d'Afrique" })).toBeTruthy();
    expect(window.location.pathname).toBe('/perfume/byredo-bal-dafrique');

    // International brand shows Amazon Brasil affiliate link with tag=wikiparfum-20 at the top
    const byredoTopRegion = screen.getByLabelText('Links de compra do perfume');
    const byredoAmazonLink = within(byredoTopRegion).getByRole('link', {
      name: /Comprar na Amazon/i,
    });
    expect(byredoAmazonLink.getAttribute('href') ?? '').toContain('amazon.com.br');
    expect(byredoAmazonLink.getAttribute('href') ?? '').toContain('tag=wikiparfum-20');
    expect(byredoAmazonLink.getAttribute('rel')).toContain('sponsored');

    firstRender.unmount();

    // Legacy contratipo whose buyingGuide.original.searchQuery pointed to the designer still links to its own official store
    window.history.replaceState(null, '', '/?perfume=sacratu-euforia');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Euforia' })).toBeTruthy();
    const sacratuTopRegion = screen.getByLabelText('Links de compra do perfume');
    const sacratuOffersLink = within(sacratuTopRegion).getByRole('link', {
      name: /Loja Oficial Sacratu/i,
    });
    const decodedSacratuHref = decodeURIComponent(sacratuOffersLink.getAttribute('href') ?? '');
    expect(decodedSacratuHref).toContain('sacratu.com.br');
    expect(decodedSacratuHref).toContain('Euforia');
    expect(decodedSacratuHref).not.toContain('Olympea');

    await user.click(screen.getByRole('button', { name: /Ver ficha da versão original/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Olympéa' })).toBeTruthy();
    expect(window.location.pathname).toBe('/perfume/olympea-edp');

    // Filter catalog by notes directly from the detail pyramid card
    await user.click(screen.getByRole('button', { name: 'Buscar por estas notas' }));
    await screen.findByRole('heading', { name: 'Catálogo' });
    expect(screen.getByText(/Notas de Olympéa/i)).toBeTruthy();
    expect(screen.getAllByText(/em comum/i).length).toBeGreaterThan(0);

    // Return to detail and filter by occasion directly from Quando Usar card
    await user.click(screen.getByRole('button', { name: 'Olympéa' }));
    await screen.findByRole('heading', { level: 1, name: 'Olympéa' });
    await user.click(screen.getByRole('button', { name: /^Buscar por Noite$/i }));
    await screen.findByRole('heading', { name: 'Catálogo' });
    expect(screen.getByText('Ocasião: Noite')).toBeTruthy();
  }, 20_000);

  it('saves and persists favorite perfumes in localStorage and exposes the Favoritos menu', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    const searchInput = screen.getByLabelText(
      /Buscar por perfume, linha, marca, país, perfumista ou nota/i,
    );
    await user.type(searchInput, 'Bleu de Chanel Eau de Parfum');

    await user.click(
      screen.getByRole('button', { name: 'Adicionar Bleu de Chanel Eau de Parfum aos favoritos' }),
    );
    expect(
      screen.getByRole('button', { name: 'Remover Bleu de Chanel Eau de Parfum dos favoritos' }),
    ).toBeTruthy();

    // Open another perfume detail and favorite it there as well
    await user.clear(searchInput);
    await user.type(searchInput, 'Malbec Tradicional');
    await user.click(screen.getByRole('button', { name: 'Malbec Tradicional' }));
    expect(await screen.findByRole('heading', { name: 'Malbec Tradicional' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Favoritar' }));
    expect(screen.getByRole('button', { name: 'Nos favoritos' })).toBeTruthy();

    // Navigate to Favoritos via the Profile submenu; verify Ficha Olfativa, header Fazer Quiz and notification-style badges are absent
    expect(screen.queryByRole('button', { name: 'Ficha Olfativa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fazer Quiz' })).toBeNull();
    const profileTrigger = screen.getByRole('button', { name: 'Abrir menu do perfil' });
    expect(profileTrigger.textContent).not.toContain('2');
    await user.click(profileTrigger);
    const profileMenu = screen.getByRole('menu', { name: 'Menu do perfil' });
    const favoritesMenuItem = within(profileMenu).getByRole('menuitem', { name: 'Favoritos' });
    expect(favoritesMenuItem.textContent).toBe('Favoritos');
    await user.click(favoritesMenuItem);

    expect(await screen.findByRole('heading', { name: 'Perfumes Favoritos' })).toBeTruthy();
    expect(window.location.pathname).toBe('/favoritos');
    expect(screen.getByRole('button', { name: 'Malbec Tradicional' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bleu de Chanel Eau de Parfum' })).toBeTruthy();

    // Verify persistence across full remount via localStorage
    firstRender.unmount();
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Perfumes Favoritos' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Malbec Tradicional' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bleu de Chanel Eau de Parfum' })).toBeTruthy();

    // Clear favorites and confirm empty state
    await user.click(screen.getByRole('button', { name: 'Limpar favoritos' }));
    expect(await screen.findByText('Você ainda não salvou perfumes favoritos')).toBeTruthy();
  }, 15_000);

  it('auto-opens the last answered quiz report when reopening Quiz and supports retaking it', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    await user.click(screen.getByRole('button', { name: 'Fazer Quiz Olfativo' }));
    expect(
      await screen.findByText(
        /Descubra sua matriz olfativa e os perfumes ideais/i,
        undefined,
        { timeout: 4000 },
      ),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Iniciar Quiz Olfativo \(18 perguntas\)/i }));
    expect(await screen.findByText('Pergunta 1 de 18')).toBeTruthy();

    for (let i = 0; i < 18; i += 1) {
      await user.click(
        screen.getByRole('radio', { name: i % 2 === 0 ? 'Concordo' : 'Discordo' }),
      );
    }

    await user.click(screen.getByRole('button', { name: 'Gerar Relatório Olfativo' }));
    expect(await screen.findByText('Proporção dos 4 Arquétipos Olfativos')).toBeTruthy();

    // Navigate away and return to Quiz -> must open directly on the last report
    const desktopNav = screen.getByRole('navigation', { name: 'Navegação principal' });
    await user.click(within(desktopNav).getByRole('button', { name: 'Catálogo' }));
    await screen.findByRole('heading', { name: 'Catálogo' });

    await user.click(within(desktopNav).getByRole('button', { name: 'Quiz Olfativo' }));
    expect(await screen.findByText('Proporção dos 4 Arquétipos Olfativos')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Iniciar Quiz Olfativo/i })).toBeNull();

    // Reopen across full app remount at /?pagina=quiz -> also opens directly on last report
    firstRender.unmount();
    window.history.replaceState(null, '', '/?pagina=quiz');
    render(<App />);

    expect(await screen.findByText('Proporção dos 4 Arquétipos Olfativos')).toBeTruthy();

    // Click retake button and verify quiz can be answered again cleanly
    await user.click(screen.getByRole('button', { name: 'Responder quiz novamente' }));
    expect(
      await screen.findByRole('button', { name: /Iniciar Quiz Olfativo \(18 perguntas\)/i }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver meu último relatório/i })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Iniciar Quiz Olfativo \(18 perguntas\)/i }));
    expect(await screen.findByText('Pergunta 1 de 18')).toBeTruthy();
  });

  it('supports Netflix-style 3-level ratings persisted in localStorage and personalized catalog recommendation filtering', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    await screen.findByRole('heading', { name: 'Catálogo' });

    const searchInput = screen.getByLabelText(
      /Buscar por perfume, linha, marca, país, perfumista ou nota/i,
    );

    // Rate Bleu de Chanel EDP as Amei (double thumb up) without opening detail view
    fireEvent.change(searchInput, { target: { value: 'Bleu de Chanel Eau de Parfum' } });
    await user.click(
      await screen.findByRole('button', { name: 'Amei Bleu de Chanel Eau de Parfum' }),
    );
    expect(screen.queryByRole('navigation', { name: 'Navegação estrutural' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Remover amei de Bleu de Chanel Eau de Parfum' }),
    ).toBeTruthy();

    // Rate Malbec Tradicional as Não gostei (thumb down)
    fireEvent.change(searchInput, { target: { value: 'Malbec Tradicional' } });
    await user.click(
      await screen.findByRole('button', { name: 'Não gostei de Malbec Tradicional' }),
    );
    expect(
      screen.getByRole('button', { name: 'Remover não gostei de Malbec Tradicional' }),
    ).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: '' } });

    // Activate personalized recommendations filter
    await user.click(screen.getByRole('button', { name: /Recomendados para você/i }));
    expect(
      await screen.findByRole('heading', { name: 'Recomendados para Você' }),
    ).toBeTruthy();
    const profileRegion = screen.getByRole('region', {
      name: 'Resumo do seu perfil de avaliações',
    });
    expect(within(profileRegion).getByText(/1 Amei · 0 Gostei · 1 Não gostei/i)).toBeTruthy();

    // Verify disliked perfume is excluded while personalized compatibility badges appear
    expect(screen.queryByRole('button', { name: 'Malbec Tradicional' })).toBeNull();
    expect(screen.getAllByText(/% afim/i).length).toBeGreaterThan(0);

    // Open a perfume detail view and verify icon-only rating controls toggle active state
    await user.click(screen.getByRole('button', { name: 'Bleu de Chanel Eau de Parfum' }));
    expect(await screen.findByRole('heading', { name: 'Bleu de Chanel Eau de Parfum' })).toBeTruthy();
    await user.click(
      screen.getByRole('button', { name: 'Gostei de Bleu de Chanel Eau de Parfum' }),
    );
    const activeLikeBtn = screen.getByRole('button', {
      name: 'Remover gostei de Bleu de Chanel Eau de Parfum',
    });
    expect(activeLikeBtn.getAttribute('aria-pressed')).toBe('true');

    // Remount app and confirm ratings and active recommendation filter persist via localStorage
    firstRender.unmount();
    window.history.replaceState(null, '', '/');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Recomendados para Você' }),
    ).toBeTruthy();

    // Clear all ratings and confirm recommendation filter cleanly turns off
    await user.click(screen.getByRole('button', { name: 'Limpar avaliações' }));
    expect(await screen.findByRole('heading', { name: 'Catálogo' })).toBeTruthy();
  }, 15_000);

  it('prompts to sync unlinked localStorage on sign-up/sign-in, restores on new device, and exposes Admin Panel', async () => {
    const user = userEvent.setup();

    const cloudProfiles = new Map<string, UserAccountProfile>();
    const adminUidsSet = new Set<string>(['admin-1']);
    const accounts = new Map<string, { user: AuthUser; password: string }>([
      [
        'admin@wikiparfum.com',
        {
          user: {
            uid: 'admin-1',
            email: 'admin@wikiparfum.com',
            displayName: 'Victor Admin',
            isAdmin: true,
          },
          password: 'password123',
        },
      ],
    ]);

    let activeUser: AuthUser | null = null;
    const listeners = new Set<(next: AuthUser | null) => void>();
    const notify = () => {
      for (const listener of listeners) {
        listener(activeUser);
      }
    };

    const mockAuthGateway: IAuthGateway = {
      isConfigured: () => true,
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      async signInWithEmail(email, password) {
        const entry = accounts.get(email.trim().toLowerCase());
        if (!entry || entry.password !== password) {
          throw new Error('E-mail ou senha incorretos.');
        }
        activeUser = entry.user;
        notify();
        return entry.user;
      },
      async signUpWithEmail(name, email, password) {
        const normalized = email.trim().toLowerCase();
        const created: AuthUser = {
          uid: `user-${accounts.size + 1}`,
          email: normalized,
          displayName: name.trim(),
          isAdmin: false,
        };
        accounts.set(normalized, { user: created, password });
        activeUser = created;
        notify();
        return created;
      },
      async sendPasswordReset() {},
      async updateDisplayName(name) {
        if (!activeUser) throw new Error('Sem usuário');
        activeUser = { ...activeUser, displayName: name.trim() };
        accounts.set(activeUser.email, { user: activeUser, password: 'password123' });
        notify();
        return activeUser;
      },
      async signOut() {
        activeUser = null;
        notify();
      },
    };

    const mockProfileRepo: IUserProfileRepository = {
      async getProfile(uid) {
        return cloudProfiles.get(uid) ?? null;
      },
      async saveProfile(profile) {
        cloudProfiles.set(profile.uid, profile);
      },
      async listAllProfiles() {
        return Array.from(cloudProfiles.values());
      },
      async listAdminUids() {
        return new Set(adminUidsSet);
      },
      async grantAdmin(uid) {
        adminUidsSet.add(uid);
      },
      async revokeAdmin(uid) {
        adminUidsSet.delete(uid);
      },
      async deleteUserProfile(uid) {
        cloudProfiles.delete(uid);
        adminUidsSet.delete(uid);
      },
    };

    const baseDeps1 = createAppDependencies();
    const deps1: AppDependencies = {
      ...baseDeps1,
      authGateway: mockAuthGateway,
      userProfileRepository: mockProfileRepo,
    };

    // 1. Anonymous user creates unlinked local data (favorite, rating, quiz)
    const firstRender = render(<App dependencies={deps1} />);
    await screen.findByRole('heading', { name: 'Catálogo' });

    const searchInput = screen.getByLabelText(
      /Buscar por perfume, linha, marca, país, perfumista ou nota/i,
    );
    fireEvent.change(searchInput, { target: { value: 'Bleu de Chanel Eau de Parfum' } });
    await user.click(
      await screen.findByRole('button', { name: 'Adicionar Bleu de Chanel Eau de Parfum aos favoritos' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Amei Bleu de Chanel Eau de Parfum' }),
    );

    // Complete quick quiz anonymously
    await user.click(screen.getByRole('button', { name: 'Fazer Quiz Olfativo' }));
    expect(
      await screen.findByText(/Descubra sua matriz olfativa e os perfumes ideais/i, undefined, {
        timeout: 4000,
      }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Iniciar Quiz Olfativo \(18 perguntas\)/i }));
    for (let i = 0; i < 18; i += 1) {
      await user.click(screen.getByRole('radio', { name: 'Concordo' }));
    }
    await user.click(screen.getByRole('button', { name: 'Gerar Relatório Olfativo' }));
    expect(await screen.findByText('Proporção dos 4 Arquétipos Olfativos')).toBeTruthy();

    // 2. Create account -> local data must NOT be erased; prompt modal must appear
    await user.click(screen.getByRole('button', { name: 'Abrir menu do perfil' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Menu do perfil' })).getByRole('menuitem', {
        name: /Entrar \/ Criar conta/i,
      }),
    );
    const authDialog = await screen.findByRole('dialog', { name: /Entrar na sua conta/i });
    await user.click(within(authDialog).getByRole('button', { name: 'Criar conta' }));
    await user.type(within(authDialog).getByLabelText('Nome completo'), 'Marina Silva');
    await user.type(within(authDialog).getByLabelText('E-mail'), 'marina@exemplo.com');
    await user.type(within(authDialog).getByLabelText('Senha'), 'senha123');
    await user.click(within(authDialog).getByRole('button', { name: 'Cadastrar e entrar' }));

    const syncDialog = await screen.findByRole('dialog', {
      name: /Deseja sincronizar com sua conta\?/i,
    });
    expect(within(syncDialog).getByText('1 perfume favorito')).toBeTruthy();
    expect(within(syncDialog).getByText('1 avaliação de gosto')).toBeTruthy();
    expect(within(syncDialog).getByText(/respostas e resultado do Quiz Olfativo/i)).toBeTruthy();

    // Confirm sync with new account
    await user.click(
      within(syncDialog).getByRole('button', { name: 'Sim, sincronizar com minha conta' }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Deseja sincronizar com sua conta\?/i }),
      ).toBeNull();
    });

    const savedCloud = Array.from(cloudProfiles.values()).find(
      (p) => p.email === 'marina@exemplo.com',
    );
    expect(savedCloud).toBeTruthy();
    expect(savedCloud!.displayName).toBe('Marina Silva');
    expect(savedCloud!.favoriteIds).toContain('bleu-de-chanel-edp');
    expect(savedCloud!.ratings['bleu-de-chanel-edp']).toBe('love');
    expect(savedCloud!.quizResult?.answeredCount).toBe(18);
    expect(Object.keys(savedCloud!.quizState?.answers ?? {}).length).toBe(18);

    // 3. Simulate logging in on a fresh device (empty localStorage) -> restores cloud data!
    firstRender.unmount();
    activeUser = null;
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');

    const baseDeps2 = createAppDependencies();
    const deps2: AppDependencies = {
      ...baseDeps2,
      authGateway: mockAuthGateway,
      userProfileRepository: mockProfileRepo,
    };

    const secondRender = render(<App dependencies={deps2} />);
    await screen.findByRole('heading', { name: 'Catálogo' });

    await user.click(screen.getByRole('button', { name: 'Abrir menu do perfil' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Menu do perfil' })).getByRole('menuitem', {
        name: /Entrar \/ Criar conta/i,
      }),
    );
    const loginDialog2 = await screen.findByRole('dialog', { name: /Entrar na sua conta/i });
    await user.type(within(loginDialog2).getByLabelText('E-mail'), 'marina@exemplo.com');
    await user.type(within(loginDialog2).getByLabelText('Senha'), 'senha123');
    await user.click(within(loginDialog2).getByRole('button', { name: 'Entrar com e-mail' }));

    // Restored favorites and ratings without showing sync prompt
    expect(
      screen.queryByRole('dialog', { name: /Deseja sincronizar com sua conta\?/i }),
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Abrir menu do perfil' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Menu do perfil' })).getByRole('menuitem', {
        name: /Favoritos/i,
      }),
    );
    expect(await screen.findByRole('button', { name: 'Bleu de Chanel Eau de Parfum' })).toBeTruthy();

    // Verify "Não, usar apenas dados da conta" branch when unlinked data exists on a clean browser
    secondRender.unmount();
    activeUser = null;
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    const deps3: AppDependencies = {
      ...createAppDependencies(),
      authGateway: mockAuthGateway,
      userProfileRepository: mockProfileRepo,
    };
    const thirdRender = render(<App dependencies={deps3} />);
    await screen.findByRole('heading', { name: 'Catálogo' });

    const search3 = screen.getByLabelText(
      /Buscar por perfume, linha, marca, país, perfumista ou nota/i,
    );
    fireEvent.change(search3, { target: { value: 'Malbec Tradicional' } });
    await user.click(
      await screen.findByRole('button', { name: 'Adicionar Malbec Tradicional aos favoritos' }),
    );
    await user.click(screen.getByRole('button', { name: 'Abrir menu do perfil' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Menu do perfil' })).getByRole('menuitem', {
        name: /Entrar \/ Criar conta/i,
      }),
    );
    const loginDialog3 = await screen.findByRole('dialog', { name: /Entrar na sua conta/i });
    await user.type(within(loginDialog3).getByLabelText('E-mail'), 'marina@exemplo.com');
    await user.type(within(loginDialog3).getByLabelText('Senha'), 'senha123');
    await user.click(within(loginDialog3).getByRole('button', { name: 'Entrar com e-mail' }));

    const syncDialog3 = await screen.findByRole('dialog', {
      name: /Deseja sincronizar com sua conta\?/i,
    });
    await user.click(
      within(syncDialog3).getByRole('button', { name: 'Não, usar apenas dados da conta' }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Deseja sincronizar com sua conta\?/i }),
      ).toBeNull();
    });

    // 4. Sign in as Admin and inspect Admin Panel (?pagina=admin)
    thirdRender.unmount();
    activeUser = null;
    window.localStorage.clear();
    window.history.replaceState(null, '', '/?pagina=admin');
    const deps4: AppDependencies = {
      ...createAppDependencies(),
      authGateway: mockAuthGateway,
      userProfileRepository: mockProfileRepo,
    };
    render(<App dependencies={deps4} />);

    await user.click(
      await screen.findByRole(
        'button',
        { name: 'Entrar como administrador' },
        { timeout: 4000 },
      ),
    );
    const adminLoginDialog = await screen.findByRole('dialog', { name: /Entrar na sua conta/i });
    await user.type(within(adminLoginDialog).getByLabelText('E-mail'), 'admin@wikiparfum.com');
    await user.type(within(adminLoginDialog).getByLabelText('Senha'), 'password123');
    await user.click(within(adminLoginDialog).getByRole('button', { name: 'Entrar com e-mail' }));

    expect(
      await screen.findByRole('heading', { name: 'Painel Administrativo de Usuários' }),
    ).toBeTruthy();
    expect(await screen.findByText('Marina Silva')).toBeTruthy();
    expect(screen.getByText('marina@exemplo.com')).toBeTruthy();
    expect(screen.getAllByText(/Bleu de Chanel Eau de Parfum \(Chanel\)/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(savedCloud!.quizResult!.compoundArchetype)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Ver respostas do quiz \(18\)/i }));
    expect(screen.getAllByText('Concordo').length).toBe(18);

    // 5. Admin User Management: promote & revoke Admin, then remove user
    await user.click(screen.getByRole('button', { name: 'Promover a Admin' }));
    expect(await screen.findByRole('button', { name: 'Remover Admin' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Remover Admin' }));
    expect(await screen.findByRole('button', { name: 'Promover a Admin' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Remover usuário' }));
    const deleteUserDialog = await screen.findByRole('dialog', {
      name: /Confirmar remoção de usuário/i,
    });
    await user.click(within(deleteUserDialog).getByRole('button', { name: 'Confirmar remoção' }));
    await waitFor(() => {
      expect(screen.queryByText('Marina Silva')).toBeNull();
    });

    // 6. Admin Product CMS: create, edit, and delete a perfume
    await user.click(screen.getByRole('tab', { name: /Produtos \(CMS\)/i }));
    await user.click(screen.getByRole('button', { name: /Cadastrar perfume/i }));
    const editorDialog = await screen.findByRole('dialog', {
      name: /Cadastrar novo perfume/i,
    });
    expect(editorDialog.parentElement?.parentElement).toBe(document.body);
    expect(document.body.style.overflow).toBe('hidden');
    await user.type(within(editorDialog).getByLabelText(/Nome do perfume \*/i), 'Perfume CMS Teste');
    await user.type(within(editorDialog).getByLabelText(/Marca \*/i), 'Marca CMS');
    await user.type(
      within(editorDialog).getByLabelText(/Resumo \/ Descrição olfativa \*/i),
      'Fragrância de teste criada via painel administrativo.',
    );
    await user.click(within(editorDialog).getByRole('button', { name: /Link Amazon/i }));
    await user.type(
      within(editorDialog).getByLabelText('URL do produto'),
      'https://www.amazon.com.br/dp/B0CMSTEST1',
    );
    await user.click(within(editorDialog).getByRole('button', { name: 'Cadastrar perfume' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Cadastrar novo perfume/i })).toBeNull();
    });

    const cmsFilter = screen.getByLabelText('Filtrar produtos no CMS');
    fireEvent.change(cmsFilter, { target: { value: 'Perfume CMS Teste' } });
    expect(await screen.findByText('Perfume CMS Teste')).toBeTruthy();
    expect(screen.getByText('1 link cadastrado')).toBeTruthy();

    // Edit created product
    await user.click(screen.getByRole('button', { name: 'Editar Perfume CMS Teste' }));
    const editDialog = await screen.findByRole('dialog', { name: /Editar: Perfume CMS Teste/i });
    const nameField = within(editDialog).getByLabelText(/Nome do perfume \*/i);
    fireEvent.change(nameField, { target: { value: 'Perfume CMS Editado' } });
    await user.click(within(editDialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Editar: Perfume CMS Teste/i })).toBeNull();
    });
    fireEvent.change(cmsFilter, { target: { value: 'Perfume CMS Editado' } });
    expect(await screen.findByText('Perfume CMS Editado')).toBeTruthy();

    // Delete created product
    await user.click(screen.getByRole('button', { name: 'Remover Perfume CMS Editado' }));
    const deleteProductDialog = await screen.findByRole('dialog', {
      name: /Confirmar remoção do perfume/i,
    });
    await user.click(within(deleteProductDialog).getByRole('button', { name: 'Confirmar remoção' }));
    await waitFor(() => {
      expect(screen.queryByText('Perfume CMS Editado')).toBeNull();
    });
  }, 30_000);

  it('supports bottle photo identification modal for unauthenticated and authenticated users', async () => {
    const user = userEvent.setup();
    const mockGateway = {
      isAvailable: true,
      identifyBottle: vi.fn(async () => ({
        analysis: {
          isPerfumeBottle: true,
          confidence: 'high' as const,
          brand: 'Dior',
          name: 'Sauvage Elixir',
          line: 'Sauvage',
          concentrationType: 'Parfum' as const,
          visibleText: 'SAUVAGE ELIXIR DIOR',
          bottleSummary: 'Frasco azul-noite compacto com tampa magnética.',
          alternatives: [],
        },
        modelUsed: 'gemini-2.5-flash',
        quota: {
          used: 1,
          limit: 10,
          remaining: 9,
          unlimited: false,
        },
      })),
    };

    // Unauthenticated user sees login prompt
    const guestDeps: AppDependencies = {
      ...createAppDependencies(),
      photoIdentifierGateway: mockGateway,
    };
    const guestRender = render(<App dependencies={guestDeps} />);
    await screen.findByRole('heading', { name: 'Catálogo' });

    await user.click(screen.getByRole('button', { name: 'Identificar perfume por foto' }));
    const guestDialog = await screen.findByRole('dialog', {
      name: /Identificar Perfume por Foto/i,
    });
    expect(
      within(guestDialog).getByRole('button', { name: 'Entrar ou criar conta' }),
    ).toBeTruthy();
    guestRender.unmount();

    // Authenticated user uploads a bottle photo and opens the matched perfume sheet
    const signedInUser: AuthUser = {
      uid: 'uid-photo-user',
      email: 'foto@exemplo.com',
      displayName: 'Carlos Foto',
      isAdmin: false,
    };
    const authGateway: IAuthGateway = {
      isConfigured: () => true,
      subscribe: (listener) => {
        listener(signedInUser);
        return () => undefined;
      },
      signInWithEmail: async () => signedInUser,
      signUpWithEmail: async () => signedInUser,
      sendPasswordReset: async () => undefined,
      updateDisplayName: async () => signedInUser,
      signOut: async () => undefined,
    };

    const authDeps: AppDependencies = {
      ...createAppDependencies(),
      authGateway,
      photoIdentifierGateway: mockGateway,
    };
    render(<App dependencies={authDeps} />);
    await screen.findByRole('heading', { name: 'Catálogo' });

    await user.click(screen.getByRole('button', { name: 'Identificar perfume por foto' }));
    const photoDialog = await screen.findByRole('dialog', {
      name: /Identificar Perfume por Foto/i,
    });

    const galleryInput = within(photoDialog).getByLabelText(
      'Escolher foto do frasco da galeria',
    ) as HTMLInputElement;
    const fakePhoto = new File(['fake-jpg-bytes'], 'sauvage.jpg', { type: 'image/jpeg' });
    fireEvent.change(galleryInput, { target: { files: [fakePhoto] } });

    expect(await within(photoDialog).findByText('Sauvage Elixir')).toBeTruthy();
    expect(within(photoDialog).getByText('Alta confiança')).toBeTruthy();
    expect(within(photoDialog).getByText(/Restam/i)).toBeTruthy();
    expect(mockGateway.identifyBottle).toHaveBeenCalledTimes(1);

    await user.click(within(photoDialog).getAllByRole('button', { name: 'Abrir ficha' })[0]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Sauvage Elixir' })).toBeTruthy();
  }, 15_000);
});
