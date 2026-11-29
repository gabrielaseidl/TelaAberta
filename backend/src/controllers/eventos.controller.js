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

// GET /api/eventos?busca=&categoria=&cidade=&data=  — pública
async function listar(req, res) {
  const { busca, categoria, cidade, data } = req.query;

  // Por padrão: só eventos publicados e que ainda não aconteceram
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

// GET /api/eventos/:id  — pública (mostra qualquer status, para quem tiver o link)
async function buscarPorId(req, res) {
  const id = lerId(req.params.id);

  const { rows } = await pool.query(
    `${SELECT_EVENTOS} WHERE e.id = $1 ${AGRUPAR}`,
    [id]
  );

  if (rows.length === 0) {
    throw new ErroHttp(404, 'Evento não encontrado');
  }

  res.status(200).json(rows[0]);
}

module.exports = { listar, buscarPorId };