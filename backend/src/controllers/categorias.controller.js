const pool = require('../db');

// GET /api/categorias — pública
async function listar(req, res) {
  const { rows } = await pool.query('SELECT id, nome FROM categorias ORDER BY nome');
  res.status(200).json(rows);
}

module.exports = { listar };