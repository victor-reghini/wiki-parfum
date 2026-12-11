// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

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
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it('supports accord sliders, brand/origin/concentration/occasion filters, pagination, and search empty state', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Ranking de Compatibilidade Olfativa');
    expect(screen.getAllByText('Wiki Parfum').length).toBeGreaterThan(0);

    // Pagination is active with 85 perfumes
    expect(screen.getByRole('button', { name: /Mostrar mais fragrâncias/i })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Nacionais' }));
    await selectAtelierFilter(user, /Filtrar por marca/i, 'Jequiti', 'Jeq');
    expect(screen.getByText('Cebolinha Desodorante Colônia')).toBeTruthy();
    expect(screen.getByText('Mônica Desodorante Colônia')).toBeTruthy();
    expect(screen.getByText('Magali Desodorante Colônia')).toBeTruthy();
    expect(screen.getByText('Cascão Desodorante Colônia')).toBeTruthy();
    expect(screen.queryByText('Bleu de Chanel Eau de Parfum')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Limpar filtro de marca/i }));
    await selectAtelierFilter(user, /Filtrar por concentração/i, 'Body Splash');
    expect(screen.getByText('Cuide-se Bem Deleite Body Splash')).toBeTruthy();
    expect(screen.getByText('Tododia Ameixa e Flor de Baunilha')).toBeTruthy();
    expect(screen.getByText('Nativa SPA Ameixa Body Splash')).toBeTruthy();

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

    const citrusSlider = screen.getByLabelText('Intensidade desejada de cítrico');
    fireEvent.change(citrusSlider, { target: { value: '30' } });
    expect((citrusSlider as HTMLInputElement).value).toBe('30');

    await user.click(screen.getByRole('button', { name: /Adicionar nota/i }));
    expect(screen.getByRole('dialog', { name: /Escolher acorde para adicionar/i })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Escolher acorde para adicionar/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Adicionar nota/i }));
    await user.click(screen.getByRole('button', { name: '+ amadeirado' }));
    expect(screen.getByLabelText('Intensidade desejada de amadeirado')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Remover filtro de amadeirado' }));
    expect(screen.queryByLabelText('Intensidade desejada de amadeirado')).toBeNull();

    const searchInput = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchInput, 'zzzzz');
    expect(screen.getByText('Nenhum perfume encontrado com esses filtros')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Mostrar todos os perfumes' }));
    expect(screen.getByText('Catálogo Curado')).toBeTruthy();

    // Test pagination expansion
    await user.click(screen.getByRole('button', { name: /Mostrar mais fragrâncias/i }));
    expect(screen.getByText(/Exibindo 48 de 190 fragrâncias/i)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Inspirados' }));
    expect(screen.getByText('Tropical Drink')).toBeTruthy();
    expect(screen.getByText('Dark Water')).toBeTruthy();
    expect(screen.queryByText('Bleu de Chanel Eau de Parfum')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Todos' }));
    await selectAtelierFilter(user, /Filtrar por ocasião/i, 'Inverno');
    await user.click(screen.getByRole('button', { name: /Ver todas/i }));
    expect(screen.getByText('Sauvage Elixir')).toBeTruthy();
  });

  it('supports comparison tray, detail view sibling line navigation, partial sheets, and search by accords', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Ranking de Compatibilidade Olfativa');

    const compareButtons = screen.getAllByRole('button', { name: /^Comparar$/i });
    await user.click(compareButtons[0]);
    await user.click(compareButtons[1]);

    const openCompareBtn = screen.getByRole('button', {
      name: /Abrir comparador com 2 fragrâncias/i,
    });
    await user.click(openCompareBtn);
    expect(screen.getByRole('dialog', { name: /Mesa Comparadora \(2\/3\)/i })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /Mesa Comparadora/i })).toBeNull();

    // Search Malbec Tradicional and inspect sibling line navigation
    const searchInput = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchInput, 'Malbec Tradicional');
    await user.click(screen.getByRole('button', { name: 'Malbec Tradicional' }));
    expect(await screen.findByText('Outros perfumes da linha Malbec')).toBeTruthy();
    expect(screen.getByText('Napoleão Bastos')).toBeTruthy();

    const lineSection = screen.getByRole('region', { name: 'Outros perfumes da linha Malbec' });
    await user.click(within(lineSection).getByRole('button', { name: /Malbec Black/i }));
    expect(await screen.findByRole('heading', { name: 'Malbec Black' })).toBeTruthy();

    // Check honest partial sheet rendering on Chico Bento
    await user.click(screen.getByRole('button', { name: /Voltar ao catálogo/i }));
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
  });

  it('supports educational guide tabs, concentration slider, bottle color inspector and category jump', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Ranking de Compatibilidade Olfativa');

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
    expect(await screen.findByText('Tropical Drink')).toBeTruthy();

    const mobileNav = screen.getByRole('navigation', { name: 'Navegação mobile' });
    await user.click(within(mobileNav).getByRole('button', { name: 'Guia' }));
    expect(await screen.findByText('Fundamentos da Perfumaria')).toBeTruthy();
  });

  it('renders transparent-background perfume bottle photos across catalog, detail, and comparison views with SVG fallback on error', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Ranking de Compatibilidade Olfativa');

    const searchInput = screen.getByLabelText(/Buscar por perfume, linha, marca, país, perfumista ou nota/i);
    await user.type(searchInput, 'Bleu de Chanel');

    const catalogImg = screen.getByAltText(
      'Frasco do perfume Bleu de Chanel Eau de Parfum de Chanel',
    ) as HTMLImageElement;
    expect(catalogImg.getAttribute('src')).toBe('/images/perfumes/bleu-de-chanel-edp.png');

    const compareButtons = screen.getAllByRole('button', { name: /^Comparar$/i });
    await user.click(compareButtons[0]);
    await user.click(
      screen.getByRole('button', { name: /Abrir comparador com 1 fragrâncias/i }),
    );
    const comparisonDialog = screen.getByRole('dialog', { name: /Mesa Comparadora \(1\/3\)/i });
    expect(within(comparisonDialog).getByRole('img')).toBeTruthy();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Bleu de Chanel Eau de Parfum' }));
    const detailImg = (await screen.findByAltText(
      'Frasco do perfume Bleu de Chanel Eau de Parfum de Chanel',
    )) as HTMLImageElement;
    expect(detailImg.getAttribute('src')).toBe('/images/perfumes/bleu-de-chanel-edp.png');

    fireEvent.error(detailImg);
    expect(
      screen.getByRole('img', { name: 'Ilustração do frasco de Bleu de Chanel Eau de Parfum' }),
    ).toBeTruthy();
  });

  it('supports the 6-axis Olfactory Quiz flow with allergy restrictions, explain modal, multi-tier report, and notable figures', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Ranking de Compatibilidade Olfativa');

    await user.click(screen.getByRole('button', { name: 'Fazer Quiz Olfativo' }));
    expect(
      await screen.findByText(/Descubra sua matriz olfativa e os perfumes ideais/i),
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
});
