# Wiki Parfum

Enciclopédia visual, catálogo interativo e curadoria de perfumaria voltada para o mercado brasileiro. O projeto reúne **10.681 fragrâncias** de **741 marcas** entre perfumes nacionais, importados, árabes e casas de contratipos/inspirados.

**Produção:** https://wikiparfum.cloud

---

## Proposta

O **Wiki Parfum** nasceu para ajudar quem busca ou compara perfumes no Brasil a tomar decisões melhores antes de comprar, unindo:

- Descoberta por **acordes, notas da pirâmide olfativa, público** (masculino, feminino, compartilhável, infantil), **concentração**, **ocasião** e **faixa de preço**.
- Comparação direta entre **originais, similares e contratipos/inspirados** em uma única base brasileira.
- **Faixas de preço padronizadas** (`$` até R$ 100, `$$` R$ 101 a R$ 300, `$$$` R$ 301 a R$ 800, `$$$$` R$ 801 a R$ 1.200, `$$$$$` acima de R$ 1.200), com consulta à referência em reais ao passar o mouse ou clicar.
- **Guia de compra** com links de afiliado da Amazon Brasil (`tag=wikiparfum-20`) e links diretos para lojas oficiais quando mais vantajoso ou exclusivo.
- **Reconhecimento visual de frascos por foto** usando IA (Gemini Vision + busca por similaridade de imagem com DINOv2 via Firebase Cloud Functions), que identifica o perfume mesmo sem texto legível no frasco.

---

## Principais Funcionalidades

- **Catálogo interativo:** busca priorizada (`nome > marca > linha/coleção > notas e acordes > demais campos`), sliders de acordes, filtro por notas (ordenado por maior número de notas em comum), filtro por público, marca, linha, origem, concentração, ocasião e faixa de preço.
- **Ficha olfativa completa (`/perfume/<id>`):** KPIs de concentração, fixação, projeção e preço em reais; pirâmide olfativa e ocasiões clicáveis para filtrar o catálogo; acordes principais; avaliação (`Não gostei`, `Gostei`, `Amei`); favoritos; comparador e bloco "Onde comprar".
- **Identificador de Perfume por Foto:** envia a imagem redimensionada no navegador (`1280px`) para uma Cloud Function v2 com Gemini Vision (`gemini-3.6-flash` com fallback para `gemini-3.5-flash-lite`), lê o rótulo e localiza o frasco na foto; em seguida compara o recorte do frasco com as imagens de todos os frascos cadastrados (embeddings DINOv2) e, quando o rótulo não é conclusivo, pede ao Gemini que confira a foto lado a lado com os frascos mais parecidos. O resultado combina rótulo e formato do frasco, e aplica cota diária por usuário no Firestore (10/dia; ilimitado para admins).
- **Quiz Olfativo (`/quiz`):** questionário em 6 eixos com restrições de alergia, relatório personalizado e persistência do último resultado.
- **Mesa Comparadora (`/comparar`):** comparação lado a lado de até 3 fragrâncias.
- **Favoritos e Recomendações (`/favoritos`):** salvos em `localStorage` para visitantes e sincronizados na nuvem para usuários autenticados.
- **Guia da Perfumaria (`/guia`):** conteúdo educativo sobre concentrações, pirâmide olfativa, fixação e cores de frascos.
- **Painel Administrativo (`/admin`):** gestão de usuários/admins, criação/edição/exclusão de perfumes e cadastro de links de compra personalizados.
- **SEO estático e sitemaps:** geração automática de **601 páginas HTML estáticas** (`/explorar/`, 400 `/parecidos-com/<id>/`, 50 `/notas/<nota>/`, 150 `/marcas/<marca>/`) e sitemaps XML divididos com **11.286 URLs**.

---

## Tecnologias Utilizadas

### Frontend
- **React 19** + **TypeScript 5.7**
- **Vite 6** (com inlining do CSS de entrada no build de produção)
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Firebase Web SDK 13** (Auth, Firestore, Storage, Functions)

### Backend e Infraestrutura
- **Firebase Cloud Functions v2** (Node.js 22, TypeScript, `southamerica-east1`)
- **Gemini REST API** (`gemini-3.6-flash` + fallback `gemini-3.5-flash-lite`)
- **Firebase Secret Manager** (`GEMINI_API_KEY`)
- **Cloud Firestore** (perfis, admins, favoritos, avaliações, cotas diárias de leitura de foto)
- **Firebase Storage** (catálogo consolidado e imagens dos frascos)
- **Netlify** (hospedagem estática, SPA fallback e headers de cache)

### Testes e Tooling
- **Vitest 3** + **Testing Library** + **jsdom**
- **tsx** (execução dos scripts de manutenção e geração de SEO)
- **sharp** (processamento de imagens em scripts utilitários)

---

## Arquitetura do Projeto

O frontend segue uma organização inspirada em **Clean Architecture**, separando regras de negócio da infraestrutura e da interface:

