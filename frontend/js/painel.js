// Painel do organizador (e de moderação, para o admin)
const mensagemPainel = document.getElementById('mensagem');
const listaEventos = document.getElementById('lista-eventos');
const secaoForm = document.getElementById('secao-form');
const formEvento = document.getElementById('form-evento');
const mensagemForm = document.getElementById('mensagem-form');
const secaoInscritos = document.getElementById('secao-inscritos');
const termoFilme = document.getElementById('termo-filme');
const resultadosFilme = document.getElementById('resultados-filme');
const mensagemFilme = document.getElementById('mensagem-filme');
const previewImagem = document.getElementById('preview-imagem');

let eventoEmEdicao = null;   // null = criando um evento novo

// ---------- Início ----------

async function iniciarPainel() {
  const usuario = await exigirLogin();
  if (!usuario) return;

  // O backend também bloqueia (403), mas aqui evitamos mostrar uma tela inútil
  if (!['organizador', 'admin'].includes(usuario.perfil)) {
    const aviso = criarElemento('section', 'nao-encontrado');
    aviso.append(
      criarElemento('h1', null, 'Área para organizadores'),
      criarElemento('p', 'vazio', 'Sua conta é de participante. Para divulgar eventos, crie uma conta de organizador.'),
      criarLink('/#eventos', 'Ver a programação', 'botao')
    );
    document.getElementById('conteudo-painel').replaceChildren(aviso);
    return;
  }

  if (usuario.perfil === 'admin') {
    document.getElementById('chamada-painel').textContent = 'Administração';
    document.getElementById('titulo-painel').textContent = 'Painel de moderação';
    document.getElementById('subtitulo-painel').textContent = 'Você vê e pode moderar todos os eventos da plataforma.';
    document.getElementById('titulo-lista').textContent = 'Todos os eventos';
  }

  document.getElementById('botao-novo').addEventListener('click', () => abrirFormulario(null));
  document.getElementById('botao-fechar-form').addEventListener('click', fecharFormulario);
  formEvento.addEventListener('submit', salvarEvento);

  // Busca de filme: botão ou Enter no campo (sem enviar o formulário do evento)
  document.getElementById('botao-buscar-filme').addEventListener('click', buscarFilmes);
  termoFilme.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      buscarFilmes();
    }
  });
  formEvento.imagem_url.addEventListener('input', atualizarPreview);

  await carregarCategorias();
  await carregarEventos();
}

async function carregarCategorias() {
  const resposta = await api('GET', '/api/categorias');
  const select = formEvento.categoria_id;
  select.replaceChildren(criarElemento('option', null, 'Selecione…'));
  select.firstChild.value = '';

  if (resposta.ok) {
    resposta.dados.forEach(categoria => {
      const opcao = criarElemento('option', null, categoria.nome);
      opcao.value = categoria.id;
      select.append(opcao);
    });
  }
}

// ---------- Lista de eventos ----------

async function carregarEventos() {
  const resposta = await api('GET', '/api/me/eventos');

  if (!resposta.ok) {
    listaEventos.replaceChildren(criarElemento('p', 'lista-vazia', mensagemDeErro(resposta)));
    return;
  }

  if (resposta.dados.length === 0) {
    listaEventos.replaceChildren(
      criarElemento('p', 'lista-vazia', 'Você ainda não criou nenhum evento. Clique em "+ Novo evento" para começar.')
    );
    return;
  }

  listaEventos.replaceChildren(...resposta.dados.map(criarItemEvento));
}

function etiquetaDoEvento(evento, jaPassou) {
  if (evento.status === 'cancelado') return { texto: 'Cancelado', classe: 'etiqueta-alerta' };
  if (evento.status === 'encerrado' || jaPassou) return { texto: 'Realizado', classe: 'etiqueta-neutro' };
  return { texto: 'Publicado', classe: 'etiqueta-ok' };
}

