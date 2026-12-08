// =====================================================
// Testes automatizados da API do Tela Aberta
// Ferramentas: Jest (roda os testes) + Supertest (faz as requisições HTTP)
// Como rodar: npm test   (dentro da pasta backend)
// =====================================================
const request = require('supertest');
const app = require('../src/app');     // o app Express, sem ligar o servidor
const pool = require('../src/db');

// Emails únicos para os usuários criados pelos testes (apagados no final)
const SUFIXO = Date.now();
const SENHA = 'senha12345';
const participante = { nome: 'Participante Teste', email: `jest.participante.${SUFIXO}@teste.com`, senha: SENHA };
const organizador = { nome: 'Organizador Teste', email: `jest.organizador.${SUFIXO}@teste.com`, senha: SENHA, perfil: 'organizador' };

// Faz login e devolve o cookie com o token, para usar nas próximas requisições
async function login(email, senha) {
  const resposta = await request(app).post('/api/auth/login').send({ email, senha });
  return resposta.headers['set-cookie'];
}

// Data futura no formato ISO com fuso, como a API exige
function daquiA(dias) {
  return new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString();
}

// Depois de todos os testes: apaga os dados criados e fecha a conexão com o banco
afterAll(async () => {
  await pool.query(
    `DELETE FROM eventos WHERE organizador_id IN
       (SELECT id FROM usuarios WHERE email LIKE 'jest.%@teste.com')`
  );
  await pool.query("DELETE FROM usuarios WHERE email LIKE 'jest.%@teste.com'");
  await pool.end();
});

// -----------------------------------------------------
describe('Rotas públicas', () => {
  test('GET /api/saude responde 200 e confirma o banco', async () => {
    const resposta = await request(app).get('/api/saude');
    expect(resposta.status).toBe(200);
    expect(resposta.body.banco).toBe('conectado');
  });

  test('GET /api/eventos responde 200 com uma lista', async () => {
    const resposta = await request(app).get('/api/eventos');
    expect(resposta.status).toBe(200);
    expect(Array.isArray(resposta.body)).toBe(true);
  });

  test('GET /api/eventos/:id inexistente responde 404', async () => {
    const resposta = await request(app).get('/api/eventos/999999');
    expect(resposta.status).toBe(404);
    expect(resposta.body.erro).toBe('Evento não encontrado');
  });

  test('GET /api/eventos/abc (id inválido) responde 400', async () => {
    const resposta = await request(app).get('/api/eventos/abc');
    expect(resposta.status).toBe(400);
  });

  test('filtro de data em formato errado responde 400', async () => {
    const resposta = await request(app).get('/api/eventos?data=31-12-2026');
    expect(resposta.status).toBe(400);
  });

  test('rota da API que não existe responde 404', async () => {
    const resposta = await request(app).get('/api/rota-que-nao-existe');
    expect(resposta.status).toBe(404);
  });
});

