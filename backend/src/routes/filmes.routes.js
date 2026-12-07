const { Router } = require('express');
const { buscar } = require('../controllers/filmes.controller');
const { autenticar, autorizar } = require('../middlewares/autenticacao');

const router = Router();

// Só quem cria eventos usa a busca (protege a cota do token do TMDB)
router.get('/busca', autenticar, autorizar('organizador', 'admin'), buscar);

module.exports = router;
