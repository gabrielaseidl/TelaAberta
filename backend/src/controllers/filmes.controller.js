const ErroHttp = require('../utils/ErroHttp');

const TMDB_BUSCA = 'https://api.themoviedb.org/3/search/movie';
const TMDB_IMAGEM = 'https://image.tmdb.org/t/p/w500';   // pôster com 500px de largura

// GET /api/filmes/busca?q=central do brasil  — organizador ou admin
// O backend consulta o TMDB e devolve só o que o frontend precisa.
// O token fica no servidor (.env): nunca é enviado ao navegador.
async function buscar(req, res) {
  const termo = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (termo.length < 2 || termo.length > 100) {
    throw new ErroHttp(400, 'Digite entre 2 e 100 caracteres para buscar um filme');
  }

  if (!process.env.TMDB_TOKEN) {
    // 503 Service Unavailable: o recurso existe, mas não está disponível agora
    throw new ErroHttp(503, 'Busca de filmes indisponível: TMDB_TOKEN não configurado no servidor');
  }

  const url = `${TMDB_BUSCA}?query=${encodeURIComponent(termo)}&language=pt-BR&include_adult=false&page=1`;

  let resposta;
  try {
    resposta = await fetch(url, {
      headers: {
        Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(5000)   // não espera mais de 5 segundos
    });
  } catch (erro) {
    // Sem internet, TMDB fora do ar ou demorou demais
    console.error('Falha ao consultar o TMDB:', erro.message);
    throw new ErroHttp(502, 'Não foi possível consultar o catálogo de filmes agora');
  }

  if (!resposta.ok) {
    // 401 do TMDB = token inválido; outros = problema do lado deles
    console.error('TMDB respondeu com status', resposta.status);
    throw new ErroHttp(502, 'O catálogo de filmes recusou a consulta. Verifique o TMDB_TOKEN.');
  }

  const dados = await resposta.json();

  // Só filmes com pôster, no máximo 8, com os campos já em português
  const filmes = dados.results
    .filter(filme => filme.poster_path)
    .slice(0, 8)
    .map(filme => ({
      tmdb_id: filme.id,
      titulo: filme.title,
      titulo_original: filme.original_title,
      ano: filme.release_date ? filme.release_date.slice(0, 4) : null,
      sinopse: filme.overview,
      poster_url: `${TMDB_IMAGEM}${filme.poster_path}`
    }));

  res.status(200).json(filmes);
}

module.exports = { buscar };
