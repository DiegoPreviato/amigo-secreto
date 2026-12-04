# 🎁 amigo-secreto

Sorteio de amigo secreto para a família, com links individuais enviados pelo WhatsApp.
Ninguém fica sabendo quem tirou quem, **nem quem organiza**.

## Como funciona

No topo da página, escolha o modo:
- **😊 Simples**: a pessoa clica no link e já vê quem tirou. Não tem cadastro, então funciona bem para idosos.
  Quem abrir o link vê o resultado, por isso cada link deve ir só para a pessoa certa.
- **🔒 Com palavra secreta**: tem o passo 2 abaixo. Dá para deixar algumas pessoas sem código, e elas recebem um link simples.

1. **Participantes**: o organizador digita a lista de nomes, um por linha.
2. **Palavras secretas** (recomendado): cada pessoa recebe um link de cadastro, cria uma palavra secreta
   e devolve um código (`AS1-...`) pelo WhatsApp. O organizador cola os códigos.
3. **Sortear**: o sorteio gera um link para cada pessoa. Ao abrir, a pessoa digita a palavra secreta e vê quem tirou.

### Regras do sorteio
- Ninguém tira a si mesmo.
- Funciona como os papeizinhos: cada nome sorteado **sai do pote**, então ninguém é tirado duas vezes.
- Cada pessoa é tirada por exatamente uma outra.
- Se o último a tirar só tiver o próprio nome no pote, o sorteio é refeito do zero, igual na vida real.

### Por que é secreto
- Tudo roda no navegador e não existe servidor nem banco de dados.
- Os dados do link ficam depois do `#`, e essa parte nunca é enviada ao servidor.
- O código de cadastro leva uma chave pública e a chave privada trancada com a palavra secreta
  (ECDH P-256 + PBKDF2 + AES-GCM). O organizador cria o link usando a chave pública, e só quem
  sabe a palavra consegue abrir.
- O resultado nunca aparece para o organizador e é descartado assim que os links são gerados.
- Quem ficar sem palavra secreta recebe um link simples, que abre sem senha.

### Limitações
- Se alguém esquecer a palavra, não há como recuperar. Será preciso refazer o cadastro dessa pessoa e sortear de novo,
  e mandar os novos links para todo mundo.
- Sortear de novo **não** invalida os links antigos: cada link carrega o próprio resultado, então um link antigo
  continua mostrando o sorteio antigo. Se precisar sortear de novo, peça para todos apagarem os links antigos.
- A lista e os códigos ficam salvos só no navegador do organizador.

## Publicar no GitHub Pages
1. Envie os arquivos para o GitHub (`git push`).
2. No repositório, abra **Settings → Pages → Build and deployment**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Depois de 1 ou 2 minutos, o site fica em `https://<usuario>.github.io/amigo-secreto/`.

Abra esse endereço para organizar o sorteio. Os links de cadastro e de resultado são gerados a partir dele.
