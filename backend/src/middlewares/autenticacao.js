const jwt = require('jsonwebtoken');
const ErroHttp = require('../utils/ErroHttp');

// Garante que a requisição vem de um usuário logado
function autenticar(req, res, next) {
  const token = req.cookies?.token;

  if (!token) {
    throw new ErroHttp(401, 'Você precisa estar logado');
  }

  try {
    // Confere a assinatura e a validade. Lança erro se o token for falso ou expirado
    const dados = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = { id: dados.id, perfil: dados.perfil };
  } catch {
    throw new ErroHttp(401, 'Sessão inválida ou expirada. Faça login novamente');
  }

  next();   // tudo certo: segue para o controller
}

// Garante que o usuário logado tem um dos perfis permitidos
// Uso: autorizar('admin') ou autorizar('organizador', 'admin')
function autorizar(...perfisPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) {
      throw new ErroHttp(401, 'Você precisa estar logado');
    }
    if (!perfisPermitidos.includes(req.usuario.perfil)) {
      throw new ErroHttp(403, 'Você não tem permissão para acessar este recurso');
    }
    next();
  };
}

module.exports = { autenticar, autorizar };