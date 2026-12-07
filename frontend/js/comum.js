// =====================================================
// Funções compartilhadas por todas as páginas
// (este arquivo é carregado ANTES do script de cada página)
// =====================================================

// ---------- Comunicação com a API ----------

// Faz uma requisição para a API e devolve { ok, status, dados }.
// Não lança erro para status 4xx/5xx: quem chama decide o que mostrar.
async function api(metodo, url, corpo) {
  const opcoes = { method: metodo, headers: {} };

  if (corpo !== undefined) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(corpo);
  }

  try {
    const resposta = await fetch(url, opcoes);   // o cookie do login vai junto automaticamente
    const texto = await resposta.text();         // 204 vem sem corpo
    let dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch { dados = null; }
    return { ok: resposta.ok, status: resposta.status, dados };
  } catch (erro) {
    // Servidor desligado, sem internet etc.
    return { ok: false, status: 0, dados: { erro: 'Não foi possível conectar ao servidor' } };
  }
}

// Extrai a mensagem de erro que a API devolveu
function mensagemDeErro(resposta) {
  return resposta.dados?.erro || 'Algo deu errado. Tente novamente.';
}

// ---------- DOM ----------

// Cria um elemento com classe e texto (sempre via textContent: seguro contra XSS)
function criarElemento(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function criarLink(href, texto, classe) {
  const link = criarElemento('a', classe, texto);
  link.href = href;
  return link;
}

// Mostra uma caixa de erro ou sucesso, com lista de detalhes opcional
function mostrarMensagem(elemento, tipo, texto, detalhes) {
  elemento.replaceChildren();
  elemento.className = `mensagem mensagem-${tipo}`;
  elemento.append(criarElemento('p', null, texto));

  if (detalhes && detalhes.length > 0) {
    const lista = criarElemento('ul');
    detalhes.forEach(d => lista.append(criarElemento('li', null, d)));
    elemento.append(lista);
  }

  elemento.hidden = false;
  elemento.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- Datas ----------

// Converte a data ISO da API em partes legíveis em português
function formatarData(iso) {
  const data = new Date(iso);
  return {
    dia: data.toLocaleDateString('pt-BR', { day: '2-digit' }),
    mes: data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
    completo: data.toLocaleString('pt-BR', {
      weekday: 'long', hour: '2-digit', minute: '2-digit'
    }),
    extenso: data.toLocaleString('pt-BR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    })
  };
}

// ---------- Sessão (quem está logado) ----------

let usuarioAtual = null;

// Pergunta à API quem está logado e monta o menu de acordo
async function carregarSessao() {
  const resposta = await api('GET', '/api/auth/me');
  usuarioAtual = resposta.ok ? resposta.dados : null;
  montarMenu();
  return usuarioAtual;
}

function montarMenu() {
  const menu = document.getElementById('menu');
  if (!menu) return;

  menu.replaceChildren();
  menu.append(criarLink('/#eventos', 'Programação'));

  if (!usuarioAtual) {
    menu.append(
      criarLink('/login.html', 'Entrar'),
      criarLink('/cadastro.html', 'Criar conta', 'botao-menu')
    );
    return;
  }

  menu.append(criarLink('/minhas-inscricoes.html', 'Minhas inscrições'));
  if (['organizador', 'admin'].includes(usuarioAtual.perfil)) {
    menu.append(criarLink('/painel.html', 'Painel'));
  }

  const primeiroNome = usuarioAtual.nome.split(' ')[0];
  menu.append(criarElemento('span', 'menu-usuario', `Olá, ${primeiroNome}`));

  const sair = criarElemento('button', 'botao-sair', 'Sair');
  sair.type = 'button';
  sair.addEventListener('click', async () => {
    await api('POST', '/api/auth/logout');   // servidor apaga o cookie
    window.location.href = '/';
  });
  menu.append(sair);
}

// Para páginas que exigem login: se não houver sessão, manda para o login e volta depois
async function exigirLogin() {
  const usuario = await carregarSessao();
  if (!usuario) {
    const voltar = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/login.html?voltar=${voltar}`;
  }
  return usuario;
}

// Destino seguro após o login: só caminhos internos (evita redirecionar para outro site)
function destinoAposLogin() {
  const voltar = new URLSearchParams(window.location.search).get('voltar');
  return voltar && voltar.startsWith('/') && !voltar.startsWith('//') ? voltar : '/';
}
