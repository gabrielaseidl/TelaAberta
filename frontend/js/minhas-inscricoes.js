// Página "Minhas inscrições": próximos eventos + histórico de participações
const listaProximas = document.getElementById('lista-proximas');
const listaHistorico = document.getElementById('lista-historico');
const mensagemPagina = document.getElementById('mensagem');

// Decide a etiqueta de cada inscrição e se ela é "próxima" ou "histórico"
function situacaoDa(inscricao) {
  const jaPassou = new Date(inscricao.data_hora) <= new Date();

  if (inscricao.status_inscricao === 'cancelada') {
    return { texto: 'Você cancelou', classe: 'etiqueta-neutro', proxima: false };
  }
  if (inscricao.status_evento === 'cancelado') {
    return { texto: 'Evento cancelado', classe: 'etiqueta-alerta', proxima: false };
  }
  if (jaPassou || inscricao.status_evento === 'encerrado') {
    return { texto: 'Realizado', classe: 'etiqueta-neutro', proxima: false };
  }
  return { texto: 'Inscrição confirmada', classe: 'etiqueta-ok', proxima: true };
}

function criarItem(inscricao, situacao) {
  const data = formatarData(inscricao.data_hora);
  const item = criarElemento('article', 'item-inscricao');

  const blocoData = criarElemento('div', 'item-data');
  blocoData.append(
    criarElemento('span', 'dia', data.dia),
    criarElemento('span', 'mes', data.mes)
  );

  const info = criarElemento('div', 'item-info');
  const titulo = criarElemento('h3');
  titulo.append(criarLink(`/evento.html?id=${inscricao.evento_id}`, inscricao.titulo));
  info.append(
    titulo,
    criarElemento('p', null, `${inscricao.local_nome} · ${inscricao.cidade}`),
    criarElemento('p', null, `${inscricao.categoria} · ${data.completo}`)
  );

  const acoes = criarElemento('div', 'item-acoes');
  acoes.append(criarElemento('span', `etiqueta ${situacao.classe}`, situacao.texto));

  if (situacao.proxima) {
    const botao = criarElemento('button', 'botao-texto', 'Cancelar inscrição');
    botao.type = 'button';
    botao.addEventListener('click', () => cancelar(inscricao, botao));
    acoes.append(botao);
  }

  item.append(blocoData, info, acoes);
  return item;
}

async function cancelar(inscricao, botao) {
  botao.disabled = true;
  const resposta = await api('DELETE', `/api/eventos/${inscricao.evento_id}/inscricoes`);

  if (!resposta.ok) {
    botao.disabled = false;
    mostrarMensagem(mensagemPagina, 'erro', mensagemDeErro(resposta));
    return;
  }

  // 204: recarrega as listas (a inscrição vai para o histórico como "Você cancelou")
  await carregarInscricoes();
  mostrarMensagem(mensagemPagina, 'sucesso', `Inscrição em "${inscricao.titulo}" cancelada.`);
}

async function carregarInscricoes() {
  const resposta = await api('GET', '/api/me/inscricoes');

  if (!resposta.ok) {
    listaProximas.replaceChildren(criarElemento('p', 'lista-vazia', mensagemDeErro(resposta)));
    return;
  }

  const proximas = [];
  const historico = [];
  for (const inscricao of resposta.dados) {
    const situacao = situacaoDa(inscricao);
    (situacao.proxima ? proximas : historico).push(criarItem(inscricao, situacao));
  }

  // A API devolve da data mais nova para a mais antiga; próximas ficam na ordem cronológica
  proximas.reverse();

  if (proximas.length > 0) {
    listaProximas.replaceChildren(...proximas);
  } else {
    const vazio = criarElemento('p', 'lista-vazia', 'Você não tem inscrições em eventos futuros. ');
    vazio.append(criarLink('/#eventos', 'Ver a programação'));
    listaProximas.replaceChildren(vazio);
  }

  listaHistorico.replaceChildren(
    ...(historico.length > 0 ? historico : [criarElemento('p', 'lista-vazia', 'Nada por aqui ainda.')])
  );
}

// Página exige login: sem sessão, vai para o login e volta depois
exigirLogin().then(usuario => {
  if (usuario) carregarInscricoes();
});
