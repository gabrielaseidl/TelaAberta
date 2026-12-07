const { Router } = require('express');
const { minhasInscricoes } = require('../controllers/inscricoes.controller');
const { autenticar } = require('../middlewares/autenticacao');

const router = Router();

// Tudo aqui é sobre o usuário logado
router.use(autenticar);

router.get('/inscricoes', minhasInscricoes);

module.exports = router;
