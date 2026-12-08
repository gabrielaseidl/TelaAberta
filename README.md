# Tela Aberta

Plataforma web de democratização do acesso à cultura, com foco na divulgação de **sessões gratuitas de cinema e atividades culturais**.

Projeto acadêmico da disciplina de **Desenvolvimento Web** (Ciência da Computação), A2.

**Acesse online:** [https://telaaberta.onrender.com](https://telaaberta.onrender.com)
*(hospedagem gratuita: depois de 15 minutos sem acesso, o primeiro carregamento pode levar cerca de 1 minuto)*

---

## Sumário

1. [Objetivo e justificativa social](#1-objetivo-e-justificativa-social)
2. [Funcionalidades](#2-funcionalidades)
3. [Tecnologias](#3-tecnologias)
4. [Arquitetura](#4-arquitetura)
5. [Banco de dados](#5-banco-de-dados)
6. [API REST: endpoints](#6-api-rest-endpoints)
7. [Códigos de status HTTP](#7-códigos-de-status-http)
8. [Autenticação e autorização](#8-autenticação-e-autorização)
9. [HTTPS](#9-https)
10. [Segurança e validação](#10-segurança-e-validação)
11. [Como instalar e executar](#11-como-instalar-e-executar)
12. [Testes realizados](#12-testes-realizados)
13. [Estrutura de pastas](#13-estrutura-de-pastas)

---

## 1. Objetivo e justificativa social

Muitas atividades culturais gratuitas (sessões de cineclube, oficinas, clubes de leitura, teatro de rua, apresentações musicais) acontecem nas cidades, universidades e comunidades, mas não chegam ao conhecimento da população.

O Tela Aberta enfrenta três problemas:

- **Falta de divulgação:** as pessoas não sabem onde encontrar programação cultural gratuita.
- **Acesso limitado à cultura:** nem todos podem pagar por atividades culturais.
- **Dificuldade de organização:** coletivos e pequenas instituições precisam de um meio acessível para divulgar eventos e controlar inscrições.

A plataforma permite que o público **descubra eventos e se inscreva**, e que organizadores **publiquem eventos, controlem as vagas e acompanhem os inscritos**.

## 2. Funcionalidades

| Perfil | O que pode fazer |
|---|---|
| **Visitante** | Ver a programação e os detalhes de cada evento |
| **Participante** (`usuario`) | Criar conta, entrar e sair, inscrever-se e cancelar inscrições, ver "Minhas inscrições" com o histórico |
| **Organizador** (`organizador`) | Tudo o que o participante faz, mais criar, editar, cancelar e excluir os **próprios** eventos, ver a lista de inscritos e **buscar o filme no catálogo do TMDB** para usar o pôster na sessão |
| **Administrador** (`admin`) | Moderar **todos** os eventos, gerenciar categorias e listar usuários |

Regras de negócio das inscrições:

- não é possível se inscrever duas vezes no mesmo evento;
- a quantidade de inscrições nunca ultrapassa a capacidade do evento;
- não é possível se inscrever em eventos cancelados, encerrados ou que já aconteceram;
- cancelar uma inscrição preserva o histórico (*soft delete*), e a pessoa pode se inscrever novamente.

## 3. Tecnologias

| Camada | Tecnologia | Motivo da escolha |
|---|---|---|
| Frontend | HTML semântico, CSS e JavaScript puro | Atende diretamente aos requisitos (fetch, DOM), sem etapa de build |
| Backend | Node.js + Express 5 | JavaScript nos dois lados; erros em funções `async` chegam sozinhos ao middleware de erros |
| Banco | PostgreSQL (hospedado no [Neon](https://neon.com)) | Relacional, com integridade referencial; o mesmo banco funciona em qualquer computador |
| Acesso ao banco | `pg` (node-postgres), com SQL escrito à mão | Consultas parametrizadas e transações explícitas, fáceis de explicar |
| Senhas | `bcryptjs` | Hash com salt; versão em JavaScript puro (não precisa compilar no Windows) |
| Sessão | `jsonwebtoken` + `cookie-parser` | JWT assinado, guardado em cookie `httpOnly` |
| Configuração | `dotenv` | Segredos ficam no `.env`, fora do Git |
| HTTPS | módulo `https` do Node + certificado gerado com `openssl` | Cumpre o requisito de HTTPS com certificado local |
| API externa | [TMDB](https://www.themoviedb.org) (The Movie Database), via `fetch` nativo do Node | Pôsteres e sinopses dos filmes exibidos nas sessões de cinema |

## 4. Arquitetura

```
Navegador (HTML + CSS + JS)
      │  HTTPS (fetch, com o cookie do login)
      ▼
Servidor Node.js + Express
  ├── arquivos estáticos do frontend  (/, /evento.html, /painel.html, ...)
  └── API REST em /api/...
        ├── routes/       → URL + método HTTP → qual função chamar
        ├── middlewares/  → autenticação (401), perfil (403), tratamento de erros
        └── controllers/  → validação, regras de negócio, SQL
      │  SQL parametrizado (biblioteca pg)
      ▼
PostgreSQL (Neon)

Servidor Express ──(HTTPS + token no cabeçalho)──► API do TMDB   (só na busca de filmes)
```

**Integração com API externa (TMDB).** Na criação de uma sessão de cinema, o painel chama `GET /api/filmes/busca?q=...` no **nosso** backend, que consulta o TMDB e devolve só o necessário (título, ano, sinopse e endereço do pôster). O token do TMDB fica no `.env` do servidor e nunca chega ao navegador. Se ficasse no JavaScript da página, qualquer pessoa poderia copiá-lo. O endereço do pôster escolhido é salvo na coluna `imagem_url` do evento, e a home mostra a programação como uma grade de pôsteres. Eventos sem pôster (oficinas, teatro, música) usam uma capa tipográfica com a data.

O mesmo servidor entrega o frontend e a API, então os dois ficam no **mesmo domínio**. Por isso não há problemas de CORS, e o cookie de autenticação é enviado automaticamente pelo navegador.

**Como o frontend consome a API.** Todas as páginas usam a função `api()` de `frontend/js/comum.js`, que faz o `fetch`, converte o JSON e devolve `{ ok, status, dados }`. Cada página decide o que mostrar: em caso de sucesso, atualiza o DOM; em caso de erro, mostra a mensagem que a API devolveu (inclusive a lista de campos inválidos). O DOM é montado com `createElement` e `textContent`, nunca com `innerHTML`, o que impede XSS.

## 5. Banco de dados

Script de criação: [`backend/db/schema.sql`](backend/db/schema.sql). Dados de exemplo: [`backend/db/reset.js`](backend/db/reset.js) (categorias, usuários com senha em hash e eventos).

```
usuarios (1) ──< eventos (N)        um organizador cria vários eventos
categorias (1) ──< eventos (N)      uma categoria agrupa vários eventos
usuarios (N) >──< eventos (N)       através de inscricoes
```

| Tabela | Colunas principais | Restrições |
|---|---|---|
| `usuarios` | id, nome, email, senha_hash, perfil, ativo, criado_em | `email` UNIQUE; `perfil` CHECK (`usuario`, `organizador`, `admin`) |
| `categorias` | id, nome | `nome` UNIQUE |
| `eventos` | id, organizador_id, categoria_id, titulo, descricao, data_hora, local_nome, endereco, cidade, capacidade, acessibilidade, imagem_url, status, criado_em | FKs com `ON DELETE RESTRICT`; `capacidade > 0`; `status` CHECK (`publicado`, `cancelado`, `encerrado`) |
| `inscricoes` | id, usuario_id, evento_id, status, criado_em | FKs com `ON DELETE CASCADE`; **UNIQUE (usuario_id, evento_id)**; `status` CHECK (`ativa`, `cancelada`) |

Decisões importantes:

- **Vagas disponíveis são calculadas** (`capacidade - inscrições ativas`) em vez de guardadas, para nunca ficarem dessincronizadas.
- **Integridade garantida pelo banco:** o `UNIQUE` impede inscrição duplicada e email repetido; o `ON DELETE RESTRICT` impede excluir uma categoria que tem eventos. A API traduz essas violações em respostas `409`.
- **Datas em `TIMESTAMPTZ`:** o banco guarda em UTC, e a API exige data com fuso (ISO 8601).

## 6. API REST: endpoints

Todas as rotas começam com `/api`. Os corpos de requisição e resposta são JSON.

### Autenticação

| Método | Rota | Acesso | Respostas |
|---|---|---|---|
| POST | `/api/auth/cadastro` | público | 201, 400, 409 |
| POST | `/api/auth/login` | público | 200, 400, 401, 403 |
| POST | `/api/auth/logout` | público | 204 |
| GET | `/api/auth/me` | logado | 200, 401 |

### Eventos

| Método | Rota | Acesso | Respostas |
|---|---|---|---|
| GET | `/api/eventos?busca=&categoria=&cidade=&data=` | público | 200, 400 |
| GET | `/api/eventos/:id` | público | 200, 400, 404 |
| POST | `/api/eventos` | organizador, admin | 201, 400, 401, 403 |
| PUT | `/api/eventos/:id` | dono, admin | 200, 400, 401, 403, 404, 409 |
| PATCH | `/api/eventos/:id/status` | dono, admin | 200, 400, 401, 403, 404, 409 |
| DELETE | `/api/eventos/:id` | dono, admin | 204, 401, 403, 404, 409 |

### Inscrições

| Método | Rota | Acesso | Respostas |
|---|---|---|---|
| POST | `/api/eventos/:id/inscricoes` | logado | 201, 401, 404, 409 |
| DELETE | `/api/eventos/:id/inscricoes` | logado | 204, 401, 404 |
| GET | `/api/eventos/:id/inscritos` | dono, admin | 200, 401, 403, 404 |
| GET | `/api/me/inscricoes` | logado | 200, 401 |
| GET | `/api/me/eventos` | organizador, admin | 200, 401, 403 |

### Categorias e administração

| Método | Rota | Acesso | Respostas |
|---|---|---|---|
| GET | `/api/categorias` | público | 200 |
| POST | `/api/categorias` | admin | 201, 400, 401, 403, 409 |
| PUT | `/api/categorias/:id` | admin | 200, 400, 401, 403, 404, 409 |
| DELETE | `/api/categorias/:id` | admin | 204, 401, 403, 404, 409 |
| GET | `/api/admin/usuarios` | admin | 200, 401, 403 |
| GET | `/api/filmes/busca?q=` | organizador, admin | 200, 400, 401, 403, 502, 503 |
| GET | `/api/saude` | público | 200, 500 |

### Exemplos

**Criar evento (organizador logado):**

```http
POST /api/eventos
Content-Type: application/json
Cookie: token=eyJhbGciOi...

{
  "titulo": "Cineclube: Clássicos do Cinema Novo",
  "descricao": "Exibição gratuita seguida de roda de conversa.",
  "data_hora": "2026-12-20T19:00:00-03:00",
  "local_nome": "Biblioteca Municipal",
  "endereco": "Rua das Flores, 120",
  "cidade": "São Paulo",
  "capacidade": 80,
  "categoria_id": 1,
  "acessibilidade": "Acesso para cadeirantes"
}
```

```http
HTTP/1.1 201 Created

{ "id": 8, "titulo": "Cineclube: Clássicos do Cinema Novo", "status": "publicado",
  "categoria": "Cinema", "organizador": "Cineclube Universitário",
  "vagas_disponiveis": 80, ... }
```

**Dados inválidos:**

```http
HTTP/1.1 400 Bad Request

{ "erro": "Dados inválidos",
  "detalhes": ["titulo deve ter entre 3 e 150 caracteres", "capacidade deve ser um número inteiro entre 1 e 10000"] }
```

**Evento lotado:**

```http
POST /api/eventos/2/inscricoes

HTTP/1.1 409 Conflict
{ "erro": "Evento esgotado: não há vagas disponíveis" }
```

## 7. Códigos de status HTTP

| Código | Quando a API usa |
|---|---|
| **200 OK** | Leitura ou atualização bem-sucedida (GET, PUT, PATCH, login) |
| **201 Created** | Recurso criado (cadastro, evento, categoria, inscrição) |
| **204 No Content** | Sucesso sem corpo (logout, exclusão, cancelamento de inscrição) |
| **400 Bad Request** | Dados inválidos, id malformado, JSON quebrado |
| **401 Unauthorized** | Sem login, token inválido ou expirado, email ou senha incorretos |
| **403 Forbidden** | Logado, mas sem permissão (perfil errado ou evento de outra pessoa) |
| **404 Not Found** | Recurso ou rota da API inexistente |
| **409 Conflict** | Conflito com o estado atual (email já cadastrado, inscrição duplicada, evento lotado ou encerrado, categoria em uso, excluir evento com inscritos) |
| **500 Internal Server Error** | Erro inesperado: registrado no terminal e respondido com mensagem genérica |
| **502 Bad Gateway** | O nosso servidor está bem, mas a API externa (TMDB) falhou, recusou o token ou demorou mais de 5 segundos |
| **503 Service Unavailable** | Busca de filmes indisponível porque o `TMDB_TOKEN` não está configurado |

Todos os erros passam por um **middleware central** (`backend/src/middlewares/erros.js`) e têm o mesmo formato: `{ "erro": "...", "detalhes": [...] }`.

## 8. Autenticação e autorização

**Fluxo do login:**

1. O cliente envia email e senha (`POST /api/auth/login`).
2. O servidor busca o usuário e compara a senha com o hash usando `bcrypt.compare`.
3. Se a senha confere, o servidor gera um **JWT** com `{ id, perfil }`, assinado com o `JWT_SECRET` e válido por 2 horas.
4. O token é enviado em um **cookie** com as opções `httpOnly`, `secure` e `sameSite=lax`.
5. O navegador envia o cookie automaticamente em todas as requisições seguintes.
6. O middleware `autenticar` verifica a assinatura e a validade do token. Sem token, ou com token inválido, a resposta é **401**.
7. O middleware `autorizar(...perfis)` confere o perfil. Perfil errado gera **403**.
8. A **propriedade** (um organizador só altera os próprios eventos) é verificada no controller, porque depende de consultar o banco.

Outros cuidados:

- O dono de um evento novo vem do token (`req.usuario.id`), nunca do corpo da requisição.
- Ninguém consegue se cadastrar como `admin` pela API.
- O login responde com a mesma mensagem para "email não existe" e "senha errada", para não revelar quais emails estão cadastrados.

![Cookie do token com HttpOnly e Secure](docs/cookie-seguro.png)

## 9. HTTPS

A aplicação roda em **HTTPS com certificado local autoassinado**, gerado com o `openssl`.

- Com `HTTPS=true` no `.env`, o `server.js` cria o servidor com `https.createServer({ key, cert }, app)`.
- Com o HTTPS ligado, o cookie de login recebe a flag **`Secure`** e só trafega por conexão criptografada.
- A chave privada fica em `backend/certs/`, que está no `.gitignore` e **nunca vai para o GitHub**.

**Como o HTTPS protege a comunicação:** o certificado contém a chave pública do servidor. No *handshake* TLS, navegador e servidor usam essa chave para combinar uma chave de sessão. A partir daí, todo o tráfego é criptografado, inclusive a senha digitada no login e o cookie com o JWT. Como o certificado é autoassinado, o navegador avisa que não reconhece o emissor, mas a criptografia é a mesma. Em produção, o certificado seria assinado por uma autoridade certificadora (como a Let's Encrypt).

### Deploy público com HTTPS

A aplicação também está publicada no **Render**: [https://telaaberta.onrender.com](https://telaaberta.onrender.com). Lá, o certificado TLS é emitido e renovado pela própria plataforma. O proxy do Render recebe a conexão HTTPS e repassa para o Express, e quem acessa por `http://` é redirecionado para `https://`. Por isso o `app.js` tem `app.set('trust proxy', 1)`, e no deploy as variáveis são `NODE_ENV=production` (o cookie exige HTTPS), `DATABASE_URL`, `JWT_SECRET` e `TMDB_TOKEN`, sem `HTTPS` e sem `PORT` (o Render define a porta). Cada `git push` na branch `main` gera um novo deploy automaticamente.

## 10. Segurança e validação

| Risco | Proteção |
|---|---|
| Senhas vazadas | Hash com bcrypt (custo 10, salt por usuário) |
| SQL Injection | Todas as consultas são parametrizadas (`$1`, `$2`...) |
| XSS | Frontend usa `textContent`; cookie `httpOnly` |
| Roubo do token em rede | HTTPS + cookie `Secure` |
| CSRF | Cookie `sameSite=lax` |
| Acesso indevido | Validação de login (401), perfil (403) e propriedade (403) **no backend** |
| Duas pessoas na última vaga | Transação com `SELECT ... FOR UPDATE` na inscrição |
| Segredos no GitHub | `.env` e `certs/` no `.gitignore`; `.envExemplo` só com valores de exemplo |
| Dados inválidos | Validação no servidor (os formulários usam `novalidate` justamente para demonstrar isso) |
| Admin com senha conhecida | A senha do admin vem da variável `SENHA_ADMIN` |

## 11. Como instalar e executar

### Pré-requisitos

- [Node.js](https://nodejs.org) 20 ou superior
- Git e Git Bash (no Windows)
- Um banco PostgreSQL. O projeto usa o [Neon](https://neon.com) (gratuito): crie um projeto e copie a *connection string*.

### Passo a passo

```bash
# 1. Clonar o repositório
git clone https://github.com/gabrielaseidl/TelaAberta.git
cd TelaAberta/backend

# 2. Instalar as dependências
npm install

# 3. Criar o arquivo de configuração a partir do exemplo
cp .envExemplo .env
```

Edite o `backend/.env`:

| Variável | Descrição |
|---|---|
| `PORT` | Porta do servidor (padrão `3000`) |
| `DATABASE_URL` | Connection string do PostgreSQL |
| `JWT_SECRET` | Chave longa e aleatória. Gere com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `SENHA_ADMIN` | Senha da conta admin criada pelo `db:reset` |
| `NODE_ENV` | `development` (local) ou `production` (deploy) |
| `HTTPS` | `true` para HTTPS local, `false` para HTTP |
| `TMDB_TOKEN` | *API Read Access Token* do TMDB (gratuito para uso não comercial em [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api)). Sem ele, o site funciona normalmente; só a busca de filmes responde 503 |

```bash
# 4. Criar as tabelas e os dados de exemplo (ATENÇÃO: apaga os dados atuais)
npm run db:reset

# 5. (Opcional) Gerar o certificado para HTTPS local
mkdir -p certs
MSYS_NO_PATHCONV=1 openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 365 \
  -keyout certs/key.pem -out certs/cert.pem -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

# 6. Iniciar o servidor
npm run dev      # desenvolvimento (reinicia ao salvar)
npm start        # modo normal
```

Acesse `https://localhost:3000` (ou `http://localhost:3000` se `HTTPS=false`). Com o certificado autoassinado, clique em **Avançado → Continuar para localhost**.

### Contas de demonstração

Criadas pelo `npm run db:reset`:

| Perfil | Email | Senha |
|---|---|---|
| Participante | `usuario@telaaberta.com` | `senha12345` |
| Organizador | `organizador@telaaberta.com` | `senha12345` |
| Admin | `admin@telaaberta.com` | a definida em `SENHA_ADMIN` |

As datas dos eventos de exemplo são calculadas a partir do dia em que o `db:reset` é executado. Rode o comando de novo para atualizar a programação.

## 12. Testes realizados

### Testes automatizados

A API tem **27 testes automatizados** com [Jest](https://jestjs.io) e [Supertest](https://github.com/ladjs/supertest), em [`backend/tests/api.test.js`](backend/tests/api.test.js). O Supertest faz requisições HTTP direto ao `app.js`, sem precisar ligar o servidor. Por isso o projeto separa o `app.js` (configuração) do `server.js` (inicialização).

```bash
cd backend
npm test
```

Os testes cobrem rotas públicas (200, 400, 404), autenticação (201, 400, 401, 409, cookie `HttpOnly`, senha guardada com hash bcrypt), permissões por perfil (403) e o ciclo completo de evento e inscrição (201, 401, 409 duplicada, 409 lotado, 204, 404). Eles usam o banco configurado no `.env`, criam usuários com email `jest.*@teste.com` e apagam tudo o que criaram ao final.

### Testes manuais

Também foram feitos testes manuais, com `curl` no terminal e pelo navegador (DevTools → Network). Os principais cenários:

**Autenticação:** cadastro válido (201), email repetido (409), dados inválidos (400), tentativa de cadastro como admin (400); login correto (200, cookie com `HttpOnly` e `Secure`), senha errada (401), email inexistente (401, mesma mensagem); `/me` sem login (401), com token falso (401) e depois do logout (401).

**Permissões:** a mesma rota `GET /api/admin/usuarios` responde 401 sem login, 403 para participante e 200 para admin. Um organizador não edita, cancela ou vê os inscritos do evento de outro organizador (403); o admin pode.

**Eventos e categorias:** listagem com filtros (busca, categoria, data), filtros inválidos (400), evento inexistente (404), id inválido (400); criação (201) e edição (200) com validação de todos os campos; categoria inexistente (400); cancelar e republicar (200); republicar evento que já passou (409); excluir (204) e excluir de novo (404); excluir categoria em uso (409, barrado pelo `ON DELETE RESTRICT` do banco).

**Inscrições:** inscrição (201), duplicada (409), última vaga (201), evento lotado (409), evento cancelado ou encerrado (409), evento inexistente (404); cancelamento (204) e cancelamento repetido (404); reinscrição reaproveitando a mesma linha (201); reduzir a capacidade abaixo dos inscritos (409); organizador excluir evento com inscritos (409) e admin excluir (204, moderação); histórico preservado depois de cancelar.

**Frontend:** mensagens de erro e sucesso em todos os formulários, menu de acordo com a sessão, redirecionamento para o login e volta para a página de origem, card "Esgotado", páginas de "não encontrado" e layout responsivo no celular.

**API externa (TMDB):** busca real (200, com pôsteres); termo curto (400); sem login (401); participante (403); token ausente (503); token recusado e TMDB indisponível (502, simulados); escolher o filme preenche pôster, título, categoria e sinopse; imagem que não carrega volta para a capa tipográfica.

**HTTPS:** o servidor responde apenas em `https://localhost:3000`; o certificado é RSA 2048, SHA-256, válido para `localhost` e `127.0.0.1`; o cookie `token` tem `HttpOnly`, `Secure` e `SameSite=Lax`.

## 13. Estrutura de pastas

```
TelaAberta/
├── backend/
│   ├── db/
│   │   ├── schema.sql          # criação das tabelas
│   │   ├── seed.sql            # categorias iniciais
│   │   └── reset.js            # recria o banco com dados de exemplo
│   ├── src/
│   │   ├── server.js           # liga o servidor (HTTP ou HTTPS)
│   │   ├── app.js              # configura o Express: middlewares e rotas
│   │   ├── db.js               # pool de conexões com o PostgreSQL
│   │   ├── routes/             # auth, eventos, categorias, me, admin
│   │   ├── controllers/        # lógica de cada endpoint
│   │   ├── middlewares/        # autenticacao.js (401/403), erros.js
│   │   └── utils/              # ErroHttp, validacao
│   ├── tests/                  # testes automatizados (Jest + Supertest)
│   ├── certs/                  # certificado HTTPS local (fora do Git)
│   ├── .envExemplo             # modelo de configuração, sem segredos
│   └── package.json
├── frontend/
│   ├── index.html              # programação
│   ├── evento.html             # detalhe do evento e inscrição
│   ├── login.html, cadastro.html
│   ├── minhas-inscricoes.html  # próximas inscrições e histórico
│   ├── painel.html             # painel do organizador / moderação
│   ├── css/styles.css
│   └── js/                     # comum.js (fetch, sessão) + um script por página
├── docs/                       # imagens da documentação
└── README.md
```

## Créditos

Pôsteres e dados de filmes fornecidos pelo [TMDB](https://www.themoviedb.org). Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.