function criarItemEvento(evento) {
  const data = formatarData(evento.data_hora);
  const jaPassou = new Date(evento.data_hora) <= new Date();
  const inscritos = evento.capacidade - evento.vagas_disponiveis;
  const item = criarElemento('article', 'item-inscricao');

  const blocoData = criarElemento('div', 'item-data');
  blocoData.append(criarElemento('span', 'dia', data.dia), criarElemento('span', 'mes', data.mes));

  const info = criarElemento('div', 'item-info');
  const titulo = criarElemento('h3');
  titulo.append(criarLink(`/evento.html?id=${evento.id}`, evento.titulo));
  info.append(
    titulo,
    criarElemento('p', null, `${evento.categoria} · ${data.completo} · ${evento.local_nome}`),
    criarElemento('p', null, `${inscritos} de ${evento.capacidade} vagas preenchidas`)
  );
  if (usuarioAtual.perfil === 'admin') {
    info.append(criarElemento('p', null, `Organização: ${evento.organizador}`));
  }

  const etiqueta = etiquetaDoEvento(evento, jaPassou);
  const acoes = criarElemento('div', 'item-acoes');
  const linha = criarElemento('div', 'acoes-linha');

  if (!jaPassou && evento.status !== 'encerrado') {
    linha.append(botaoTexto('Editar', 'neutro', () => abrirFormulario(evento)));
  }
  linha.append(botaoTexto('Inscritos', 'neutro', () => verInscritos(evento)));

  if (!jaPassou && evento.status === 'publicado') {
    linha.append(botaoTexto('Cancelar evento', '', b => alterarStatus(evento, 'cancelado', b)));
  } else if (!jaPassou && evento.status === 'cancelado') {
    linha.append(botaoTexto('Republicar', 'neutro', b => alterarStatus(evento, 'publicado', b)));
  }
  linha.append(botaoTexto('Excluir', '', b => excluirEvento(evento, b)));

  acoes.append(criarElemento('span', `etiqueta ${etiqueta.classe}`, etiqueta.texto), linha);
  item.append(blocoData, info, acoes);
  return item;
}

function botaoTexto(texto, classeExtra, aoClicar) {
  const botao = criarElemento('button', `botao-texto ${classeExtra}`.trim(), texto);
  botao.type = 'button';
  botao.addEventListener('click', () => aoClicar(botao));
  return botao;
}

// ---------- Ações de cada evento ----------

// PATCH /api/eventos/:id/status
async function alterarStatus(evento, status, botao) {
  botao.disabled = true;
  const resposta = await api('PATCH', `/api/eventos/${evento.id}/status`, { status });

  if (!resposta.ok) {
    botao.disabled = false;
    mostrarMensagem(mensagemPainel, 'erro', mensagemDeErro(resposta), resposta.dados?.detalhes);
    return;
  }

  await carregarEventos();
  const texto = status === 'cancelado'
    ? `"${evento.titulo}" foi cancelado. Os inscritos verão o aviso na página do evento.`
    : `"${evento.titulo}" foi publicado novamente.`;
  mostrarMensagem(mensagemPainel, 'sucesso', texto);
}

// DELETE /api/eventos/:id — pede confirmação com um segundo clique
async function excluirEvento(evento, botao) {
  if (botao.dataset.confirmar !== 'sim') {
    botao.dataset.confirmar = 'sim';
    botao.textContent = 'Clique de novo para excluir';
    setTimeout(() => {
      botao.dataset.confirmar = '';
      botao.textContent = 'Excluir';
    }, 4000);
    return;
  }

  botao.disabled = true;
  const resposta = await api('DELETE', `/api/eventos/${evento.id}`);

  if (!resposta.ok) {
    // 409: organizador não pode excluir evento com inscritos (deve cancelar)
    botao.disabled = false;
    botao.textContent = 'Excluir';
    mostrarMensagem(mensagemPainel, 'erro', mensagemDeErro(resposta));
    return;
  }

  secaoInscritos.hidden = true;
  await carregarEventos();
  mostrarMensagem(mensagemPainel, 'sucesso', `"${evento.titulo}" foi excluído.`);
}

