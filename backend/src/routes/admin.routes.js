const { Router } = require('express');
const { listarUsuarios } = require('../controllers/admin.controller');
const { autenticar, autorizar } = require('../middlewares/autenticacao');

const router = Router();

// Vale para TODAS as rotas deste arquivo: precisa estar logado E ser admin
router.use(autenticar, autorizar('admin'));

router.get('/usuarios', listarUsuarios);

module.exports = router;