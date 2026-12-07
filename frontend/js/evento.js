// Página de detalhe do evento: /evento.html?id=3
const idEvento = new URLSearchParams(window.location.search).get('id');
const conteudoEvento = document.getElementById('conteudo-evento');

// Carrega (ou recarrega) a página inteira. "aviso" é uma mensagem para mostrar depois de montar.
async function carregarPagina(aviso) {
  await carregarSessao();

  if (!idEvento) {
    mostrarNaoEncontrado('Nenhum evento foi informado.');
    return;
  }

  const resposta = await api('GET', `/api/eventos/${encodeURIComponent(idEvento)}`);

  if (!resposta.ok) {
    // 404 (não existe) ou 400 (id inválido) → página de "não encontrado"
    const texto = [400, 404].includes(resposta.status)
      ? 'Este evento não existe ou foi removido.'
      : mensagemDeErro(resposta);
    mostrarNaoEncontrado(texto);
    return;
  }

  const evento = resposta.dados;

  // Se estiver logado, descobre se já tem inscrição ativa neste evento
  let inscrito = false;
  if (usuarioAtual) {
    const minhas = await api('GET', '/api/me/inscricoes');
    inscrito = minhas.ok && minhas.dados.some(
      i => i.evento_id === evento.id && i.status_inscricao === 'ativa'
    );
  }

  renderizarEvento(evento, inscrito, aviso);
}

function mostrarNaoEncontrado(texto) {
  const secao = criarElemento('section', 'nao-encontrado');
  secao.append(
    criarElemento('h1', null, 'Evento não encontrado'),
    criarElemento('p', 'vazio', texto),
    criarLink('/#eventos', 'Ver a programação', 'botao')
  );
  conteudoEvento.replaceChildren(secao);
}

// Monta o evento no DOM (sempre com textContent: seguro contra XSS)
function renderizarEvento(evento, inscrito, aviso) {
  document.title = `${evento.titulo} · Tela Aberta`;
  const data = formatarData(evento.data_hora);

  // --- Topo escuro: textos à esquerda, pôster à direita (se houver) ---
  const topo = criarElemento('section', 'evento-topo');
  const textoTopo = criarElemento('div', 'evento-topo-texto');
  textoTopo.append(
    criarLink('/#eventos', '← Voltar para a programação', 'voltar'),
    criarElemento('p', 'chamada', evento.categoria),
    criarElemento('h1', null, evento.titulo),
    criarElemento('p', 'evento-data', data.extenso)
  );
  if (evento.status !== 'publicado') {
    textoTopo.append(criarElemento('span', 'selo', evento.status === 'cancelado' ? 'Cancelado' : 'Encerrado'));
  }
  topo.append(textoTopo);

  if (evento.imagem_url) {
    const poster = criarElemento('img', 'evento-poster');
    poster.src = evento.imagem_url;
    poster.alt = `Pôster: ${evento.titulo}`;
    poster.addEventListener('error', () => {
      poster.remove();
      topo.classList.remove('com-poster');
    });
    topo.classList.add('com-poster');
    topo.append(poster);
  }

  const partes = [topo];

  // --- Corpo: descrição + caixa lateral ---
  const corpo = criarElemento('div', 'evento-corpo');

  const descricao = criarElemento('section', 'evento-descricao');
  descricao.append(
    criarElemento('h2', null, 'Sobre o evento'),
    criarElemento('p', null, evento.descricao)
  );
  if (evento.acessibilidade) {
    descricao.append(
      criarElemento('h2', null, 'Acessibilidade'),
      criarElemento('p', null, evento.acessibilidade)
    );
  }

  const info = criarElemento('aside', 'evento-info');
  const lista = criarElemento('dl');
  adicionarInfo(lista, 'Quando', data.extenso);
  adicionarInfo(lista, 'Onde', evento.local_nome, `${evento.endereco}, ${evento.cidade}`);
  adicionarInfo(lista, 'Organização', evento.organizador);

  const vagas = evento.vagas_disponiveis;
  const ddVagas = adicionarInfo(
    lista, 'Vagas',
    vagas > 0 ? `${vagas} de ${evento.capacidade}` : 'Esgotado'
  );
  ddVagas.classList.add('vagas-destaque');
  if (vagas <= 0) ddVagas.classList.add('esgotado');

  info.append(lista, criarAreaInscricao(evento, inscrito, aviso));
  corpo.append(descricao, info);
  partes.push(corpo);

  conteudoEvento.replaceChildren(...partes);
}