```text
wiki-parfum/
├── functions/                  # Firebase Cloud Functions v2 (Node 22)
│   ├── src/index.ts            # Callables identifyPerfumeByPhoto (Gemini + busca visual + cota) e refreshBottleEmbedding
│   ├── src/vision/             # Embeddings DINOv2 dos frascos, índice visual e verificação lado a lado
│   ├── scripts/fetch-vision-model.mjs  # Baixa o modelo de visão para functions/models no build
│   └── package.json
├── public/                     # Assets estáticos, robots.txt, manifest e og-image.jpg
├── scripts/                    # Automação de catálogo, migração Firebase e SEO
│   ├── generate-seo-pages.ts   # Gera dist/seo.css, 601 páginas HTML e sitemaps XML
│   ├── sync-catalog-similares.ts
│   ├── deduplicate-catalog.ts
│   ├── migrate-to-firebase.ts
│   ├── set-admin.ts
│   └── build-bottle-embeddings.ts # Gera o índice visual dos frascos (busca por foto sem texto)
├── src/
│   ├── application/
│   │   └── useCases/           # Casos de uso (ex.: sincronização de dados do usuário)
│   ├── domain/
│   │   ├── entities/           # Tipos centrais (Perfume, Quiz, Rating, UserAccount)
│   │   ├── repositories/       # Contratos/interfaces (gateways e repositórios)
│   │   └── services/           # Regras puras (filtros, preços, links de compra, matcher de foto, quiz, similares)
│   ├── infrastructure/
│   │   ├── data/               # Catálogo JSON local (nacional/ e internacional/)
│   │   ├── di/                 # Container de injeção de dependência (static vs firebase)
│   │   ├── firebase/           # Cliente Firebase, Auth, Firestore, Functions e Admin repo
│   │   ├── media/              # Compressão/redimensionamento client-side de fotos
│   │   ├── navigation/         # Roteamento com URLs limpas e fallback para query string
│   │   ├── repositories/       # Implementações de repositório do catálogo
│   │   ├── seo/                # Metadados dinâmicos e JSON-LD na SPA
│   │   └── storage/            # Adaptadores locais (localStorage e noop)
│   ├── presentation/
│   │   ├── components/         # Componentes por módulo (catalog, detail, compare, quiz, guide, auth, favorites, admin, layout, common, icons)
│   │   └── hooks/              # Hooks de catálogo, favoritos, comparação, avaliações e conta
│   ├── App.tsx                 # Orquestração de rotas, modais, estado global e SEO dinâmico
│   └── main.tsx
├── firebase.json               # Configuração Firestore, Storage, Functions e Hosting
├── firestore.rules             # Regras de segurança do Firestore
├── storage.rules               # Regras de segurança do Storage
├── netlify.toml                # Build, redirects SPA e headers de cache no Netlify
└── vite.config.ts
```

### Estratégia de SEO e Rotas
- Rotas amigáveis na SPA: `/`, `/perfume/<id>`, `/quiz`, `/guia`, `/comparar`, `/favoritos` e `/admin` (com compatibilidade retroativa para `?perfume=`, `?pagina=`, `?marca=` e `?linha=`).
- No `npm run build`, após o `vite build`, o script `scripts/generate-seo-pages.ts` gera páginas HTML puras em `dist/` (`/explorar/`, `/parecidos-com/`, `/notas/` e `/marcas/`) e os arquivos `sitemap*.xml`. No Netlify, os arquivos estáticos em `dist/` têm prioridade automática sobre o fallback SPA (`/* -> /index.html`).

---

## Pré-requisitos

- **Node.js 22** (mesma versão do `netlify.toml` e de `functions/package.json`)
- **npm**
- **Conta Firebase** (opcional para rodar em modo `static`; necessária para Auth, sincronização em nuvem, Admin e identificação por foto)
- **Chave da Gemini API** do Google AI Studio (opcional; necessária apenas para a Cloud Function `identifyPerfumeByPhoto`)

---

## Configuração

1. **Instale as dependências do frontend e das Cloud Functions:**
   ```bash
   npm install
   npm --prefix functions install
   ```

2. **Crie o arquivo `.env.local` na raiz a partir do exemplo:**
   ```bash
   cp .env.example .env.local
   ```

3. **Preencha as variáveis conforme o modo desejado:**

   | Variável | Descrição |
   | --- | --- |
   | `VITE_DATA_SOURCE` | `static` (usa catálogo JSON local, sem precisar de Firebase) ou `firebase` (Storage + Firestore). |
   | `VITE_FIREBASE_API_KEY` | Chave pública do app Web no Firebase Console. |
   | `VITE_FIREBASE_AUTH_DOMAIN` | Domínio de autenticação Firebase. |
   | `VITE_FIREBASE_PROJECT_ID` | ID do projeto Firebase (ex.: `wiki-parfum-br`). |
   | `VITE_FIREBASE_STORAGE_BUCKET` | Bucket do Firebase Storage. |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | Sender ID do projeto Firebase. |
   | `VITE_FIREBASE_APP_ID` | App ID Web do Firebase. |
   | `VITE_FIREBASE_CATALOG_PATH` | Caminho do JSON consolidado no Storage (padrão: `catalog/perfumes.v1.json`). |
   | `VITE_FIREBASE_FUNCTIONS_REGION` | Região das Cloud Functions v2 (padrão: `southamerica-east1`). |
   | `VITE_AMAZON_ASSOCIATE_TAG` | Tag de associado Amazon Brasil (padrão: `wikiparfum-20`). |
   | `FIREBASE_STORAGE_BUCKET` | Uso local apenas em scripts administrativos (não cadastrar no Netlify). |
   | `GOOGLE_APPLICATION_CREDENTIALS` | Caminho local da chave privada JSON de service account para scripts admin (não commitar nem cadastrar no Netlify). |

