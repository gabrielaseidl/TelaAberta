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

// Pôsteres obtidos pela busca de filmes (API do TMDB)
const POSTER = 'https://image.tmdb.org/t/p/w500';

const eventosDemo = [
  {
    categoria: 'Cinema', titulo: 'Cineclube: Deus e o Diabo na Terra do Sol',
    descricao: 'Clássico do Cinema Novo de Glauber Rocha (1964), seguido de roda de conversa sobre o movimento que transformou o cinema brasileiro.',
    data: daquiA(5, 19), local: 'Auditório da Biblioteca Municipal', endereco: 'Rua das Flores, 120',
    capacidade: 80, acessibilidade: 'Acesso para cadeirantes. Sessão com legendas.', status: 'publicado',
    poster: `${POSTER}/vBSTJhHcVq5zffTudQ7jMG9vDwI.jpg`,
    filme: { busca: 'Deus e o Diabo na Terra do Sol', ano: 1964 }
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
    categoria: 'Cinema', titulo: 'Sessão ao Ar Livre: O Menino e o Mundo',
    descricao: 'Animação brasileira indicada ao Oscar, exibida no gramado do parque. Cancelada por previsão de chuva.',
    data: daquiA(4, 18), local: 'Parque Municipal', endereco: 'Gramado principal',
    capacidade: 200, acessibilidade: null, status: 'cancelado',
    poster: `${POSTER}/pNdqVuROes4tdWSbHPu4sKnmlaJ.jpg`,
    filme: { busca: 'O Menino e o Mundo', ano: 2014 }
  },
  {
    categoria: 'Cinema', titulo: 'Sessão: Central do Brasil',
    descricao: 'O filme de Walter Salles (1998) que rendeu a Fernanda Montenegro a indicação ao Oscar de Melhor Atriz, em sessão gratuita com debate.',
    data: daquiA(3, 19), local: 'Cine Teatro Municipal', endereco: 'Rua XV de Novembro, 200',
    capacidade: 120, acessibilidade: 'Acesso para cadeirantes e audiodescrição.', status: 'publicado',
    poster: `${POSTER}/qfyWFhUhqeNRU9HmCaBDAxVKRZ9.jpg`,
    filme: { busca: 'Central do Brasil', ano: 1998 }
  },
  {
    categoria: 'Cinema', titulo: 'Cinema na Praça: Bacurau',
    descricao: 'Exibição ao ar livre do filme de Kleber Mendonça Filho e Juliano Dornelles (2019), premiado em Cannes.',
    data: daquiA(7, 20), local: 'Praça Central', endereco: 'Praça da Matriz, s/n',
    capacidade: 200, acessibilidade: 'Área reservada para pessoas com deficiência.', status: 'publicado',
    poster: `${POSTER}/qvmLAVqNB5TbGUa9QqQvXiFC4UR.jpg`,
    filme: { busca: 'Bacurau', ano: 2019 }
  },
  {
    categoria: 'Cinema', titulo: 'Cineclube: Ainda Estou Aqui',
    descricao: 'Sessão do filme de Walter Salles (2024), vencedor do Oscar de Melhor Filme Internacional, com conversa sobre memória e ditadura.',
    data: daquiA(9, 19), local: 'Auditório da Biblioteca Municipal', endereco: 'Rua das Flores, 120',
    capacidade: 80, acessibilidade: 'Sessão com legendas.', status: 'publicado',
    poster: `${POSTER}/zNAw7jK8bwCK56rIW676pdgkwhd.jpg`,
    filme: { busca: 'Ainda Estou Aqui', ano: 2024 }
  },
  {
    categoria: 'Cinema', titulo: 'Sessão Universitária: Cidade de Deus',
    descricao: 'Exibição do filme de Fernando Meirelles e Kátia Lund (2002) no cine da universidade, seguida de conversa com estudantes de cinema.',
    data: daquiA(11, 19), local: 'Cine Universitário', endereco: 'Campus Central, Bloco B',
    capacidade: 60, acessibilidade: null, status: 'publicado',
    poster: `${POSTER}/gfnXixcGC060QcG6JPxN6AMdVsq.jpg`,
    filme: { busca: 'Cidade de Deus', ano: 2002 }
  }
];

// Busca a sinopse oficial do filme no TMDB (em português).
// Se não houver TMDB_TOKEN ou o TMDB não responder, devolve null e o seed segue sem ela.
async function buscarSinopse(filme) {
  if (!process.env.TMDB_TOKEN) return null;
  try {
    const url = `https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(filme.busca)}&language=pt-BR&include_adult=false`;
    const resposta = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.TMDB_TOKEN}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(5000)
    });
    if (!resposta.ok) return null;
    const { results } = await resposta.json();
    // Prefere o resultado do ano certo (evita pegar outro filme com o mesmo nome)
    const escolhido = results.find(r => r.release_date?.startsWith(String(filme.ano))) || results[0];
    return escolhido?.overview || null;
  } catch {
    return null;
  }
}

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
  let sinopsesEncontradas = 0;
  for (const e of eventosDemo) {
    // Sessões de cinema: sinopse do TMDB + a informação da sessão
    if (e.filme) {
      const sinopse = await buscarSinopse(e.filme);
      if (sinopse) {
        e.descricao = `${sinopse}\n\n${e.descricao}`;
        sinopsesEncontradas++;
      }
    }

    await pool.query(
      `INSERT INTO eventos (organizador_id, categoria_id, titulo, descricao, data_hora,
                            local_nome, endereco, cidade, capacidade, acessibilidade, status, imagem_url)
       VALUES ($1, (SELECT id FROM categorias WHERE nome = $2), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [ids.organizador, e.categoria, e.titulo, e.descricao, e.data,
       e.local, e.endereco, CIDADE, e.capacidade, e.acessibilidade, e.status, e.poster || null]
    );
  }

  const totalFilmes = eventosDemo.filter(e => e.filme).length;
  console.log(`    Sinopses do TMDB: ${sinopsesEncontradas} de ${totalFilmes}` +
    (sinopsesEncontradas < totalFilmes ? ' (sem TMDB_TOKEN ou sem conexão: usando descrições curtas)' : ''));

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