// -----------------------------------------------------
describe('Autenticação', () => {
  test('cadastro com dados inválidos responde 400 com a lista de erros', async () => {
    const resposta = await request(app)
      .post('/api/auth/cadastro')
      .send({ nome: 'A', email: 'email-invalido', senha: '123' });
    expect(resposta.status).toBe(400);
    expect(resposta.body.detalhes.length).toBe(3);
  });

  test('JSON malformado no corpo responde 400', async () => {
    const resposta = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{json quebrado');
    expect(resposta.status).toBe(400);
  });

  test('cadastro válido responde 201 e não devolve a senha', async () => {
    const resposta = await request(app).post('/api/auth/cadastro').send(participante);
    expect(resposta.status).toBe(201);
    expect(resposta.body.email).toBe(participante.email);
    expect(resposta.body.senha_hash).toBeUndefined();

    const resposta2 = await request(app).post('/api/auth/cadastro').send(organizador);
    expect(resposta2.status).toBe(201);
  });

  test('cadastro com email repetido responde 409', async () => {
    const resposta = await request(app).post('/api/auth/cadastro').send(participante);
    expect(resposta.status).toBe(409);
  });

  test('senha é guardada com hash bcrypt, nunca em texto puro', async () => {
    const { rows } = await pool.query('SELECT senha_hash FROM usuarios WHERE email = $1', [participante.email]);
    expect(rows[0].senha_hash).not.toBe(SENHA);
    expect(rows[0].senha_hash).toMatch(/^\$2[aby]\$10\$/);
  });

  test('login com senha errada responde 401', async () => {
    const resposta = await request(app)
      .post('/api/auth/login')
      .send({ email: participante.email, senha: 'senha-errada' });
    expect(resposta.status).toBe(401);
  });

  test('login correto responde 200 e envia cookie HttpOnly com o token', async () => {
    const resposta = await request(app)
      .post('/api/auth/login')
      .send({ email: participante.email, senha: SENHA });
    expect(resposta.status).toBe(200);
    const cookie = resposta.headers['set-cookie'][0];
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toMatch(/HttpOnly/);
  });

  test('GET /api/auth/me: 401 sem login e 200 com login', async () => {
    const semLogin = await request(app).get('/api/auth/me');
    expect(semLogin.status).toBe(401);

    const cookie = await login(participante.email, SENHA);
    const comLogin = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(comLogin.status).toBe(200);
    expect(comLogin.body.email).toBe(participante.email);
  });

  test('token falsificado responde 401', async () => {
    const resposta = await request(app).get('/api/auth/me').set('Cookie', 'token=token-inventado');
    expect(resposta.status).toBe(401);
  });

  test('logout responde 204', async () => {
    const resposta = await request(app).post('/api/auth/logout');
    expect(resposta.status).toBe(204);
  });
});

// -----------------------------------------------------
describe('Permissões por perfil', () => {
  test('participante tentando criar evento responde 403', async () => {
    const cookie = await login(participante.email, SENHA);
    const resposta = await request(app).post('/api/eventos').set('Cookie', cookie).send({});
    expect(resposta.status).toBe(403);
  });

  test('participante tentando listar usuários (admin) responde 403', async () => {
    const cookie = await login(participante.email, SENHA);
    const resposta = await request(app).get('/api/admin/usuarios').set('Cookie', cookie);
    expect(resposta.status).toBe(403);
  });
});

// -----------------------------------------------------
describe('Eventos e inscrições', () => {
  let cookieOrganizador;
  let cookieParticipante;
  let idEvento;

  beforeAll(async () => {
    cookieOrganizador = await login(organizador.email, SENHA);
    cookieParticipante = await login(participante.email, SENHA);
  });

  test('criar evento com dados inválidos responde 400', async () => {
    const resposta = await request(app)
      .post('/api/eventos')
      .set('Cookie', cookieOrganizador)
      .send({ titulo: 'A', capacidade: 'dez' });
    expect(resposta.status).toBe(400);
    expect(resposta.body.detalhes.length).toBeGreaterThan(0);
  });

  test('organizador cria evento com 1 vaga e recebe 201', async () => {
    const categorias = await request(app).get('/api/categorias');
    const resposta = await request(app)
      .post('/api/eventos')
      .set('Cookie', cookieOrganizador)
      .send({
        titulo: 'Evento de Teste Automatizado',
        descricao: 'Criado pelos testes automatizados e apagado no final.',
        data_hora: daquiA(30),
        local_nome: 'Local de Teste',
        endereco: 'Rua dos Testes, 1',
        cidade: 'São Paulo',
        capacidade: 1,
        categoria_id: categorias.body[0].id
      });
    expect(resposta.status).toBe(201);
    expect(resposta.body.vagas_disponiveis).toBe(1);
    idEvento = resposta.body.id;
  });

  test('inscrição sem login responde 401', async () => {
    const resposta = await request(app).post(`/api/eventos/${idEvento}/inscricoes`);
    expect(resposta.status).toBe(401);
  });

  test('participante se inscreve e recebe 201', async () => {
    const resposta = await request(app)
      .post(`/api/eventos/${idEvento}/inscricoes`)
      .set('Cookie', cookieParticipante);
    expect(resposta.status).toBe(201);
  });

  test('inscrição duplicada responde 409', async () => {
    const resposta = await request(app)
      .post(`/api/eventos/${idEvento}/inscricoes`)
      .set('Cookie', cookieParticipante);
    expect(resposta.status).toBe(409);
  });

  test('evento lotado responde 409', async () => {
    // O organizador também pode se inscrever, mas a única vaga já foi ocupada
    const resposta = await request(app)
      .post(`/api/eventos/${idEvento}/inscricoes`)
      .set('Cookie', cookieOrganizador);
    expect(resposta.status).toBe(409);
    expect(resposta.body.erro).toMatch(/esgotado/i);
  });

  test('organizador não pode excluir evento com inscritos (409)', async () => {
    const resposta = await request(app).delete(`/api/eventos/${idEvento}`).set('Cookie', cookieOrganizador);
    expect(resposta.status).toBe(409);
  });

  test('participante cancela a inscrição e recebe 204', async () => {
    const resposta = await request(app)
      .delete(`/api/eventos/${idEvento}/inscricoes`)
      .set('Cookie', cookieParticipante);
    expect(resposta.status).toBe(204);
  });

  test('sem inscritos, o organizador exclui (204) e o evento some (404)', async () => {
    const exclusao = await request(app).delete(`/api/eventos/${idEvento}`).set('Cookie', cookieOrganizador);
    expect(exclusao.status).toBe(204);

    const busca = await request(app).get(`/api/eventos/${idEvento}`);
    expect(busca.status).toBe(404);
  });
});
