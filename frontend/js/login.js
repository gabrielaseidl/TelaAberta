// Página de login
const formLogin = document.getElementById('form-login');
const mensagemLogin = document.getElementById('mensagem');

// Quem já está logado não precisa ver o login
carregarSessao().then(usuario => {
  if (usuario) window.location.href = destinoAposLogin();
});

formLogin.addEventListener('submit', async (evento) => {
  evento.preventDefault();   // impede o navegador de recarregar a página

  const botao = formLogin.querySelector('button');
  botao.disabled = true;

  const resposta = await api('POST', '/api/auth/login', {
    email: formLogin.email.value,
    senha: formLogin.senha.value
  });

  botao.disabled = false;

  if (!resposta.ok) {
    // 400 (campos vazios), 401 (email/senha incorretos), 403 (conta desativada)
    mostrarMensagem(mensagemLogin, 'erro', mensagemDeErro(resposta), resposta.dados?.detalhes);
    return;
  }

  // 200: o servidor já gravou o cookie com o token
  const primeiroNome = resposta.dados.nome.split(' ')[0];
  mostrarMensagem(mensagemLogin, 'sucesso', `Que bom te ver, ${primeiroNome}! Redirecionando…`);
  setTimeout(() => { window.location.href = destinoAposLogin(); }, 800);
});
