const { Router } = require('express');
const { listar, buscarPorId, criar, atualizar, alterarStatus, excluir } = require('../controllers/eventos.controller');
const { inscrever, cancelarInscricao, listarInscritos } = require('../controllers/inscricoes.controller');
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

// Inscrições (qualquer usuário logado)
router.post('/:id/inscricoes', autenticar, inscrever);
router.delete('/:id/inscricoes', autenticar, cancelarInscricao);

// Lista de inscritos (dono do evento ou admin)
router.get('/:id/inscritos', autenticar, autorizar('organizador', 'admin'), listarInscritos);

module.exports = router;