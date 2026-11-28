const { Router } = require('express');
const { cadastrar, login, logout, me } = require('../controllers/auth.controller');
const { autenticar } = require('../middlewares/autenticacao');

const router = Router();

router.post('/cadastro', cadastrar);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', autenticar, me);   // autenticar roda ANTES de me

module.exports = router;