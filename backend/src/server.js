require('dotenv').config();   // precisa ser a PRIMEIRA linha

const fs = require('fs');
const path = require('path');
const https = require('https');

if (!process.env.JWT_SECRET) {
  console.error('ERRO: variável JWT_SECRET não definida no .env');
  process.exit(1);   // encerra: sem a chave, a autenticação não funciona
}

const app = require('./app');

const PORTA = process.env.PORT || 3000;

if (process.env.HTTPS === 'true') {
  // HTTPS local: usa o certificado gerado com o openssl (pasta backend/certs, fora do Git)
  const pastaCerts = path.join(__dirname, '..', 'certs');
  const arquivoChave = path.join(pastaCerts, 'key.pem');
  const arquivoCertificado = path.join(pastaCerts, 'cert.pem');

  if (!fs.existsSync(arquivoChave) || !fs.existsSync(arquivoCertificado)) {
    console.error('ERRO: HTTPS=true, mas o certificado não foi encontrado em backend/certs/');
    console.error('Gere o certificado (veja o README) ou use HTTPS=false no .env');
    process.exit(1);
  }

  const opcoes = {
    key: fs.readFileSync(arquivoChave),          // chave privada (secreta)
    cert: fs.readFileSync(arquivoCertificado)    // certificado (público)
  };

  https.createServer(opcoes, app).listen(PORTA, () => {
    console.log(`Servidor HTTPS rodando em https://localhost:${PORTA}`);
  });
} else {
  // HTTP simples (desenvolvimento) ou atrás de um proxy com TLS, como no deploy
  app.listen(PORTA, () => {
    console.log(`Servidor rodando em http://localhost:${PORTA}`);
  });
}
