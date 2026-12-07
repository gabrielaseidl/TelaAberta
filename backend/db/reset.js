// Recria o banco do zero: tabelas, categorias, usuários e eventos de exemplo
// Uso: npm run db:reset   (ATENÇÃO: apaga todos os dados atuais!)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const pool = require('../src/db');

const SENHA_DEMO = 'senha12345';
// O admin usa a senha da variável SENHA_ADMIN (se existir), para não ficar com senha pública no site
const SENHA_ADMIN = process.env.SENHA_ADMIN || SENHA_DEMO;
const CIDADE = 'São Paulo'; // troque pela sua cidade

const usuariosDemo = [
  { nome: 'Admin Tela Aberta',       email: 'admin@telaaberta.com',       perfil: 'admin' },
  { nome: 'Cineclube Universitário', email: 'organizador@telaaberta.com', perfil: 'organizador' },
  { nome: 'Maria Silva',             email: 'usuario@telaaberta.com',     perfil: 'usuario' }
];

// Data relativa a hoje, para os eventos de exemplo nunca ficarem "velhos"
function daquiA(dias, hora) {
  const data = new Date();
  data.setDate(data.getDate() + dias);
  data.setHours(hora, 0, 0, 0);
  return data;
}

const eventosDemo = [
  {
    categoria: 'Cinema', titulo: 'Cineclube: Clássicos do Cinema Novo',
    descricao: 'Exibição gratuita seguida de roda de conversa sobre o movimento que transformou o cinema brasileiro.',
    data: daquiA(5, 19), local: 'Auditório da Biblioteca Municipal', endereco: 'Rua das Flores, 120',
    capacidade: 80, acessibilidade: 'Acesso para cadeirantes. Sessão com legendas.', status: 'publicado'
  },
  {
    categoria: 'Oficinas', titulo: 'Oficina de Roteiro para Curtas',
    descricao: 'Aprenda a estruturar uma história curta, do argumento ao roteiro final. Vagas bem limitadas!',
    data: daquiA(8, 14), local: 'Centro Cultural da Juventude', endereco: 'Av. Brasil, 455',
    capacidade: 2, acessibilidade: 'Espaço térreo, sem degraus.', status: 'publicado'
  },
  {
    categoria: 'Literatura', titulo: 'Clube de Leitura: Autoras Brasileiras',
    descricao: 'Encontro mensal para conversar sobre obras de escritoras brasileiras contemporâneas.',
    data: daquiA(10, 18), local: 'Biblioteca Comunitária', endereco: 'Rua do Livro, 33',
    capacidade: 25, acessibilidade: null, status: 'publicado'
  },
  {
    categoria: 'Teatro', titulo: 'Teatro na Praça: Comédia Popular',
    descricao: 'Espetáculo ao ar livre para toda a família, com grupo de teatro de rua da cidade.',
    data: daquiA(12, 17), local: 'Praça Central', endereco: 'Praça da Matriz, s/n',
    capacidade: 150, acessibilidade: 'Área reservada para pessoas com deficiência.', status: 'publicado'
  },
  {
    categoria: 'Música', titulo: 'Roda de Choro no Coreto',
    descricao: 'Músicos da cidade se reúnem para uma tarde de choro. Traga sua cadeira!',
    data: daquiA(6, 16), local: 'Coreto do Parque', endereco: 'Parque Municipal, entrada principal',
    capacidade: 100, acessibilidade: 'Interpretação em Libras.', status: 'publicado'
  },
  {
    categoria: 'Cinema', titulo: 'Mostra de Curtas Universitários',
    descricao: 'Exibição dos curtas produzidos por estudantes de cinema da região.',
    data: daquiA(-7, 19), local: 'Cine Universitário', endereco: 'Campus Central, Bloco B',
    capacidade: 60, acessibilidade: null, status: 'encerrado'
  },
  {
    categoria: 'Cinema', titulo: 'Sessão ao Ar Livre: Animações',
    descricao: 'Sessão de animações no parque. Cancelada por previsão de chuva.',
    data: daquiA(4, 18), local: 'Parque Municipal', endereco: 'Gramado principal',
    capacidade: 200, acessibilidade: null, status: 'cancelado'
  }
];

async function main() {
  console.log('1/4 Criando tabelas...');
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

  console.log('2/4 Inserindo categorias...');
  await pool.query(fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8'));

  console.log('3/4 Inserindo usuários...');
  const ids = {};
  for (const u of usuariosDemo) {
    const senha = u.perfil === 'admin' ? SENHA_ADMIN : SENHA_DEMO;
    const hash = await bcrypt.hash(senha, 10);   // um hash (com salt próprio) por usuário
    const { rows } = await pool.query(
      `INSERT INTO usuarios (nome, email, senha_hash, perfil)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [u.nome, u.email, hash, u.perfil]
    );
    ids[u.perfil] = rows[0].id;
  }

  console.log('4/4 Inserindo eventos...');
  for (const e of eventosDemo) {
    await pool.query(
      `INSERT INTO eventos (organizador_id, categoria_id, titulo, descricao, data_hora,
                            local_nome, endereco, cidade, capacidade, acessibilidade, status)
       VALUES ($1, (SELECT id FROM categorias WHERE nome = $2), $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [ids.organizador, e.categoria, e.titulo, e.descricao, e.data,
       e.local, e.endereco, CIDADE, e.capacidade, e.acessibilidade, e.status]
    );
  }

  console.log('\nBanco recriado! Logins de teste:');
  usuariosDemo.forEach(u => {
    const senha = u.perfil === 'admin' && process.env.SENHA_ADMIN
      ? '(senha definida em SENHA_ADMIN no .env)'
      : SENHA_DEMO;
    console.log(`  ${u.perfil.padEnd(12)} ${u.email.padEnd(28)} ${senha}`);
  });
}

main()
  .catch(erro => {
    console.error('Erro ao recriar o banco:', erro.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());   // fecha as conexões; sem isso o script não termina