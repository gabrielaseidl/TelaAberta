// Página inicial: programação de eventos
// (usa api, criarElemento, formatarData e carregarSessao do comum.js)

// Monta o card de um evento
function criarCard(evento) {
  const data = formatarData(evento.data_hora);
  const card = criarElemento('article', 'card');

  const capa = criarElemento('div', 'card-capa');

  // Com pôster (ex.: escolhido no TMDB): a imagem ocupa a capa inteira
  if (evento.imagem_url) {
    const poster = criarElemento('img', 'card-poster');
    poster.src = evento.imagem_url;
    poster.alt = '';                 // decorativa: o título já está no card
    poster.loading = 'lazy';
    // Se a imagem não carregar, volta para a capa tipográfica
    poster.addEventListener('error', () => {
      poster.remove();
      capa.classList.remove('com-imagem');
    });
    capa.classList.add('com-imagem');
    capa.append(poster);
  }

  capa.append(
    criarElemento('span', 'card-categoria', evento.categoria),
    criarElemento('span', 'card-dia', data.dia),
    criarElemento('span', 'card-mes', data.mes)
  );

  const corpo = criarElemento('div', 'card-corpo');
  corpo.append(
    criarElemento('p', 'card-data', data.completo),
    criarElemento('h3', null, evento.titulo),
    criarElemento('p', 'card-local', `${evento.local_nome} · ${evento.cidade}`)
  );

  const vagas = evento.vagas_disponiveis;
  const textoVagas = vagas > 0
    ? `${vagas} ${vagas === 1 ? 'vaga disponível' : 'vagas disponíveis'}`
    : 'Esgotado';
  const elementoVagas = criarElemento('p', 'card-vagas', textoVagas);
  if (vagas <= 0) elementoVagas.classList.add('esgotado');
  corpo.append(elementoVagas);

  card.append(capa, corpo);

  // O card inteiro é um link para a página do evento
  const link = criarLink(`/evento.html?id=${evento.id}`, undefined, 'card-link');
  link.setAttribute('aria-label', `${evento.titulo}, ${data.completo}`);
  link.append(card);
  return link;
}

// Busca os eventos na API e insere os cards na página
async function carregarEventos() {
  const lista = document.getElementById('lista-eventos');
  const mensagem = document.getElementById('mensagem-eventos');

  const resposta = await api('GET', '/api/eventos');

  if (!resposta.ok) {
    mensagem.textContent = 'Não foi possível carregar a programação. Tente novamente mais tarde.';
    mensagem.classList.add('erro');
    return;
  }

  const eventos = resposta.dados;
  if (eventos.length === 0) {
    mensagem.textContent = 'Nenhum evento programado no momento.';
    return;
  }

  mensagem.hidden = true;
  eventos.forEach(evento => lista.append(criarCard(evento)));
}

// Status da API no rodapé
async function verificarApi() {
  const elemento = document.getElementById('status-api');
  const resposta = await api('GET', '/api/saude');

  if (resposta.ok) {
    elemento.textContent = `● ${resposta.dados.mensagem}`;
    elemento.classList.add('ok');
  } else {
    elemento.textContent = '● Não foi possível conectar à API';
    elemento.classList.add('erro');
  }
}

carregarSessao();
carregarEventos();
verificarApi();
