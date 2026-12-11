# Arquitetura do Fitilho

O Fitilho combina uma estante pessoal que pode ser usada offline com clubes de leitura sincronizados. A interface e a API ficam na mesma origem em produção.

```mermaid
flowchart LR
  Browser[React + Vite + PWA] -->|arquivos estáticos| Assets[Workers Static Assets]
  Browser -->|/api/*| API[Worker + Hono]
  API --> DB[(Cloudflare D1 / SQLite)]
  API --> Google[Google OAuth]
  API --> Search[Open Library e BrasilAPI]
  Browser --> Local[(localStorage)]
```

`public/sw.js` armazena recursos da interface para uso offline. A API exige conexão. O build Vite gera `dist/`, servido pelos assets do Worker; as rotas `/api/*` são encaminhadas ao código Hono. Em desenvolvimento, o Docker usa nginx como proxy para manter navegador e API na mesma origem.

## Autenticação

```mermaid
sequenceDiagram
  participant P as Pessoa
  participant F as Fitilho
  participant G as Google
  participant D as D1
  P->>F: Entrar como convidado ou com Google
  alt Google
    F->>G: Autorizar com state temporário
    G-->>F: Callback com código e state
    F->>G: Trocar código e obter perfil
  end
  F->>D: Criar ou localizar usuário e registrar sessão
  F-->>P: Cookie de sessão HttpOnly e SameSite=Lax
```

Em HTTPS, o cookie também usa `Secure`. O token da sessão é aleatório e seu hash é persistido no D1. O cookie temporário de OAuth protege o retorno com `state`. Sair encerra a sessão, sem apagar a conta. O login Google exige credenciais e callback configurados; o modo convidado independe deles. A mesma origem evita problemas de cookies entre sites, inclusive em navegadores móveis.

## Estante e sincronização

```mermaid
flowchart TD
  Edit[Alterar livro ou nota] --> Local[Salvar no localStorage e marcar pendente]
  Local --> Online{Sessão e conexão?}
  Online -->|Não| Wait[Aguardar conexão ou sessão]
  Online -->|Sim| Sync[Enviar alterações ao Worker]
  Sync --> D1[(D1)]
  D1 --> Merge[Buscar estante e reconciliar dados locais e remotos]
  Merge --> Local
```

Livros e notas permanecem no navegador. A sincronização mantém o identificador remoto e o proprietário, envia alterações pendentes e reconcilia as duas estantes após recuperar a sessão ou a conexão. Exclusões pendentes de notas são reenviadas; no servidor, a nota é marcada como excluída e deixa de aparecer nas consultas. Falhas preservam os dados locais e são informadas na interface. Uma sessão de convidado perdida pode impedir a recuperação da conta online. Armazenamento local apagado sem cópia pode ser perdido.

## Clubes e busca

```mermaid
flowchart LR
  Member[Membro e página atual] --> API[API do clube]
  API --> Wall[Mural: notas até a página do leitor]
  API --> Votes[Sugestões e votos]
  API --> Milestone[Marco de página e data]
  API --> Search[Busca de livros]
  Search --> Limit[Limite por cliente no D1]
  Limit --> Providers[Open Library e BrasilAPI]
```

A API verifica pertencimento ao clube e usa o progresso individual para separar notas liberadas das bloqueadas. Os membros podem sugerir e votar em livros e acompanhar um marco de leitura. A busca consulta provedores externos e usa limite de requisições no Worker; os resultados dependem da disponibilidade dos provedores.

## Dados

As migrations `worker/migrations/0001` a `0006` definem:

- `users` e `sessions`: identidade e sessões.
- `books` e `solo_readings`: catálogo e progresso pessoal.
- `clubs`, `club_members` e `club_milestones`: clubes, participantes e metas.
- `reading_notes` e `note_reactions`: notas, citações, exclusão lógica e reações.
- `book_candidates` e `candidate_votes`: sugestões e votação.
- `search_rate_limits`: contagem para limitar buscas.
- `billing_entitlements` e `webhook_events`: estrutura para cobrança futura; o recurso fica desligado por padrão.

As migrations posteriores à inicial adicionam limites de busca, avaliações e candidatos, notas em meia estrela, marcos e o indicador de citação.

## Diretórios

- `src/ui/`: telas, componentes, experiência de leitura e sincronização da estante.
- `src/engine/`: regras de domínio, cliente HTTP, busca, armazenamento e compartilhamento.
- `src/shared/`: tipos, constantes e utilitários compartilhados.
- `worker/src/`: API Hono, autenticação e acesso ao banco.
- `worker/migrations/`: evolução do esquema D1.
- `public/`: service worker, manifesto, ícones e cabeçalhos dos arquivos estáticos.

## Escolhas e limites

Workers Static Assets e API na mesma origem simplificam cookies e publicação. D1 oferece SQLite integrado à infraestrutura da Cloudflare, mas exige migrations e cuidados com dados reais. O modelo local primeiro permite leitura sem rede, com reconciliação posterior; ele não substitui cópias de segurança nem garante recuperação de uma sessão de convidado perdida.
