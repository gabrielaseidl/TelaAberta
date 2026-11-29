const { Router } = require('express');
const { listar, buscarPorId, criar, atualizar, alterarStatus, excluir } = require('../controllers/eventos.controller');
const { autenticar, autorizar } = require('../middlewares/autenticacao');

const router = Router();

// Públicas
router.get('/', listar);
router.get('/:id', buscarPorId);

// Só organizador ou admin
router.post('/', autenticar, autorizar('organizador', 'admin'), criar);
router.put('/:id', autenticar, autorizar('organizador', 'admin'), atualizar);
router.patch('/:id/status', autenticar, autorizar('organizador', 'admin'), alterarStatus);
router.delete('/:id', autenticar, autorizar('organizador', 'admin'), excluir);

module.exports = router;