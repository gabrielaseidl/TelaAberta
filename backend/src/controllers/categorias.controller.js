const pool = require('../db');
const ErroHttp = require('../utils/ErroHttp');
const { lerId } = require('../utils/validacao');

function validarNome(corpo) {
  const { nome } = corpo ?? {};
  if (typeof nome !== 'string' || nome.trim().length < 2 || nome.trim().length > 60) {
    throw new ErroHttp(400, 'Dados inválidos', ['nome deve ter entre 2 e 60 caracteres']);
  }
  return nome.trim();
}

// GET /api/categorias  — pública
async function listar(req, res) {
  const { rows } = await pool.query('SELECT id, nome FROM categorias ORDER BY nome');
  res.status(200).json(rows);
}

// POST /api/categorias  — admin
async function criar(req, res) {
  const nome = validarNome(req.body);

  try {
    const { rows } = await pool.query(
      'INSERT INTO categorias (nome) VALUES ($1) RETURNING id, nome',
      [nome]
    );
    res.status(201).json(rows[0]);
  } catch (erro) {
    if (erro.code === '23505') {   // UNIQUE: nome repetido
      throw new ErroHttp(409, 'Já existe uma categoria com esse nome');
    }
    throw erro;
  }
}

// PUT /api/categorias/:id  — admin
async function atualizar(req, res) {
  const id = lerId(req.params.id);
  const nome = validarNome(req.body);

  try {
    const { rows } = await pool.query(
      'UPDATE categorias SET nome = $1 WHERE id = $2 RETURNING id, nome',
      [nome, id]
    );
    if (rows.length === 0) {
      throw new ErroHttp(404, 'Categoria não encontrada');
    }
    res.status(200).json(rows[0]);
  } catch (erro) {
    if (erro.code === '23505') {
      throw new ErroHttp(409, 'Já existe uma categoria com esse nome');
    }
    throw erro;   // inclui o 404 lançado acima
  }
}

// DELETE /api/categorias/:id  — admin
async function excluir(req, res) {
  const id = lerId(req.params.id);

  try {
    const { rowCount } = await pool.query('DELETE FROM categorias WHERE id = $1', [id]);
    if (rowCount === 0) {
      throw new ErroHttp(404, 'Categoria não encontrada');
    }
  } catch (erro) {
    if (erro.code === '23503') {   // FK com ON DELETE RESTRICT: há eventos usando a categoria
      throw new ErroHttp(409, 'Esta categoria tem eventos vinculados e não pode ser excluída');
    }
    throw erro;
  }

  res.status(204).end();
}

module.exports = { listar, criar, atualizar, excluir };
