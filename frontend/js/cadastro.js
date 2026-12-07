// Página de cadastro
const formCadastro = document.getElementById('form-cadastro');
const mensagemCadastro = document.getElementById('mensagem');

carregarSessao().then(usuario => {
  if (usuario) window.location.href = '/';
});

formCadastro.addEventListener('submit', async (evento) => {
  evento.preventDefault();

  const botao = formCadastro.querySelector('button');
  botao.disabled = true;

  const dados = {
    nome: formCadastro.nome.value,
    email: formCadastro.email.value,
    senha: formCadastro.senha.value,
    perfil: formCadastro.perfil.value
  };

  // 1. Cria a conta
  const resposta = await api('POST', '/api/auth/cadastro', dados);

  if (!resposta.ok) {
    // 400 (dados inválidos, com lista de detalhes) ou 409 (email já cadastrado)
    botao.disabled = false;
    mostrarMensagem(mensagemCadastro, 'erro', mensagemDeErro(resposta), resposta.dados?.detalhes);
    return;
  }

  // 2. Conta criada (201): já faz o login para a pessoa não digitar tudo de novo
  await api('POST', '/api/auth/login', { email: dados.email, senha: dados.senha });

  mostrarMensagem(mensagemCadastro, 'sucesso', 'Conta criada com sucesso! Redirecionando…');
  setTimeout(() => { window.location.href = '/'; }, 1000);
});