function adicionarInfo(lista, rotulo, valor, complemento) {
  const dd = criarElemento('dd', null, valor);
  if (complemento) dd.append(criarElemento('small', null, complemento));
  lista.append(criarElemento('dt', null, rotulo), dd);
  return dd;
}

// Botão de inscrição: muda conforme login, status, vagas e inscrição existente
function criarAreaInscricao(evento, inscrito, aviso) {
  const area = criarElemento('div', 'evento-acao');
  const mensagem = criarElemento('div');
  mensagem.hidden = true;
  mensagem.setAttribute('role', 'alert');
  area.append(mensagem);

  const jaPassou = new Date(evento.data_hora) <= new Date();

  if (evento.status === 'cancelado') {
    area.append(criarElemento('p', 'aviso', 'Este evento foi cancelado pela organização.'));
  } else if (evento.status === 'encerrado' || jaPassou) {
    area.append(criarElemento('p', 'aviso', 'Este evento já aconteceu.'));
  } else if (inscrito) {
    // Já inscrito: pode cancelar (mesmo que o evento esteja lotado)
    area.append(criarElemento('p', 'confirmado', '✓ Você está inscrito(a) neste evento'));
    const botao = criarBotao('Cancelar inscrição', 'botao botao-bloco botao-secundario');
    botao.addEventListener('click', () => executarAcao(botao, mensagem, 'DELETE', evento.id,
      'Inscrição cancelada. Sua vaga foi liberada.'));
    area.append(botao);
  } else if (evento.vagas_disponiveis <= 0) {
    // Lotado: vale para todo mundo, logado ou não
    const botao = criarBotao('Esgotado', 'botao botao-bloco');
    botao.disabled = true;
    area.append(botao);
  } else if (!usuarioAtual) {
    // Não logado: manda para o login e volta para cá depois
    const voltar = encodeURIComponent(window.location.pathname + window.location.search);
    area.append(criarLink(`/login.html?voltar=${voltar}`, 'Entre para se inscrever', 'botao botao-bloco'));
  } else {
    const botao = criarBotao('Quero me inscrever', 'botao botao-bloco');
    botao.addEventListener('click', () => executarAcao(botao, mensagem, 'POST', evento.id,
      'Inscrição confirmada! Você encontra seus eventos em "Minhas inscrições".'));
    area.append(botao);
  }

  if (aviso) mostrarMensagem(mensagem, aviso.tipo, aviso.texto);
  return area;
}

function criarBotao(texto, classe) {
  const botao = criarElemento('button', classe, texto);
  botao.type = 'button';
  return botao;
}

// Inscreve (POST) ou cancela (DELETE) e recarrega a página com o resultado
async function executarAcao(botao, mensagem, metodo, eventoId, textoSucesso) {
  botao.disabled = true;
  const resposta = await api(metodo, `/api/eventos/${eventoId}/inscricoes`);

  if (!resposta.ok) {
    // 401 (sessão expirou), 409 (esgotado, duplicada, encerrado), 404...
    botao.disabled = false;
    mostrarMensagem(mensagem, 'erro', mensagemDeErro(resposta));
    return;
  }

  // 201 ou 204: recarrega para atualizar vagas e botão
  await carregarPagina({ tipo: 'sucesso', texto: textoSucesso });
}

carregarPagina();
