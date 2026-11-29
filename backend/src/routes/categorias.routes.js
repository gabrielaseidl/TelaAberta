const { Router } = require('express');
const { listar, criar, atualizar, excluir } = require('../controllers/categorias.controller');
const { autenticar, autorizar } = require('../middlewares/autenticacao');

const router = Router();

// Pública
router.get('/', listar);

// Só admin
router.post('/', autenticar, autorizar('admin'), criar);
router.put('/:id', autenticar, autorizar('admin'), atualizar);
router.delete('/:id', autenticar, autorizar('admin'), excluir);

module.exports = router;
