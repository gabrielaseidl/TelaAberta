const { Router } = require('express');
const { listar } = require('../controllers/categorias.controller');

const router = Router();

router.get('/', listar);

module.exports = router;