// GET /api/eventos/:id/inscritos
async function verInscritos(evento) {
  const resposta = await api('GET', `/api/eventos/${evento.id}/inscritos`);

  if (!resposta.ok) {
    mostrarMensagem(mensagemPainel, 'erro', mensagemDeErro(resposta));
    return;
  }

  const { total_inscritos, inscritos } = resposta.dados;

  const cabecalho = criarElemento('div', 'cabecalho-inscritos');
  cabecalho.append(
    criarElemento('h2', null, `Inscritos: ${evento.titulo}`),
    botaoTexto('Fechar', 'neutro', () => { secaoInscritos.hidden = true; })
  );

  const resumo = criarElemento('p', 'lista-vazia',
    `${total_inscritos} de ${evento.capacidade} vagas preenchidas.`);

  const partes = [cabecalho, resumo];

  if (inscritos.length > 0) {
    const tabela = criarElemento('table', 'tabela-inscritos');
    const thead = criarElemento('thead');
    const linhaTitulo = criarElemento('tr');
    ['Nome', 'Email', 'Inscrito em'].forEach(t => linhaTitulo.append(criarElemento('th', null, t)));
    thead.append(linhaTitulo);

    const tbody = criarElemento('tbody');
    inscritos.forEach(pessoa => {
      const linha = criarElemento('tr');
      linha.append(
        criarElemento('td', null, pessoa.nome),
        criarElemento('td', null, pessoa.email),
        criarElemento('td', null, new Date(pessoa.inscrito_em).toLocaleString('pt-BR', {
          day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
        }))
      );
      tbody.append(linha);
    });

    tabela.append(thead, tbody);
    const rolagem = criarElemento('div', 'tabela-rolagem');
    rolagem.append(tabela);
    partes.push(rolagem);
  }

  secaoInscritos.replaceChildren(...partes);
  secaoInscritos.hidden = false;
  secaoInscritos.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Formulário de criar/editar ----------

// O <input type="datetime-local"> trabalha com "2026-12-20T19:00" no horário local
function paraInputLocal(iso) {
  const d = new Date(iso);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function abrirFormulario(evento) {
  eventoEmEdicao = evento;
  formEvento.reset();
  mensagemForm.hidden = true;

  if (evento) {
    document.getElementById('titulo-form').textContent = `Editar: ${evento.titulo}`;
    document.getElementById('botao-salvar').textContent = 'Salvar alterações';
    formEvento.titulo.value = evento.titulo;
    formEvento.categoria_id.value = evento.categoria_id;
    formEvento.data_hora.value = paraInputLocal(evento.data_hora);
    formEvento.local_nome.value = evento.local_nome;
    formEvento.capacidade.value = evento.capacidade;
    formEvento.endereco.value = evento.endereco;
    formEvento.cidade.value = evento.cidade;
    formEvento.descricao.value = evento.descricao;
    formEvento.acessibilidade.value = evento.acessibilidade || '';
    formEvento.imagem_url.value = evento.imagem_url || '';
  } else {
    document.getElementById('titulo-form').textContent = 'Novo evento';
    document.getElementById('botao-salvar').textContent = 'Publicar evento';
  }

  // Limpa a busca de filme anterior e mostra a prévia da imagem atual
  termoFilme.value = '';
  resultadosFilme.replaceChildren();
  mensagemFilme.hidden = true;
  atualizarPreview();

  secaoForm.hidden = false;
  secaoForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  termoFilme.focus({ preventScroll: true });
}

// ---------- Busca de filme (TMDB, através do nosso backend) ----------

// GET /api/filmes/busca?q=...
async function buscarFilmes() {
  const termo = termoFilme.value.trim();
  const botao = document.getElementById('botao-buscar-filme');

  mensagemFilme.hidden = true;
  botao.disabled = true;
  resultadosFilme.replaceChildren(criarElemento('p', 'lista-vazia', 'Buscando…'));

  const resposta = await api('GET', `/api/filmes/busca?q=${encodeURIComponent(termo)}`);
  botao.disabled = false;

  if (!resposta.ok) {
    // 400 (termo curto), 502 (TMDB fora do ar), 503 (token não configurado)...
    resultadosFilme.replaceChildren();
    mostrarMensagem(mensagemFilme, 'erro', mensagemDeErro(resposta));
    return;
  }

  if (resposta.dados.length === 0) {
    resultadosFilme.replaceChildren(criarElemento('p', 'lista-vazia', 'Nenhum filme encontrado com esse nome.'));
    return;
  }

  resultadosFilme.replaceChildren(...resposta.dados.map(criarOpcaoFilme));
}

function criarOpcaoFilme(filme) {
  const botao = criarElemento('button', 'filme-opcao');
  botao.type = 'button';
  botao.title = filme.titulo_original && filme.titulo_original !== filme.titulo
    ? `${filme.titulo} (${filme.titulo_original})`
    : filme.titulo;

  const poster = criarElemento('img');
  poster.src = filme.poster_url;
  poster.alt = `Pôster: ${filme.titulo}`;
  poster.loading = 'lazy';

  botao.append(poster, criarElemento('span', null, filme.ano ? `${filme.titulo} (${filme.ano})` : filme.titulo));
  botao.addEventListener('click', () => escolherFilme(filme, botao));
  return botao;
}

// Ao escolher um filme: usa o pôster e preenche o que ainda estiver vazio
function escolherFilme(filme, botao) {
  resultadosFilme.querySelectorAll('.selecionado').forEach(el => el.classList.remove('selecionado'));
  botao.classList.add('selecionado');

  formEvento.imagem_url.value = filme.poster_url;

  if (!formEvento.titulo.value.trim()) {
    formEvento.titulo.value = `Sessão: ${filme.titulo}`;
  }
  if (!formEvento.descricao.value.trim() && filme.sinopse) {
    formEvento.descricao.value = filme.sinopse;
  }
  if (!formEvento.categoria_id.value) {
    const cinema = [...formEvento.categoria_id.options].find(opcao => opcao.textContent === 'Cinema');
    if (cinema) formEvento.categoria_id.value = cinema.value;
  }

  atualizarPreview();
}

// Mostra uma miniatura da imagem escolhida (ou colada) no formulário
function atualizarPreview() {
  const url = formEvento.imagem_url.value.trim();
  previewImagem.replaceChildren();

  if (/^https?:\/\//i.test(url)) {
    const imagem = criarElemento('img');
    imagem.src = url;
    imagem.alt = 'Prévia da imagem do evento';
    imagem.addEventListener('error', () => imagem.remove());
    previewImagem.append(imagem);
  }
}

function fecharFormulario() {
  secaoForm.hidden = true;
  eventoEmEdicao = null;
}

// POST /api/eventos (novo) ou PUT /api/eventos/:id (edição)
async function salvarEvento(evento) {
  evento.preventDefault();
  const botao = document.getElementById('botao-salvar');

  const valorData = formEvento.data_hora.value;
  const dados = {
    titulo: formEvento.titulo.value,
    categoria_id: Number(formEvento.categoria_id.value),
    // Converte o horário local para ISO com fuso (ex.: 2026-12-20T22:00:00.000Z)
    data_hora: valorData ? new Date(valorData).toISOString() : '',
    local_nome: formEvento.local_nome.value,
    endereco: formEvento.endereco.value,
    cidade: formEvento.cidade.value,
    capacidade: Number(formEvento.capacidade.value),
    descricao: formEvento.descricao.value,
    acessibilidade: formEvento.acessibilidade.value || null,
    imagem_url: formEvento.imagem_url.value || null
  };

  botao.disabled = true;
  const resposta = eventoEmEdicao
    ? await api('PUT', `/api/eventos/${eventoEmEdicao.id}`, dados)
    : await api('POST', '/api/eventos', dados);
  botao.disabled = false;

  if (!resposta.ok) {
    // 400 (com a lista de campos inválidos), 403, 409 (capacidade menor que inscritos)...
    mostrarMensagem(mensagemForm, 'erro', mensagemDeErro(resposta), resposta.dados?.detalhes);
    return;
  }

  const texto = eventoEmEdicao
    ? `Alterações em "${resposta.dados.titulo}" salvas.`
    : `"${resposta.dados.titulo}" foi publicado e já aparece na programação!`;

  fecharFormulario();
  await carregarEventos();
  mostrarMensagem(mensagemPainel, 'sucesso', texto);
}

iniciarPainel();
