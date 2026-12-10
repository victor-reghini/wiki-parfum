import type { EducationContent } from '../../domain/entities/Education';

export const EDUCATION_CONTENT: EducationContent = {
  pyramidStages: {
    topo: {
      key: 'topo',
      shortLabel: 'Saída',
      title: 'Notas de Topo (Saída)',
      duration: '5 a 20 minutos',
      volatility: 'Alta volatilidade e moléculas leves',
      description:
        'Formam a primeira impressão logo após a borrifada. Por serem compostos aromáticos pequenos e muito voláteis, evaporam rápido para abrir caminho ao corpo do perfume.',
      molecularBehavior:
        'Evite julgar um perfume apenas nos primeiros 2 minutos na fita olfativa: o álcool ainda está evaporando e apenas o topo se manifesta.',
      examples: ['Bergamota', 'Limão Siciliano', 'Hortelã', 'Notas Marinhas', 'Toranja', 'Pimenta Rosa'],
    },
    coracao: {
      key: 'coracao',
      shortLabel: 'Corpo',
      title: 'Notas de Coração (Corpo)',
      duration: '20 minutos até 4 horas',
      volatility: 'Volatilidade média e assinatura central',
      description:
        'Assumem o protagonismo assim que a saída cítrica acalma. Definem a personalidade principal da fragrância e fazem a ponte entre o frescor inicial e o fundo.',
      molecularBehavior:
        'É nesta etapa que você percebe se o perfume combina de fato com a sua pele e com a temperatura do ambiente.',
      examples: ['Flor de Laranjeira', 'Jasmim Sambac', 'Lavanda', 'Alecrim', 'Íris', 'Coco', 'Gerânio'],
    },
    fundo: {
      key: 'fundo',
      shortLabel: 'Base',
      title: 'Notas de Fundo (Base)',
      duration: '4 horas até 12+ horas',
      volatility: 'Baixa volatilidade e moléculas densas',
      description:
        'Sustentam a longevidade e o rastro residual na pele e nas roupas. São resinas, madeiras, bálsamos e almíscares de alto peso molecular que evaporam devagar.',
      molecularBehavior:
        'Mesmo em perfumes frescos, a presença de madeiras limpas ou almíscar na base é o que impede a fragrância de desaparecer em menos de duas horas.',
      examples: ['Baunilha', 'Almíscar', 'Âmbar', 'Sândalo', 'Cedro', 'Patchouli', 'Fava Tonka', 'Vetiver'],
    },
  },
  concentrations: [
    {
      id: 'eau-fraiche',
      name: 'Eau Fraîche / Body Splash',
      abbr: 'EF',
      oilRange: '1% a 3%',
      fixation: '1h a 2h',
      projection: 'Muito suave, rente à pele',
      solvent: 'Maior proporção de água e álcool leve, sem peso resinoso',
      idealFor: 'Pós-banho, dias acima de 32 graus, academia e reaplicação frequente.',
      barWidth: 16,
      spraysTip: '6 a 10 borrifadas generosas; seguro para reaplicar ao longo do dia.',
    },
    {
      id: 'eau-de-cologne',
      name: 'Eau de Cologne / Deo Colônia',
      abbr: 'EDC',
      oilRange: '3% a 8%',
      fixation: '2h a 5h',
      projection: 'Suave a moderada (45 a 60 min)',
      solvent: 'Álcool de cereais com predominância de cítricos e ervas frescas',
      idealFor: 'Manhãs quentes, rotina casual e ambientes fechados sem invadir o espaço alheio.',
      barWidth: 34,
      spraysTip: '5 a 7 borrifadas; no Brasil, muitas Deo Colônias nacionais chegam a 8% ou 10% de essência.',
    },
    {
      id: 'eau-de-toilette',
      name: 'Eau de Toilette',
      abbr: 'EDT',
      oilRange: '5% a 15%',
      fixation: '4h a 7h',
      projection: 'Moderada a expansiva (1h30)',
      solvent: 'Equilíbrio entre difusão rápida de saída e corpo aromático ou floral',
      idealFor: 'Trabalho, uso diário versátil, primavera e verão.',
      barWidth: 56,
      spraysTip: '4 a 6 borrifadas; costuma projetar mais rápido na primeira hora que um Parfum.',
    },
    {
      id: 'eau-de-parfum',
      name: 'Eau de Parfum',
      abbr: 'EDP',
      oilRange: '15% a 20%',
      fixation: '8h a 11h',
      projection: 'Moderada a marcante (2h a 3h)',
      solvent: 'Maior densidade de coração e base com madeiras, baunilha e resinas',
      idealFor: 'Encontros, eventos, tardes amenas e noites.',
      barWidth: 78,
      spraysTip: '3 a 5 borrifadas em pontos de pulsação; evita excesso em locais climatizados.',
    },
    {
      id: 'parfum-extrait',
      name: 'Parfum / Extrait de Parfum',
      abbr: 'PARFUM',
      oilRange: '20% a 40%',
      fixation: '12h a 16h+',
      projection: 'Densa e envolvente por várias horas',
      solvent: 'Altíssima carga de óleos aromáticos; evaporação lenta e evolução contínua',
      idealFor: 'Climas frios, eventos formais e máxima duração com poucas borrifadas.',
      barWidth: 100,
      spraysTip: '2 a 3 borrifadas bastam; menos álcool significa menor explosão inicial e rastro mais constante.',
    },
  ],
  bottleColors: [
    {
      id: 'cristalino-azul',
      title: 'Cristalino e Azul Claro',
      swatchHex: '#DCEEF5',
      borderHex: '#9EC5D6',
      accentHex: '#4E87A8',
      glassStyle: 'clear',
      family: 'Cítricos, Aquáticos e Limpos',
      semiotics:
        'Comunica leveza, transparência, brisa marinha e sensação imediata de banho tomado. Quase sempre aponta uso diurno e verão.',
      conservationNote:
        'Por deixar a luz passar livremente, guarde frascos transparentes dentro de gavetas ou longe de janelas para evitar oxidação rápida dos cítricos.',
      typicalNotes: ['Bergamota', 'Limão Siciliano', 'Notas Marinhas', 'Almíscar Branco'],
    },
    {
      id: 'verde-botanico',
      title: 'Verde Botânico e Esmeralda',
      swatchHex: '#CBE2D9',
      borderHex: '#8FB8A9',
      accentHex: '#2E6B59',
      glassStyle: 'tinted',
      family: 'Herbais, Aromáticos e Fougère',
      semiotics:
        'Remete a folhas maceradas, floresta úmida, figo, alecrim e vetiver. Transmite frescor natural mais estruturado que um aquático puro.',
      conservationNote:
        'O vidro levemente esverdeado filtra pequena fração da luz, mas ainda pede abrigo do calor de banheiros.',
      typicalNotes: ['Hortelã', 'Figo', 'Vetiver', 'Alecrim', 'Musgo de Carvalho'],
    },
    {
      id: 'rose-pessego',
      title: 'Rosé, Nude e Pêssego',
      swatchHex: '#F2D4D6',
      borderHex: '#D5A2A6',
      accentHex: '#A66168',
      glassStyle: 'clear',
      family: 'Florais, Atalcados e Frutados',
      semiotics:
        'Associa-se a pétalas de rosa, íris, peônia, pera e acordes gourmands delicados. Costuma equilibrar conforto macio com doçura.',
      conservationNote:
        'Fragrâncias rosé com baunilha na fórmula podem adquirir tom dourado mais escuro ao longo dos meses sem perder qualidade.',
      typicalNotes: ['Rosa', 'Íris', 'Pera', 'Pralinê', 'Flor de Laranjeira'],
    },
    {
      id: 'ambar-dourado',
      title: 'Âmbar e Dourado',
      swatchHex: '#E8C99F',
      borderHex: '#C59A63',
      accentHex: '#735935',
      glassStyle: 'clear',
      family: 'Orientais, Baunilha e Resinosos',
      semiotics:
        'Indica presença generosa de baunilha, fava tonka, mel, benjoim e especiarias quentes. Em muitos casos é a cor natural da própria maceração da vanilina.',
      conservationNote:
        'Líquidos âmbar escuros podem manchar camisas brancas se borrifados muito perto do tecido; prefira aplicar na pele hidratada.',
      typicalNotes: ['Baunilha de Madagascar', 'Âmbar', 'Fava Tonka', 'Benjoim', 'Açafrão'],
    },
    {
      id: 'fume-opaco-escuro',
      title: 'Fumê, Azul Noturno e Preto Opaco',
      swatchHex: '#232B30',
      borderHex: '#1F2421',
      accentHex: '#B89B72',
      glassStyle: 'opaque',
      family: 'Noturnos, Intensos e Proteção UV',
      semiotics:
        'Sinaliza densidade, uso noturno ou versões Parfum/Elixir com incenso, madeiras escuras, couro, tabaco ou especiarias intensas.',
      conservationNote:
        'Cumpre papel técnico real: bloqueia raios UV que degradam óleos naturais sensíveis e preserva a estabilidade da fragrância por anos.',
      typicalNotes: ['Olíbano (Incenso)', 'Alcaçuz', 'Patchouli', 'Bétula', 'Tabaco'],
    },
  ],
  fixationFactors: [
    {
      id: 'peso-molecular',
      title: 'Família olfativa pesa tanto quanto concentração',
      summary:
        'Um Eau de Toilette amadeirado ou especiado (como Terre d\'Hermès) frequentemente dura mais na pele do que um Eau de Parfum puramente cítrico.',
    },
    {
      id: 'hidratacao',
      title: 'Pele hidratada retém o óleo essencial',
      summary:
        'Pele seca absorve e evapora o perfume depressa. Aplicar hidratante sem cheiro antes das borrifadas pode ampliar a longevidade em 2 a 3 horas.',
    },
    {
      id: 'temperatura',
      title: 'Calor acelera projeção e reduz duração',
      summary:
        'Temperaturas altas aumentam a taxa de evaporação: o perfume projeta forte no início, mas se esgota mais rápido do que em dias frios.',
    },
    {
      id: 'fadiga-olfativa',
      title: 'Fadiga olfativa não significa que o perfume sumiu',
      summary:
        'Moléculas modernas como ambroxan e madeiras ambaradas (presentes em Baccarat Rouge 540) saturam o olfato de quem usa, enquanto outras pessoas continuam sentindo o rastro.',
    },
  ],
  categoryGuides: [
    {
      id: 'Original',
      title: 'Original (Designer ou Nicho)',
      subtitle: 'Criação autoral da marca de referência',
      description:
        'Formulações originais que inauguram uma assinatura olfativa, com curadoria própria de perfumistas, testes de estabilidade e frascos exclusivos.',
      whenToChoose:
        'Quando você busca a evolução exata da pirâmide original, acabamento refinado nas transições e experiência colecionável.',
    },
    {
      id: 'Similar',
      title: 'Similar (Mesma Proposta)',
      subtitle: 'Perfume próprio na mesma família ou ocasião',
      description:
        'Fragrâncias de marcas autorais (como O Boticário, Natura ou casas árabes como Armaf e Lattafa) que compartilham acordes ou estilo, mantendo identidade própria.',
      whenToChoose:
        'Quando você quer resolver a mesma ocasião (ex.: trabalho no calor ou noite fria) sem depender de uma cópia literal.',
    },
    {
      id: 'Inspirado',
      title: 'Inspirado (Contratipo)',
      subtitle: 'Releitura direta focada em custo-benefício',
      description:
        'Produzidos por casas especializadas (como In The Box, Nuancielo e Thera) em frascos padronizados para aproximar o cheiro de importados famosos por uma fração do preço.',
      whenToChoose:
        'Para uso diário intenso sem economizar borrifadas ou para testar se você gosta de um perfil olfativo antes de investir no frasco original.',
    },
  ],
};
