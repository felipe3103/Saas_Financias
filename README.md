# Financia

Financia e uma aplicacao full-stack para operacao financeira com autenticacao JWT, controle de carteiras, lancamentos, membros e painel administrativo.

O projeto foi estruturado como uma base real para SaaS, com backend em `ASP.NET Core`, frontend em `React` e documentacao pronta para teste local e apresentacao em portfolio.

## Visao geral

- autenticacao com JWT
- cadastro e login com criacao automatica da primeira carteira
- dashboard com receitas, despesas, fluxo liquido e projecao
- grafico unico com filtros por periodo e por indicador
- gestao de carteiras com controle de acesso por papel
- CRUD de lancamentos financeiros
- gestao de membros por carteira
- painel administrativo para `platform admin`
- SQLite para desenvolvimento local
- PostgreSQL via Docker Compose
- colecao do Postman incluida no repositorio

## Stack

| Camada | Tecnologias |
| --- | --- |
| Frontend | React 19, Vite 6 |
| Backend | ASP.NET Core 10, Entity Framework Core 10 |
| Banco local | SQLite |
| Banco via Docker | PostgreSQL 17 |
| Auth | JWT Bearer |
| Infra adicional | Docker Compose, Nginx |

## Estrutura do projeto

```text
src/
  backend/
    SaasStarter.Api
    SaasStarter.Application
    SaasStarter.Domain
    SaasStarter.Infrastructure
  frontend/
docs/
  postman/
```

## Funcionalidades

### Autenticacao e acesso

- registro e login com token JWT
- primeiro usuario pode assumir o papel de administrador da plataforma
- autorizacao por carteira com papeis `Owner`, `Admin` e `Member`

### Financeiro

- cadastro de receitas e despesas
- resumo com totais, saldo e fluxo liquido
- historico de lancamentos
- grafico consolidado com `1m`, `3m`, `6m` e `12m`
- filtros de visualizacao para receitas, despesas, fluxo liquido e projecao

### Operacao

- criacao e edicao de carteiras
- controle de membros por carteira
- visao administrativa da base inteira para `platform admin`

## Como executar

### Pre-requisitos

- `.NET SDK 10`
- `Node.js 20+`
- `npm`
- `Docker` e `Docker Compose` para o fluxo containerizado

### Opcao 1: Docker

```bash
docker compose up --build
```

Depois abra:

- frontend: `http://localhost:4173`
- API: `http://localhost:5050`
- healthcheck: `http://localhost:5050/health`

Credenciais demo do ambiente Docker:

- email: `admin@financia.local`
- senha: `ChangeMe123!`

### Opcao 2: ambiente local

Para rodar app + API servidos pela API:

```bash
dotnet restore SaasStarter.sln
cd src/frontend
npm install
npm run build
cd ../..
dotnet run --project src/backend/SaasStarter.Api --launch-profile http
```

Depois abra:

- aplicacao: `http://localhost:5050`

### Opcao 3: frontend com hot reload

Terminal 1:

```bash
dotnet run --project src/backend/SaasStarter.Api --launch-profile http
```

Terminal 2:

```bash
cd src/frontend
npm install
npm run dev
```

Depois abra:

- frontend Vite: `http://localhost:5173`

## Configuracao

### Frontend

Arquivo de exemplo:

- [src/frontend/.env.example](src/frontend/.env.example)

Variavel suportada:

- `VITE_API_URL`: URL base da API

Se quiser sobrescrever a configuracao local do frontend, crie `src/frontend/.env.local` a partir desse exemplo.

### Backend

Arquivos relevantes:

- [src/backend/SaasStarter.Api/appsettings.json](src/backend/SaasStarter.Api/appsettings.json)
- [src/backend/SaasStarter.Api/appsettings.Local.example.json](src/backend/SaasStarter.Api/appsettings.Local.example.json)

Configuracoes principais:

- `Persistence:Provider`
- `Persistence:SqlitePath`
- `ConnectionStrings:DefaultConnection`
- `Jwt:*`
- `Cors:AllowedOrigins`
- `Seed:*`

No modo local o projeto usa SQLite por padrao. No `docker-compose`, a API sobe com PostgreSQL e seed habilitado.

Se quiser uma configuracao local sem editar o arquivo principal, crie `src/backend/SaasStarter.Api/appsettings.Local.json` a partir do exemplo. A API carrega esse arquivo automaticamente quando ele existir.

## Banco de dados

- localmente, os dados ficam em `src/backend/SaasStarter.Api/App_Data/financia.db`
- com Docker, os dados ficam persistidos no volume `postgres_data`

O projeto salva em banco de dados de verdade, incluindo:

- usuarios
- carteiras
- membros
- lancamentos financeiros

## Testando a API

Arquivos incluidos no repositorio:

- [Colecao do Postman](docs/postman/Financia.postman_collection.json)
- [Environment local do Postman](docs/postman/Financia.local.postman_environment.json)
- [Arquivo REST Client](src/backend/SaasStarter.Api/SaasStarter.Api.http)

Links uteis:

- [Baixar Postman](https://www.postman.com/downloads/)
- [Como importar colecoes no Postman](https://learning.postman.com/docs/getting-started/importing-and-exporting/importing-data/)

Ordem recomendada para teste:

1. `Health`
2. `Auth > Register` ou `Auth > Login`
3. `Auth > Me`
4. `Portfolios > List Portfolios`
5. `Portfolios > Create Portfolio`
6. `Entries > Create Entry`
7. `Entries > List Entries`
8. `Admin > Admin Overview`

## Endpoints principais

| Area | Endpoint |
| --- | --- |
| Health | `GET /health` |
| Auth | `POST /api/auth/register` |
| Auth | `POST /api/auth/login` |
| Auth | `GET /api/auth/me` |
| Carteiras | `GET /api/portfolios` |
| Carteiras | `POST /api/portfolios` |
| Membros | `GET /api/portfolios/{organizationId}/members` |
| Membros | `POST /api/portfolios/{organizationId}/members` |
| Lancamentos | `GET /api/portfolios/{organizationId}/entries` |
| Lancamentos | `POST /api/portfolios/{organizationId}/entries` |
| Admin | `GET /api/admin/overview` |
| Admin | `GET /api/admin/users` |

## Regras de negocio

- o primeiro usuario registrado pode se tornar `platform admin`
- cada novo usuario recebe uma carteira inicial automaticamente
- `platform admin` pode visualizar toda a base
- `Owner` e `Admin` podem gerenciar membros
- `Owner` e `Admin` podem criar, editar e excluir lancamentos
- `Member` possui acesso de consulta

## Fluxo sugerido para demonstracao

1. criar conta ou fazer login com o usuario demo
2. abrir uma carteira
3. registrar receitas e despesas
4. acompanhar o dashboard e o grafico financeiro
5. adicionar membros e revisar papeis
6. abrir a area administrativa, se o usuario for `platform admin`

## Comandos uteis

```bash
dotnet restore SaasStarter.sln
dotnet run --project src/backend/SaasStarter.Api --launch-profile http
dotnet build src/backend/SaasStarter.Api/SaasStarter.Api.csproj --no-restore -v minimal
cd src/frontend && npm install
cd src/frontend && npm run dev
cd src/frontend && npm run build
docker compose up --build
```

## Roadmap

- migrations versionadas
- testes automatizados
- refresh token
- recuperar senha
- auditoria e trilha de eventos
- pipeline de CI/CD