> **Segurança:** nunca faça commit de `.env.local`, `service-account.json`, tokens ou chaves de API.

### Configurando a identificação por foto (Firebase Secret Manager)
Para publicar e usar a função `identifyPerfumeByPhoto`, salve sua chave do Google AI Studio no Secret Manager do Firebase:
```bash
npx -y firebase-tools@latest functions:secrets:set GEMINI_API_KEY --project wiki-parfum-br
```

### Índice visual dos frascos (busca por foto sem texto)
A busca por foto compara a imagem enviada com as fotos dos frascos cadastrados usando embeddings do modelo **DINOv2-small** (ONNX quantizado, ~24 MB, executado dentro da Cloud Function com `@huggingface/transformers`). O índice fica no Storage, fora do acesso público (`vision/bottle-embeddings.v1.json` + `.bin`, ~4 MB para ~10,7 mil frascos).

```bash
npm --prefix functions install           # o script reutiliza o pré-processamento das functions
npm run vision:build-index -- --dry-run  # gera em .vision-index/ sem enviar (≈ 10 min)
npm run vision:build-index               # gera e envia ao Storage (requer GOOGLE_APPLICATION_CREDENTIALS)
```

- Rode o script novamente após importações em lote de perfumes/imagens. Imagens trocadas pelo painel `/admin` são reindexadas automaticamente pela função `refreshBottleEmbedding` (coleção `bottleEmbeddings` no Firestore).
- Sem o índice, a identificação continua funcionando apenas pelo rótulo.
- Se trocar o modelo ou o pré-processamento em `functions/src/vision/bottleEmbedder.ts`, gere o índice inteiro de novo.

---

## Como Rodar o Projeto

### Desenvolvimento local
```bash
npm run dev
```
O servidor Vite sobe por padrão em `http://localhost:5173`.

> Para testar sem configurar Firebase, basta manter `VITE_DATA_SOURCE=static` no `.env.local`. Nesse modo, o catálogo funciona localmente, enquanto autenticação na nuvem, painel admin remoto e identificação por foto ficam desativados.

### Checagem de tipos e testes
```bash
# TypeScript
npm run typecheck

# Suíte de testes completa (executa em série com 6 GB de heap devido ao tamanho do catálogo)
npm test

# Teste específico (exemplo)
NODE_OPTIONS=--max-old-space-size=6144 npx vitest run src/infrastructure/navigation/urlNavigation.test.ts
```

### Build de produção e SEO estático
```bash
# Executa tsc -b, vite build e scripts/generate-seo-pages.ts
npm run build

# Gera apenas as páginas SEO e sitemaps (exige dist/ já gerado)
npm run seo:generate

# Visualiza o build local
npm run preview
```

---

## Scripts de Manutenção e Deploy

| Comando | O que faz |
| --- | --- |
| `npm run catalog:sync-similares` | Recalcula e sincroniza recomendações de similares/inspirados nos JSONs do catálogo. |
| `npm run catalog:dedupe` | Remove duplicatas no catálogo local. |
| `npm run firebase:migrate:dry` | Simula o envio do catálogo local para o Firebase Storage/Firestore. |
| `npm run firebase:migrate` | Executa a migração do catálogo para o Firebase. |
| `npm run firebase:set-admin` | Concede permissão de administrador via Firebase Admin SDK. |
| `npm run vision:build-index` | Gera e envia o índice visual dos frascos usado pela busca por foto (`--dry-run` só gera localmente). |
| `npm run functions:build` | Compila as Cloud Functions em `functions/lib`. |
| `npm run functions:deploy` | Faz deploy das Cloud Functions v2 para `wiki-parfum-br` via `npx -y firebase-tools@latest`. |

### Deploy
- **Frontend (Netlify):** configurado em `netlify.toml`, usando `npm run build` e publicando `dist/`. Cadastre as variáveis `VITE_*` nas configurações do site no Netlify.
- **Cloud Functions (Firebase):** execute `npm run functions:build && npm run functions:deploy`.
- **Google Search Console:** após publicar no Netlify, envie `https://wikiparfum.cloud/sitemap.xml` para indexar o diretório, as páginas de similares, notas, marcas e as fichas `/perfume/<id>`.
