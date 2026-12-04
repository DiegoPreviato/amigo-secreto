// Núcleo do amigo secreto: sorteio + criptografia (sem servidor).
// Funciona no navegador e no Node 19+ (para testes).
(function (root) {
  'use strict';
  const cryptoObj = root.crypto || globalThis.crypto;
  const subtle = cryptoObj.subtle;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const ITERACOES = 250000;
  const PREFIXO_CODIGO = 'AS1-';

  // ---------- utilitários ----------
  function b64u(bytes) {
    bytes = new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(str) {
    str = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    const s = atob(str);
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  function concat(...arrs) {
    const total = arrs.reduce((n, a) => n + a.length, 0);
    const out = new Uint8Array(total);
    let o = 0;
    for (const a of arrs) { out.set(new Uint8Array(a), o); o += a.length; }
    return out;
  }
  function aleatorio(n) { return cryptoObj.getRandomValues(new Uint8Array(n)); }

  // inteiro aleatório e uniforme em [0, max)
  function inteiroAleatorio(max) {
    const limite = Math.floor(0x100000000 / max) * max;
    const buf = new Uint32Array(1);
    do { cryptoObj.getRandomValues(buf); } while (buf[0] >= limite);
    return buf[0] % max;
  }
  function embaralhar(lista) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = inteiroAleatorio(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Palavra secreta: ignora maiúsculas/minúsculas, acentos e espaços nas pontas.
  function normalizarPalavra(p) {
    return String(p).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // ---------- sorteio "papelzinho" ----------
  // Cada pessoa, em ordem aleatória, tira um papel do pote. Se só sobrar o próprio
  // nome, ela devolve e tira outro. Se o último só tiver o próprio nome no pote,
  // refaz o sorteio todo, como se faria na vida real.
  function sortear(nomes) {
    if (nomes.length < 3) throw new Error('São necessárias pelo menos 3 pessoas.');
    for (let tentativa = 0; tentativa < 1000; tentativa++) {
      const pote = nomes.slice();
      const resultado = {};
      let ok = true;
      for (const pessoa of embaralhar(nomes)) {
        const papeisValidos = pote.filter((n) => n !== pessoa);
        if (papeisValidos.length === 0) { ok = false; break; }
        const papel = papeisValidos[inteiroAleatorio(papeisValidos.length)];
        pote.splice(pote.indexOf(papel), 1); // o papel sai do pote
        resultado[pessoa] = papel;
      }
      if (ok) return resultado;
    }
    throw new Error('Não foi possível concluir o sorteio.');
  }

  // ---------- criptografia ----------
  async function chaveDaPalavra(palavra, sal) {
    const base = await subtle.importKey('raw', enc.encode(normalizarPalavra(palavra)), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: sal, iterations: ITERACOES, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  }
  const EC = { name: 'ECDH', namedCurve: 'P-256' };

  // Etapa 1: participante cria a palavra secreta. O código gerado contém a chave
  // pública e a chave privada TRANCADA com a palavra (só quem sabe a palavra abre).
  async function criarCodigo(palavra) {
    const par = await subtle.generateKey(EC, true, ['deriveKey']);
    const pub = new Uint8Array(await subtle.exportKey('raw', par.publicKey)); // 65 bytes
    const jwk = await subtle.exportKey('jwk', par.privateKey);
    const d = unb64u(jwk.d); // 32 bytes
    const sal = aleatorio(16), iv = aleatorio(12);
    const chave = await chaveDaPalavra(palavra, sal);
    const trancada = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, chave, d)); // 48 bytes
    return PREFIXO_CODIGO + b64u(concat(pub, sal, iv, trancada));
  }

  async function lerCodigo(codigo) {
    const limpo = String(codigo || '').replace(/\s+/g, '');
    const i = limpo.indexOf(PREFIXO_CODIGO);
    if (i < 0) throw new Error('Código inválido.');
    let bytes;
    try { bytes = unb64u(limpo.slice(i + PREFIXO_CODIGO.length)); } catch { throw new Error('Código inválido.'); }
    if (bytes.length !== 141) throw new Error('Código incompleto ou inválido.');
    const pub = bytes.slice(0, 65);
    await subtle.importKey('raw', pub, EC, false, []); // valida a chave
    return { pub, trancada: bytes.slice(65) };
  }

  // Etapa 2: organizador sela o nome sorteado para cada pessoa.
  async function selar(nomeSorteado, nomeDono, codigo) {
    const aad = enc.encode(nomeDono);
    const iv = aleatorio(12);
    if (codigo) {
      const { pub, trancada } = await lerCodigo(codigo);
      const pubKey = await subtle.importKey('raw', pub, EC, false, []);
      const efemero = await subtle.generateKey(EC, true, ['deriveKey']);
      const chave = await subtle.deriveKey({ name: 'ECDH', public: pubKey }, efemero.privateKey,
        { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
      const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, chave, enc.encode(nomeSorteado)));
      const efPub = new Uint8Array(await subtle.exportKey('raw', efemero.publicKey));
      return b64u(concat([1], pub, trancada, efPub, iv, ct));
    }
    // sem palavra secreta: a chave vai junto no link
    const k = aleatorio(32);
    const chave = await subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, chave, enc.encode(nomeSorteado)));
    return b64u(concat([0], k, iv, ct));
  }

  function precisaPalavra(selado) { return unb64u(selado)[0] === 1; }

  async function abrir(selado, nomeDono, palavra) {
    const b = unb64u(selado);
    const aad = enc.encode(nomeDono);
    if (b[0] === 0) {
      const chave = await subtle.importKey('raw', b.slice(1, 33), 'AES-GCM', false, ['decrypt']);
      const pt = await subtle.decrypt({ name: 'AES-GCM', iv: b.slice(33, 45), additionalData: aad }, chave, b.slice(45));
      return dec.decode(pt);
    }
    if (b[0] !== 1) throw new Error('Link inválido.');
    const pub = b.slice(1, 66), sal = b.slice(66, 82), iv1 = b.slice(82, 94), trancada = b.slice(94, 142);
    const efPub = b.slice(142, 207), iv2 = b.slice(207, 219), ct = b.slice(219);
    let d;
    try {
      const chaveP = await chaveDaPalavra(palavra, sal);
      d = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: iv1 }, chaveP, trancada));
    } catch { throw new Error('PALAVRA_ERRADA'); }
    const priv = await subtle.importKey('jwk', {
      kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: b64u(d), ext: true,
    }, EC, false, ['deriveKey']);
    const efKey = await subtle.importKey('raw', efPub, EC, false, []);
    const chave = await subtle.deriveKey({ name: 'ECDH', public: efKey }, priv,
      { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: iv2, additionalData: aad }, chave, ct);
    return dec.decode(pt);
  }

  const api = { sortear, criarCodigo, lerCodigo, selar, abrir, precisaPalavra };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AmigoSecreto = api;
})(typeof window !== 'undefined' ? window : globalThis);
