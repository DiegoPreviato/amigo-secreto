(function () {
  'use strict';
  const A = window.AmigoSecreto;
  const $ = (id) => document.getElementById(id);
  const CHAVE = 'amigoSecreto.v1';
  const BASE = location.href.split('#')[0];

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wa = (texto) => 'https://wa.me/?text=' + encodeURIComponent(texto);

  async function copiar(texto, botao) {
    try { await navigator.clipboard.writeText(texto); }
    catch {
      const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t);
      t.select(); document.execCommand('copy'); t.remove();
    }
    if (botao) { const o = botao.textContent; botao.textContent = 'Copiado!'; setTimeout(() => (botao.textContent = o), 1500); }
  }

  // ---------- estado do organizador (só no navegador dele) ----------
  function carregar() {
    try { return JSON.parse(localStorage.getItem(CHAVE)) || { nomes: [], codigos: {}, links: null }; }
    catch { return { nomes: [], codigos: {}, links: null }; }
  }
  function salvar(e) { try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch { /* sem armazenamento */ } }
  let estado = carregar();
  if (!estado.modo) estado.modo = Object.keys(estado.codigos || {}).length ? 'palavra' : 'simples';
  const modoPalavra = () => estado.modo === 'palavra';
  const codigoUsado = (n) => (modoPalavra() && estado.codigos[n]) || null;

  // ---------- roteamento ----------
  function rota() {
    const h = new URLSearchParams(location.hash.slice(1));
    ['tela-organizador', 'tela-cadastro', 'tela-revelar'].forEach((t) => $(t).classList.add('hidden'));
    if (h.get('r')) return telaRevelar(h.get('r'), h.get('p') || '');
    if (h.get('c')) return telaCadastro(h.get('c'));
    telaOrganizador();
  }
  window.addEventListener('hashchange', rota);

  // ================= ORGANIZADOR =================
  function telaOrganizador() {
    $('tela-organizador').classList.remove('hidden');
    $('nomes').value = estado.nomes.join('\n');
    renderModo();
    renderPalavras();
    renderSorteio();
  }

  function renderModo() {
    document.querySelectorAll('.modo').forEach((b) => b.classList.toggle('ativo', b.dataset.modo === estado.modo));
    $('num-sorteio').textContent = modoPalavra() ? '3' : '2';
  }

  document.querySelectorAll('.modo').forEach((b) => (b.onclick = () => {
    if (b.dataset.modo === estado.modo) return;
    if (estado.links && !confirm('Já existe um sorteio feito. Trocar o modo descarta esse sorteio e será preciso sortear de novo (os links antigos continuam abrindo o resultado antigo). Continuar?')) return;
    estado.modo = b.dataset.modo;
    estado.links = null;
    salvar(estado);
    renderModo();
    renderPalavras();
    renderSorteio();
  }));

  $('salvar-nomes').onclick = () => {
    const vistos = new Set();
    const nomes = [];
    for (const linha of $('nomes').value.split('\n')) {
      const n = linha.trim().replace(/\s+/g, ' ');
      if (!n) continue;
      const k = n.toLowerCase();
      if (vistos.has(k)) { $('erro-nomes').textContent = `O nome "${n}" está repetido. Use nomes diferentes (ex.: "João Pai" e "João Filho").`; return; }
      vistos.add(k); nomes.push(n);
    }
    if (nomes.length < 3) { $('erro-nomes').textContent = 'Informe pelo menos 3 pessoas.'; return; }
    $('erro-nomes').textContent = '';
    if (estado.links && nomes.join('|') !== estado.nomes.join('|') &&
        !confirm('A lista mudou. O sorteio anterior será descartado e será preciso sortear de novo. Continuar?')) return;
    if (nomes.join('|') !== estado.nomes.join('|')) estado.links = null;
    const codigos = {};
    for (const n of nomes) if (estado.codigos[n]) codigos[n] = estado.codigos[n];
    estado = { modo: estado.modo, nomes, codigos, links: estado.links };
    salvar(estado);
    renderPalavras();
    renderSorteio();
  };

  function renderPalavras() {
    $('card-palavras').classList.toggle('hidden', estado.nomes.length === 0 || !modoPalavra());
    $('lista-palavras').innerHTML = estado.nomes.map((n, i) => {
      const link = BASE + '#c=' + encodeURIComponent(n);
      const msg = `Oi, ${n}! 🎁 Amigo secreto da família: crie sua palavra secreta neste link e me mande o código que aparecer:\n${link}`;
      const tem = !!estado.codigos[n];
      return `<div class="pessoa">
        <strong>${esc(n)}</strong>
        <span class="tag ${tem ? 'ok' : 'no'}" id="tag-${i}">${tem ? '✓ código recebido' : 'aguardando código'}</span>
        <div class="row">
          <a class="btn wa" target="_blank" rel="noopener" href="${esc(wa(msg))}">Enviar link de cadastro</a>
          <button class="sec" data-copiar="${esc(link)}">Copiar link</button>
        </div>
        <div class="row"><input class="code" data-codigo="${i}" placeholder="Cole aqui o código AS1-... recebido" value="${esc(estado.codigos[n] || '')}"></div>
        <div class="erro" id="erro-cod-${i}"></div>
      </div>`;
    }).join('');

    $('lista-palavras').querySelectorAll('[data-copiar]').forEach((b) => (b.onclick = () => copiar(b.dataset.copiar, b)));
    $('lista-palavras').querySelectorAll('[data-codigo]').forEach((inp) => {
      inp.oninput = async () => {
        const i = +inp.dataset.codigo, n = estado.nomes[i], v = inp.value.trim();
        const tag = $('tag-' + i), err = $('erro-cod-' + i);
        if (!v) { delete estado.codigos[n]; err.textContent = ''; tag.className = 'tag no'; tag.textContent = 'aguardando código'; }
        else {
          try {
            await A.lerCodigo(v);
            estado.codigos[n] = v; err.textContent = ''; tag.className = 'tag ok'; tag.textContent = '✓ código recebido';
          } catch (e) {
            delete estado.codigos[n]; err.textContent = e.message; tag.className = 'tag no'; tag.textContent = 'aguardando código';
          }
        }
        salvar(estado);
        renderResumo();
      };
    });
  }

  function renderResumo() {
    if (!modoPalavra()) {
      $('resumo-sorteio').innerHTML = `${estado.nomes.length} participantes, modo simples. Cada pessoa recebe um link que já mostra o resultado. ` +
        'Por isso, <b>não abra os links dos outros</b> e envie cada um só para a pessoa certa.';
      return;
    }
    const com = estado.nomes.filter((n) => estado.codigos[n]).length;
    const sem = estado.nomes.length - com;
    $('resumo-sorteio').innerHTML = `${estado.nomes.length} participantes: <b>${com}</b> com palavra secreta` +
      (sem ? `, <b>${sem}</b> sem. Quem estiver sem palavra recebe um link simples, e qualquer pessoa que abrir esse link vê o resultado.` : '.');
  }

  function renderSorteio() {
    $('card-sorteio').classList.toggle('hidden', estado.nomes.length === 0);
    renderResumo();
    const links = estado.links;
    $('sortear').textContent = links ? '🎲 Sortear de novo' : '🎲 Sortear';
    if (!links) { $('lista-links').innerHTML = ''; return; }
    $('lista-links').innerHTML = '<p class="muted" style="margin-top:16px">Sorteio feito! Envie cada link <b>só para a pessoa indicada</b>. Você não sabe e não vai saber quem tirou quem 😉</p>' +
      estado.nomes.map((n) => {
        const l = links[n];
        const msg = `Oi, ${n}! 🎁 Saiu o sorteio do amigo secreto da família. Clique para ver quem você tirou` +
          (l.protegido ? ' (vai pedir a sua palavra secreta)' : '') + `:\n${l.url}`;
        return `<div class="pessoa">
          <strong>${esc(n)}</strong>
          <span class="tag ${l.protegido ? 'ok' : 'no'}">${l.protegido ? '🔒 com palavra' : 'sem palavra'}</span>
          <div class="row">
            <a class="btn wa" target="_blank" rel="noopener" href="${esc(wa(msg))}">Enviar pelo WhatsApp</a>
            <button class="sec" data-copiar="${esc(l.url)}">Copiar link</button>
          </div>
        </div>`;
      }).join('');
    $('lista-links').querySelectorAll('[data-copiar]').forEach((b) => (b.onclick = () => copiar(b.dataset.copiar, b)));
  }

  $('sortear').onclick = async () => {
    if (estado.links && !confirm('Atenção: os links já enviados continuam abrindo o resultado ANTIGO. Se sortear de novo, avise todo mundo para apagar os links antigos e usar só os novos. Continuar?')) return;
    const sem = estado.nomes.filter((n) => !estado.codigos[n]);
    if (modoPalavra() && sem.length && !estado.links &&
        !confirm(`${sem.length} pessoa(s) estão sem palavra secreta (${sem.join(', ')}). O link dessas pessoas abre sem senha. Sortear assim mesmo?`)) return;
    $('erro-sorteio').textContent = '';
    $('sortear').disabled = true;
    try {
      let resultado = A.sortear(estado.nomes);
      const links = {};
      for (const n of estado.nomes) {
        const cod = codigoUsado(n);
        const selado = await A.selar(resultado[n], n, cod);
        links[n] = { url: BASE + '#r=' + selado + '&p=' + encodeURIComponent(n), protegido: !!cod };
      }
      resultado = null; // o resultado em texto puro é descartado e só os links ficam
      estado.links = links;
      salvar(estado);
      renderSorteio();
    } catch (e) {
      $('erro-sorteio').textContent = 'Erro: ' + e.message;
    } finally {
      $('sortear').disabled = false;
    }
  };

  $('recomecar').onclick = () => {
    if (!confirm('Apagar a lista, os códigos e o sorteio deste navegador?')) return;
    estado = { modo: estado.modo, nomes: [], codigos: {}, links: null };
    salvar(estado);
    telaOrganizador();
  };

  // ================= CADASTRO =================
  function telaCadastro(nome) {
    $('tela-cadastro').classList.remove('hidden');
    document.querySelectorAll('.cad-nome').forEach((e) => (e.textContent = nome));
    $('cad-gerar').onclick = async () => {
      const p1 = $('cad-p1').value, p2 = $('cad-p2').value;
      if (p1.trim().length < 4) { $('cad-erro').textContent = 'Use pelo menos 4 letras.'; return; }
      if (p1.trim().toLowerCase() !== p2.trim().toLowerCase()) { $('cad-erro').textContent = 'As palavras não são iguais.'; return; }
      $('cad-erro').textContent = '';
      $('cad-gerar').disabled = true; $('cad-gerar').textContent = 'Gerando...';
      try {
        const codigo = await A.criarCodigo(p1);
        $('cad-codigo').textContent = codigo;
        $('cad-wa').href = wa(`Meu código do amigo secreto (${nome}):\n${codigo}`);
        $('cad-copiar').onclick = () => copiar(codigo, $('cad-copiar'));
        $('cad-form').classList.add('hidden');
        $('cad-ok').classList.remove('hidden');
      } catch (e) {
        $('cad-erro').textContent = 'Erro: ' + e.message;
        $('cad-gerar').disabled = false; $('cad-gerar').textContent = 'Criar meu código';
      }
    };
  }

  // ================= REVELAR =================
  function telaRevelar(selado, nome) {
    $('tela-revelar').classList.remove('hidden');
    document.querySelectorAll('.rev-nome').forEach((e) => (e.textContent = nome));
    let protegido;
    try { protegido = A.precisaPalavra(selado); }
    catch { $('rev-erro').textContent = 'Link inválido ou incompleto. Peça o link de novo.'; $('rev-abrir').disabled = true; return; }
    $('rev-palavra-box').classList.toggle('hidden', !protegido);
    $('rev-sem-palavra').classList.toggle('hidden', protegido);

    const abrir = async () => {
      $('rev-erro').textContent = '';
      $('rev-abrir').disabled = true; $('rev-abrir').textContent = 'Abrindo...';
      try {
        const sorteado = await A.abrir(selado, nome, $('rev-palavra').value);
        $('rev-resultado').textContent = sorteado;
        $('rev-form').classList.add('hidden');
        $('rev-ok').classList.remove('hidden');
      } catch (e) {
        $('rev-erro').textContent = e.message === 'PALAVRA_ERRADA'
          ? 'Palavra secreta incorreta. Tente de novo.'
          : 'Não foi possível abrir. O link pode estar incompleto ou ter sido alterado.';
      } finally {
        $('rev-abrir').disabled = false; $('rev-abrir').textContent = 'Revelar';
      }
    };
    $('rev-abrir').onclick = abrir;
    $('rev-palavra').onkeydown = (e) => { if (e.key === 'Enter') abrir(); };
    $('rev-esconder').onclick = () => {
      $('rev-ok').classList.add('hidden');
      $('rev-form').classList.remove('hidden');
      $('rev-palavra').value = '';
    };
  }

  rota();
})();
