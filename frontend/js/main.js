// Página inicial: programação de eventos com busca e filtros
// (usa api, criarElemento, criarLink, formatarData e carregarSessao do comum.js)

const formFiltros = document.getElementById('filtros');
const areaCategorias = document.getElementById('categorias');
const listaEventos = document.getElementById('lista-eventos');
const mensagemEventos = document.getElementById('mensagem-eventos');

let categoriaSelecionada = '';   // '' = todas
let numeroDaBusca = 0;           // evita que uma resposta antiga sobrescreva uma nova

// ---------- Card de evento ----------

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
    criarElemento('p', 'card-local', `${evento.local_nome}, ${evento.cidade}`)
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

// ---------- Filtros ----------

// Monta a query string a partir dos filtros: ?busca=...&cidade=...&data=...&categoria=...
function montarFiltros() {
  const parametros = new URLSearchParams();
  const busca = formFiltros.busca.value.trim();
  const cidade = formFiltros.cidade.value.trim();
  const data = formFiltros.data.value;   // AAAA-MM-DD, o formato que a API espera

  if (busca) parametros.set('busca', busca);
  if (cidade) parametros.set('cidade', cidade);
  if (data) parametros.set('data', data);
  if (categoriaSelecionada) parametros.set('categoria', categoriaSelecionada);
  return parametros;
}

function temFiltroAtivo() {
  return montarFiltros().toString() !== '';
}

function limparFiltros() {
  formFiltros.reset();
  categoriaSelecionada = '';
  areaCategorias.querySelectorAll('.chip').forEach(chip => {
    chip.setAttribute('aria-pressed', String(chip.dataset.id === ''));
  });
  carregarEventos();
}

// Botões de categoria ("Tudo", "Cinema", "Oficinas"...), vindos de GET /api/categorias
async function carregarCategorias() {
  const resposta = await api('GET', '/api/categorias');
  if (!resposta.ok) return;   // sem categorias, a busca e a data continuam funcionando

  const opcoes = [{ id: '', nome: 'Tudo' }, ...resposta.dados];
  const chips = opcoes.map(categoria => {
    const chip = criarElemento('button', 'chip', categoria.nome);
    chip.type = 'button';
    chip.dataset.id = String(categoria.id);
    chip.setAttribute('aria-pressed', String(categoria.id === ''));
    chip.addEventListener('click', () => {
      categoriaSelecionada = chip.dataset.id;
      areaCategorias.querySelectorAll('.chip').forEach(outro => {
        outro.setAttribute('aria-pressed', String(outro === chip));
      });
      carregarEventos();
    });
    return chip;
  });

  areaCategorias.replaceChildren(...chips);
}

// ---------- Programação ----------

async function carregarEventos() {
  const minhaBusca = ++numeroDaBusca;
  const parametros = montarFiltros();
  const url = parametros.toString() ? `/api/eventos?${parametros}` : '/api/eventos';

  const resposta = await api('GET', url);
  if (minhaBusca !== numeroDaBusca) return;   // chegou uma busca mais nova enquanto esta carregava

  mensagemEventos.classList.remove('erro');

  if (!resposta.ok) {
    listaEventos.replaceChildren();
    mensagemEventos.textContent = mensagemDeErro(resposta);
    mensagemEventos.classList.add('erro');
    mensagemEventos.hidden = false;
    return;
  }

  const eventos = resposta.dados;

  if (eventos.length === 0) {
    listaEventos.replaceChildren();
    if (temFiltroAtivo()) {
      mensagemEventos.replaceChildren('Nenhum evento encontrado com esses filtros.');
      const limpar = criarElemento('button', 'botao-texto', 'Limpar filtros');
      limpar.type = 'button';
      limpar.addEventListener('click', limparFiltros);
      mensagemEventos.append(limpar);
    } else {
      mensagemEventos.textContent = 'Nenhum evento programado no momento.';
    }
    mensagemEventos.hidden = false;
    return;
  }

  mensagemEventos.hidden = true;
  listaEventos.replaceChildren(...eventos.map(criarCard));
}

// Busca e cidade: espera a pessoa parar de digitar (300 ms) antes de consultar a API
let temporizador;
formFiltros.addEventListener('input', (evento) => {
  if (evento.target.name === 'data') return;
  clearTimeout(temporizador);
  temporizador = setTimeout(carregarEventos, 300);
});
formFiltros.data.addEventListener('change', carregarEventos);
formFiltros.addEventListener('submit', (evento) => {
  evento.preventDefault();   // Enter não recarrega a página
  carregarEventos();
});

// ---------- Status da API (rodapé) ----------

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
carregarCategorias();
carregarEventos();
verificarApi();
