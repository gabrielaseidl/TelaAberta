const pool = require('../db');
const ErroHttp = require('../utils/ErroHttp');
const { lerId } = require('../utils/validacao');
const { obterEventoParaAlterar } = require('./eventos.controller');

// POST /api/eventos/:id/inscricoes  — usuário logado
async function inscrever(req, res) {
  const eventoId = lerId(req.params.id);
  const usuarioId = req.usuario.id;

  // Conexão exclusiva: todos os comandos da transação precisam usar a mesma
  const cliente = await pool.connect();

  try {
    await cliente.query('BEGIN');

    // 1. Busca o evento e TRAVA a linha até o fim da transação
    const resultadoEvento = await cliente.query(
      'SELECT id, status, data_hora, capacidade FROM eventos WHERE id = $1 FOR UPDATE',
      [eventoId]
    );
    const evento = resultadoEvento.rows[0];

    if (!evento) {
      throw new ErroHttp(404, 'Evento não encontrado');
    }
    if (evento.status !== 'publicado') {
      throw new ErroHttp(409, `Não é possível se inscrever: o evento está ${evento.status}`);
    }
    if (evento.data_hora <= new Date()) {
      throw new ErroHttp(409, 'Não é possível se inscrever: o evento já aconteceu');
    }

    // 2. A pessoa já tem inscrição neste evento?
    const resultadoExistente = await cliente.query(
      'SELECT id, status FROM inscricoes WHERE usuario_id = $1 AND evento_id = $2',
      [usuarioId, eventoId]
    );
    const existente = resultadoExistente.rows[0];

    if (existente && existente.status === 'ativa') {
      throw new ErroHttp(409, 'Você já está inscrito(a) neste evento');
    }

    // 3. Ainda há vagas?
    const resultadoContagem = await cliente.query(
      "SELECT COUNT(*)::int AS total FROM inscricoes WHERE evento_id = $1 AND status = 'ativa'",
      [eventoId]
    );
    if (resultadoContagem.rows[0].total >= evento.capacidade) {
      throw new ErroHttp(409, 'Evento esgotado: não há vagas disponíveis');
    }

    // 4. Grava: reativa uma inscrição cancelada ou cria uma nova
    let resultado;
    if (existente) {
      resultado = await cliente.query(
        `UPDATE inscricoes SET status = 'ativa', criado_em = NOW()
          WHERE id = $1
          RETURNING id, evento_id, status, criado_em`,
        [existente.id]
      );
    } else {
      resultado = await cliente.query(
        `INSERT INTO inscricoes (usuario_id, evento_id)
         VALUES ($1, $2)
         RETURNING id, evento_id, status, criado_em`,
        [usuarioId, eventoId]
      );
    }

    await cliente.query('COMMIT');   // confirma tudo e libera a trava
    res.status(201).json(resultado.rows[0]);
  } catch (erro) {
    await cliente.query('ROLLBACK'); // desfaz tudo e libera a trava
    throw erro;                      // o middleware de erros responde (409, 404, 500...)
  } finally {
    cliente.release();               // devolve a conexão ao pool, SEMPRE
  }
}

// DELETE /api/eventos/:id/inscricoes  — cancela a inscrição do usuário logado
async function cancelarInscricao(req, res) {
  const eventoId = lerId(req.params.id);

  // Soft delete: muda o status em vez de apagar (preserva o histórico)
  const { rowCount } = await pool.query(
    `UPDATE inscricoes SET status = 'cancelada'
      WHERE usuario_id = $1 AND evento_id = $2 AND status = 'ativa'`,
    [req.usuario.id, eventoId]
  );

  if (rowCount === 0) {
    throw new ErroHttp(404, 'Você não tem inscrição ativa neste evento');
  }

  res.status(204).end();
}

// GET /api/me/inscricoes  — inscrições do usuário logado (inclui histórico)
async function minhasInscricoes(req, res) {
  const { rows } = await pool.query(
    `SELECT i.id AS inscricao_id, i.status AS status_inscricao, i.criado_em AS inscrito_em,
            e.id AS evento_id, e.titulo, e.data_hora, e.local_nome, e.cidade,
            e.status AS status_evento, c.nome AS categoria
       FROM inscricoes i
       JOIN eventos e    ON e.id = i.evento_id
       JOIN categorias c ON c.id = e.categoria_id
      WHERE i.usuario_id = $1
      ORDER BY e.data_hora DESC`,
    [req.usuario.id]
  );
  res.status(200).json(rows);
}

// GET /api/eventos/:id/inscritos  — dono do evento ou admin
async function listarInscritos(req, res) {
  const eventoId = lerId(req.params.id);
  const evento = await obterEventoParaAlterar(eventoId, req.usuario);   // 404 ou 403

  const { rows } = await pool.query(
    `SELECT i.id AS inscricao_id, u.id AS usuario_id, u.nome, u.email,
            i.criado_em AS inscrito_em
       FROM inscricoes i
       JOIN usuarios u ON u.id = i.usuario_id
      WHERE i.evento_id = $1 AND i.status = 'ativa'
      ORDER BY i.criado_em`,
    [eventoId]
  );

  res.status(200).json({
    evento: {
      id: evento.id,
      titulo: evento.titulo,
      capacidade: evento.capacidade,
      vagas_disponiveis: evento.vagas_disponiveis
    },
    total_inscritos: rows.length,
    inscritos: rows
  });
}

module.exports = { inscrever, cancelarInscricao, minhasInscricoes, listarInscritos };
