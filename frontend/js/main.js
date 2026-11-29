// ---------- Utilitários ----------

// Cria um elemento HTML com classe e texto (sempre via textContent: seguro contra XSS)
function criarElemento(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

// Converte a data ISO da API em partes legíveis em português
function formatarData(iso) {
  const data = new Date(iso);
  return {
    dia: data.toLocaleDateString('pt-BR', { day: '2-digit' }),
    mes: data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
    completo: data.toLocaleString('pt-BR', {
      weekday: 'long', hour: '2-digit', minute: '2-digit'
    })
  };
}

// ---------- Programação ----------

// Monta o card de um evento
function criarCard(evento) {
  const data = formatarData(evento.data_hora);
  const card = criarElemento('article', 'card');

  const capa = criarElemento('div', 'card-capa');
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
  return card;
}

// Busca os eventos na API e insere os cards na página
async function carregarEventos() {
  const lista = document.getElementById('lista-eventos');
  const mensagem = document.getElementById('mensagem-eventos');

  try {
    const resposta = await fetch('/api/eventos');
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

    const eventos = await resposta.json();

    if (eventos.length === 0) {
      mensagem.textContent = 'Nenhum evento programado no momento.';
      return;
    }

    mensagem.hidden = true;
    eventos.forEach(evento => lista.append(criarCard(evento)));
  } catch (erro) {
    mensagem.textContent = 'Não foi possível carregar a programação. Tente novamente mais tarde.';
    mensagem.classList.add('erro');
  }
}

// ---------- Status da API (rodapé) ----------

async function verificarApi() {
  const elemento = document.getElementById('status-api');
  try {
    const resposta = await fetch('/api/saude');
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const dados = await resposta.json();
    elemento.textContent = `● ${dados.mensagem}`;
    elemento.classList.add('ok');
  } catch (erro) {
    elemento.textContent = '● Não foi possível conectar à API';
    elemento.classList.add('erro');
  }
}

carregarEventos();
verificarApi();