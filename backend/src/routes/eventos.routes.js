const { Router } = require('express');
const { listar, buscarPorId } = require('../controllers/eventos.controller');

const router = Router();

router.get('/', listar);
router.get('/:id', buscarPorId);

module.exports = router;