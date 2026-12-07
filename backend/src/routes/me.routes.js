const { Router } = require('express');
const { minhasInscricoes } = require('../controllers/inscricoes.controller');
const { meusEventos } = require('../controllers/eventos.controller');
const { autenticar, autorizar } = require('../middlewares/autenticacao');

const router = Router();

// Tudo aqui é sobre o usuário logado
router.use(autenticar);

router.get('/inscricoes', minhasInscricoes);
router.get('/eventos', autorizar('organizador', 'admin'), meusEventos);

module.exports = router;
