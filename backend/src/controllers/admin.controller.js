const pool = require('../db');

// GET /api/admin/usuarios — lista todos os usuários (sem o hash da senha!)
async function listarUsuarios(req, res) {
  const { rows } = await pool.query(
    'SELECT id, nome, email, perfil, ativo, criado_em FROM usuarios ORDER BY id'
  );
  res.status(200).json(rows);
}

module.exports = { listarUsuarios };