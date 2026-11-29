const ErroHttp = require('./ErroHttp');

// Converte um id vindo da URL em inteiro positivo, ou responde 400
function lerId(valor, nome = 'id') {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero <= 0 || numero > 2147483647) {
    throw new ErroHttp(400, `${nome} inválido`);
  }
  return numero;
}

module.exports = { lerId };