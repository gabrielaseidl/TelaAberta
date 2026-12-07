const pool = require('../db');
const ErroHttp = require('../utils/ErroHttp');
const { lerId } = require('../utils/validacao');

// Consulta base: evento + categoria + organizador + vagas disponíveis
const SELECT_EVENTOS = `
  SELECT e.id, e.titulo, e.descricao, e.data_hora, e.local_nome, e.endereco, e.cidade,
         e.capacidade, e.acessibilidade, e.imagem_url, e.status,
         e.categoria_id, c.nome AS categoria,
         e.organizador_id, u.nome AS organizador,
         (e.capacidade - COUNT(i.id))::int AS vagas_disponiveis
  FROM eventos e
  JOIN categorias c ON c.id = e.categoria_id
  JOIN usuarios u   ON u.id = e.organizador_id
  LEFT JOIN inscricoes i ON i.evento_id = e.id AND i.status = 'ativa'
`;
const AGRUPAR = 'GROUP BY e.id, c.nome, u.nome';

const URL_REGEX = /^https?:\/\/\S+$/i;
const DATA_ISO_COM_FUSO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const STATUS_VALIDOS = ['publicado', 'cancelado', 'encerrado'];

// ---------- Funções auxiliares ----------

// Busca um evento completo pelo id (undefined se não existir)
async function obterEvento(id) {
  const { rows } = await pool.query(`${SELECT_EVENTOS} WHERE e.id = $1 ${AGRUPAR}`, [id]);
  return rows[0];
}

function textoValido(valor, min, max) {
  return typeof valor === 'string' && valor.trim().length >= min && valor.trim().length <= max;
}

// Valida o corpo de criação/edição. Lança 400 com a lista de problemas
function validarEvento(corpo) {
  const {
    titulo, descricao, data_hora, local_nome, endereco, cidade,
    capacidade, categoria_id, acessibilidade, imagem_url
  } = corpo ?? {};
  const erros = [];

  if (!textoValido(titulo, 3, 150))       erros.push('titulo deve ter entre 3 e 150 caracteres');
  if (!textoValido(descricao, 10, 5000))  erros.push('descricao deve ter entre 10 e 5000 caracteres');
  if (!textoValido(local_nome, 2, 150))   erros.push('local_nome deve ter entre 2 e 150 caracteres');
  if (!textoValido(endereco, 2, 200))     erros.push('endereco deve ter entre 2 e 200 caracteres');
  if (!textoValido(cidade, 2, 100))       erros.push('cidade deve ter entre 2 e 100 caracteres');

  const data = new Date(data_hora);
  if (typeof data_hora !== 'string' || !DATA_ISO_COM_FUSO.test(data_hora) || isNaN(data)) {
    erros.push('data_hora deve estar no formato ISO 8601 com fuso (ex: 2026-12-20T19:00:00-03:00)');
  } else if (data <= new Date()) {
    erros.push('data_hora deve ser uma data futura');
  }

  if (!Number.isInteger(capacidade) || capacidade < 1 || capacidade > 10000) {
    erros.push('capacidade deve ser um número inteiro entre 1 e 10000');
  }
  if (!Number.isInteger(categoria_id) || categoria_id < 1 || categoria_id > 2147483647) {
    erros.push('categoria_id deve ser um número inteiro válido');
  }
  if (acessibilidade != null && !textoValido(acessibilidade, 0, 1000)) {
    erros.push('acessibilidade deve ser um texto de até 1000 caracteres');
  }
  if (imagem_url != null && imagem_url !== '' &&
      (typeof imagem_url !== 'string' || imagem_url.length > 500 || !URL_REGEX.test(imagem_url))) {
    erros.push('imagem_url deve ser um endereço http(s) válido');
  }

  if (erros.length > 0) {
    throw new ErroHttp(400, 'Dados inválidos', erros);
  }

  // Devolve os dados já "limpos" (sem espaços sobrando, vazios viram null)
  return {
    titulo: titulo.trim(),
    descricao: descricao.trim(),
    data_hora: data,
    local_nome: local_nome.trim(),
    endereco: endereco.trim(),
    cidade: cidade.trim(),
    capacidade,
    categoria_id,
    acessibilidade: acessibilidade?.trim() || null,
    imagem_url: imagem_url?.trim() || null
  };
}

// 23503 = violação de chave estrangeira (categoria_id que não existe)
function tratarErroCategoria(erro) {
  if (erro.code === '23503') {
    throw new ErroHttp(400, 'Dados inválidos', ['categoria_id não existe']);
  }
  throw erro;
}

// Busca o evento e garante que o usuário pode alterá-lo (dono ou admin)
// Será reaproveitada para cancelar e excluir (Parte C)
async function obterEventoParaAlterar(id, usuario) {
  const evento = await obterEvento(id);

  if (!evento) {
    throw new ErroHttp(404, 'Evento não encontrado');
  }
  if (usuario.perfil !== 'admin' && evento.organizador_id !== usuario.id) {
    throw new ErroHttp(403, 'Você só pode alterar os seus próprios eventos');
  }

  return evento;
}

// ---------- Endpoints ----------

// GET /api/eventos?busca=&categoria=&cidade=&data=  — pública
async function listar(req, res) {
  const { busca, categoria, cidade, data } = req.query;

  const condicoes = ["e.status = 'publicado'", 'e.data_hora >= NOW()'];
  const valores = [];

  if (busca) {
    valores.push(`%${busca}%`);
    condicoes.push(`(e.titulo ILIKE $${valores.length} OR e.descricao ILIKE $${valores.length})`);
  }
  if (categoria) {
    valores.push(lerId(categoria, 'categoria'));
    condicoes.push(`e.categoria_id = $${valores.length}`);
  }
  if (cidade) {
    valores.push(`%${cidade}%`);
    condicoes.push(`e.cidade ILIKE $${valores.length}`);
  }
  if (data) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || isNaN(Date.parse(data))) {
      throw new ErroHttp(400, 'data deve estar no formato AAAA-MM-DD');
    }
    valores.push(data);
    condicoes.push(`(e.data_hora AT TIME ZONE 'America/Sao_Paulo')::date = $${valores.length}`);
  }

  const sql = `${SELECT_EVENTOS}
               WHERE ${condicoes.join(' AND ')}
               ${AGRUPAR}
               ORDER BY e.data_hora`;

  const { rows } = await pool.query(sql, valores);
  res.status(200).json(rows);
}

// GET /api/eventos/:id  — pública
async function buscarPorId(req, res) {
  const id = lerId(req.params.id);
  const evento = await obterEvento(id);

  if (!evento) {
    throw new ErroHttp(404, 'Evento não encontrado');
  }

  res.status(200).json(evento);
}

// POST /api/eventos  — organizador ou admin
async function criar(req, res) {
  const dados = validarEvento(req.body);

  let novoId;
  try {
    const { rows } = await pool.query(
      `INSERT INTO eventos (organizador_id, categoria_id, titulo, descricao, data_hora,
                            local_nome, endereco, cidade, capacidade, acessibilidade, imagem_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [req.usuario.id, dados.categoria_id, dados.titulo, dados.descricao, dados.data_hora,
       dados.local_nome, dados.endereco, dados.cidade, dados.capacidade,
       dados.acessibilidade, dados.imagem_url]
    );
    novoId = rows[0].id;
  } catch (erro) {
    tratarErroCategoria(erro);
  }
  
  
  // Devolve o evento completo (com nome da categoria, organizador e vagas)
  res.status(201).json(await obterEvento(novoId));
}

// PUT /api/eventos/:id  — dono do evento ou admin
async function atualizar(req, res) {
  const id = lerId(req.params.id);                                   // 400 se id inválido
  const evento = await obterEventoParaAlterar(id, req.usuario);      // 404 ou 403
  const dados = validarEvento(req.body);                             // 400 se dados inválidos

  // Regra de negócio: não dá para reduzir a capacidade abaixo do número de inscritos
  const inscritos = evento.capacidade - evento.vagas_disponiveis;
  if (dados.capacidade < inscritos) {
    throw new ErroHttp(409, `A capacidade não pode ser menor que o número de inscritos (${inscritos})`);
  }

  try {
    await pool.query(
      `UPDATE eventos
          SET categoria_id = $1, titulo = $2, descricao = $3, data_hora = $4,
              local_nome = $5, endereco = $6, cidade = $7, capacidade = $8,
              acessibilidade = $9, imagem_url = $10
        WHERE id = $11`,
      [dados.categoria_id, dados.titulo, dados.descricao, dados.data_hora,
       dados.local_nome, dados.endereco, dados.cidade, dados.capacidade,
       dados.acessibilidade, dados.imagem_url, id]
    );
  } catch (erro) {
    tratarErroCategoria(erro);
  }

  res.status(200).json(await obterEvento(id));
}

// PATCH /api/eventos/:id/status  — dono do evento ou admin
async function alterarStatus(req, res) {
  const id = lerId(req.params.id);
  const evento = await obterEventoParaAlterar(id, req.usuario);   // 404 ou 403
  const { status } = req.body ?? {};

  if (!STATUS_VALIDOS.includes(status)) {
    throw new ErroHttp(400, 'Dados inválidos', ['status deve ser "publicado", "cancelado" ou "encerrado"']);
  }

  // Não faz sentido "publicar" um evento que já aconteceu
  if (status === 'publicado' && new Date(evento.data_hora) <= new Date()) {
    throw new ErroHttp(409, 'Não é possível publicar um evento cuja data já passou');
  }

  await pool.query('UPDATE eventos SET status = $1 WHERE id = $2', [status, id]);
  res.status(200).json(await obterEvento(id));
}

// DELETE /api/eventos/:id  — dono do evento ou admin
async function excluir(req, res) {
  const id = lerId(req.params.id);
  const evento = await obterEventoParaAlterar(id, req.usuario);   // 404 ou 403

  // Organizador não exclui evento com inscritos: deve cancelar. Admin pode (moderação).
  const inscritos = evento.capacidade - evento.vagas_disponiveis;
  if (inscritos > 0 && req.usuario.perfil !== 'admin') {
    throw new ErroHttp(409, `Este evento tem ${inscritos} inscrição(ões) ativa(s). Cancele o evento em vez de excluí-lo.`);
  }

  await pool.query('DELETE FROM eventos WHERE id = $1', [id]);
  res.status(204).end();
}

// GET /api/me/eventos  — organizador: os próprios eventos; admin: todos (moderação)
async function meusEventos(req, res) {
  const ehAdmin = req.usuario.perfil === 'admin';

  const { rows } = await pool.query(
    `${SELECT_EVENTOS}
     ${ehAdmin ? '' : 'WHERE e.organizador_id = $1'}
     ${AGRUPAR}
     ORDER BY e.data_hora DESC`,
    ehAdmin ? [] : [req.usuario.id]
  );

  res.status(200).json(rows);
}

module.exports = { listar, buscarPorId, criar, atualizar, alterarStatus, excluir, meusEventos, obterEventoParaAlterar };