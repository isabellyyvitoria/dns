'use strict';

/* Consulta DNS — registros públicos via DNS over HTTPS (Cloudflare e Google).
   A parte de cima são funções puras (testáveis); a de baixo é a interface. */

const TIPOS = {
  A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, CAA: 257
};
const NOMES_POR_CODIGO = {};
for (const [nome, codigo] of Object.entries(TIPOS)) NOMES_POR_CODIGO[codigo] = nome;

const RESOLVEDORES = {
  cloudflare: {
    nome: 'Cloudflare (1.1.1.1)',
    url: (dominio, tipo) =>
      'https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(dominio) + '&type=' + tipo
  },
  google: {
    nome: 'Google (8.8.8.8)',
    url: (dominio, tipo) =>
      'https://dns.google/resolve?name=' + encodeURIComponent(dominio) + '&type=' + tipo
  }
};

const ESSENCIAIS = ['A', 'AAAA', 'MX', 'TXT', 'NS'];

/* Limpa o que a pessoa colou: tira protocolo, caminho, porta e espaços.
   Devolve { dominio } ou { erro }. IP vira nome reverso para consulta PTR. */
function normalizarDominio(entrada) {
  let texto = String(entrada || '').trim().toLowerCase();
  if (!texto) return { erro: 'Digite um domínio para consultar.' };
  texto = texto.replace(/^[a-z][a-z0-9+.-]*:\/\//, ''); // https://
  texto = texto.split('/')[0].split('?')[0].split('#')[0];
  texto = texto.replace(/:\d+$/, ''); // porta
  texto = texto.replace(/\.$/, ''); // ponto final
  if (!texto) return { erro: 'Não sobrou um domínio válido depois da limpeza.' };

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(texto)) {
    const octetos = texto.split('.').map(Number);
    if (octetos.some((o) => o > 255)) return { erro: 'Esse IP não é válido: cada parte vai de 0 a 255.' };
    return { dominio: octetos.reverse().join('.') + '.in-addr.arpa', reversoDe: entrada.trim() };
  }

  // Domínio internacionalizado vira punycode (xn--...)
  try {
    texto = new URL('http://' + texto).hostname;
  } catch {
    return { erro: 'Não consegui entender esse domínio. Confira a digitação.' };
  }
  if (texto.length > 253) return { erro: 'Domínio longo demais (máximo de 253 caracteres).' };
  const rotulos = texto.split('.');
  if (rotulos.length < 2) return { erro: 'Falta a terminação do domínio, como .com ou .com.br.' };
  for (const rotulo of rotulos) {
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(rotulo) || rotulo.length > 63) {
      return { erro: 'A parte "' + rotulo + '" não é válida em um domínio.' };
    }
  }
  return { dominio: texto };
}

function formatarTtl(segundos) {
  const s = Number(segundos);
  if (!Number.isFinite(s) || s < 0) return '—';
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.round(s / 60) + ' min';
  if (s < 86400) {
    const h = s / 3600;
    return (Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')) + ' h';
  }
  const d = s / 86400;
  return (Number.isInteger(d) ? d : d.toFixed(1).replace('.', ',')) + (d === 1 ? ' dia' : ' dias');
}

/* Traduz o código de status do DNS para português simples. */
function explicarStatus(codigo) {
  switch (codigo) {
    case 0: return { situacao: 'ok', texto: 'Resposta normal.' };
    case 2: return { situacao: 'erro', texto: 'O servidor DNS falhou ao responder (SERVFAIL). Tente de novo ou troque o resolvedor.' };
    case 3: return { situacao: 'nxdomain', texto: 'Esse domínio não existe (NXDOMAIN). Confira a digitação.' };
    case 5: return { situacao: 'erro', texto: 'O resolvedor recusou a consulta (REFUSED).' };
    default: return { situacao: 'erro', texto: 'O DNS respondeu com o código ' + codigo + '.' };
  }
}

/* Interpreta a resposta JSON do resolvedor para um tipo de registro. */
function interpretarResposta(json, tipoPedido) {
  const status = explicarStatus(json && typeof json.Status === 'number' ? json.Status : -1);
  const respostas = (json && Array.isArray(json.Answer)) ? json.Answer : [];
  const registros = respostas.map((r) => ({
    nome: String(r.name || '').replace(/\.$/, ''),
    tipo: NOMES_POR_CODIGO[r.type] || ('TIPO ' + r.type),
    ttl: r.TTL,
    valor: limparValor(r.data, NOMES_POR_CODIGO[r.type])
  }));
  // MX ordenado por prioridade; o resto, alfabético
  registros.sort((a, b) => {
    if (tipoPedido === 'MX') return prioridadeMx(a.valor) - prioridadeMx(b.valor);
    return a.valor.localeCompare(b.valor);
  });
  return {
    tipo: tipoPedido,
    situacao: status.situacao,
    mensagem: status.texto,
    dnssec: Boolean(json && json.AD),
    registros: registros.filter((r) => r.tipo === tipoPedido),
    apelidos: registros.filter((r) => r.tipo !== tipoPedido)
  };
}

function limparValor(data, tipo) {
  let valor = String(data == null ? '' : data).trim();
  if (tipo === 'TXT') {
    // TXT vem entre aspas e pode vir em pedaços: "parte1" "parte2"
    const pedacos = valor.match(/"([^"]*)"/g);
    if (pedacos) valor = pedacos.map((p) => p.slice(1, -1)).join('');
  }
  if (['CNAME', 'NS', 'PTR'].includes(tipo)) valor = valor.replace(/\.$/, '');
  if (tipo === 'MX') valor = valor.replace(/\.$/, '');
  return valor;
}

function prioridadeMx(valor) {
  const m = String(valor).match(/^(\d+)\s+/);
  return m ? Number(m[1]) : 9999;
}

function ehMxNulo(valor) {
  // "0 ." é o MX nulo; depois da limpeza do ponto final sobra só "0"
  return /^0(\s+\.?)?$/.test(String(valor).trim());
}

/* Leitura rápida: conclusões diretas a partir dos resultados de um resolvedor.
   resultados: { A: interpretarResposta(...), MX: ..., TXT: ... } */
function leituraRapida(resultados) {
  const linhas = [];
  const tem = (tipo) => resultados[tipo] && resultados[tipo].registros.length > 0;

  if (Object.values(resultados).some((r) => r.situacao === 'nxdomain')) {
    linhas.push({ marca: 'atencao', texto: 'O domínio não existe no DNS público. Ou foi digitado errado, ou ainda não foi registrado/propagado.' });
    return linhas;
  }

  if (tem('A') || tem('AAAA')) {
    const ips = []
      .concat(resultados.A ? resultados.A.registros.map((r) => r.valor) : [])
      .concat(resultados.AAAA ? resultados.AAAA.registros.map((r) => r.valor) : []);
    linhas.push({ marca: 'ok', texto: 'O domínio aponta para ' + ips.join(', ') + '.' });
  } else if (resultados.A || resultados.AAAA) {
    linhas.push({ marca: 'atencao', texto: 'Sem registro A/AAAA: o domínio não aponta direto para um servidor (pode ser só e-mail ou apelido).' });
  }

  if (resultados.MX) {
    if (!tem('MX')) {
      linhas.push({ marca: 'atencao', texto: 'Sem registro MX: o domínio não recebe e-mail (ou o e-mail está configurado de outro jeito).' });
    } else if (resultados.MX.registros.every((r) => ehMxNulo(r.valor))) {
      linhas.push({ marca: 'atencao', texto: 'MX nulo: o domínio declara oficialmente que não recebe e-mail.' });
    } else {
      const servidores = resultados.MX.registros.map((r) => r.valor.replace(/^\d+\s+/, ''));
      linhas.push({ marca: 'ok', texto: 'E-mail recebido por: ' + servidores.join(', ') + '.' });
    }
  }

  if (resultados.TXT) {
    const textos = resultados.TXT.registros.map((r) => r.valor);
    const spf = textos.find((t) => /^v=spf1\b/i.test(t));
    if (spf) {
      const rigor = /-all\s*$/.test(spf) ? 'rígido (-all)' : /~all\s*$/.test(spf) ? 'suave (~all)' : 'sem regra final clara';
      linhas.push({ marca: 'ok', texto: 'SPF publicado, ' + rigor + ': ajuda a provar que o e-mail saiu de servidor autorizado.' });
    } else if (tem('MX')) {
      linhas.push({ marca: 'atencao', texto: 'Tem MX, mas não achei SPF no TXT. Sem SPF, o e-mail do domínio tem mais chance de cair em spam ou ser falsificado.' });
    }
    const verificacoes = textos.filter((t) => /^(google-site-verification|MS=|facebook-domain-verification|apple-domain-verification)/i.test(t));
    if (verificacoes.length) {
      linhas.push({ marca: 'ok', texto: verificacoes.length + ' verificação(ões) de propriedade no TXT (Google, Microsoft, Meta ou Apple).' });
    }
  }

  if (resultados.NS && tem('NS')) {
    linhas.push({ marca: 'ok', texto: 'DNS administrado por: ' + resultados.NS.registros.map((r) => r.valor).join(', ') + '.' });
  }

  const comDnssec = Object.values(resultados).some((r) => r.dnssec);
  if (comDnssec) {
    linhas.push({ marca: 'ok', texto: 'Resposta validada com DNSSEC pelo resolvedor.' });
  }
  return linhas;
}

/* Compara os valores de dois resolvedores para o mesmo tipo. */
function compararValores(a, b) {
  const conjunto = (lista) => lista.map((r) => r.valor.toLowerCase()).sort().join('|');
  return conjunto(a) === conjunto(b);
}

function montarTextoResultado(dominio, porResolvedor) {
  const linhas = ['Consulta DNS — ' + dominio, ''];
  for (const [chave, resultados] of Object.entries(porResolvedor)) {
    linhas.push('Resolvedor: ' + RESOLVEDORES[chave].nome);
    for (const tipo of Object.keys(resultados)) {
      const r = resultados[tipo];
      if (r.situacao !== 'ok') {
        linhas.push(tipo + ': ' + r.mensagem);
      } else if (!r.registros.length) {
        linhas.push(tipo + ': nenhum registro');
      } else {
        for (const reg of r.registros) {
          linhas.push(tipo + '  ' + reg.valor + '  (TTL ' + formatarTtl(reg.ttl) + ')');
        }
      }
    }
    linhas.push('');
  }
  linhas.push('Consulta feita com a ferramenta Consulta DNS, de Isabelly Santos.');
  return linhas.join('\n');
}

/* ---------------- Interface ---------------- */

if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);
  let ultimoTexto = '';
  let ultimoDominio = '';

  // Tema
  const temaSalvo = localStorage.getItem('consulta-dns-tema');
  if (temaSalvo === 'escuro') document.documentElement.dataset.tema = 'escuro';
  const atualizarBotaoTema = () => {
    $('botao-tema').textContent =
      document.documentElement.dataset.tema === 'escuro' ? 'Tema claro' : 'Tema escuro';
  };
  atualizarBotaoTema();
  $('botao-tema').addEventListener('click', () => {
    const escuro = document.documentElement.dataset.tema !== 'escuro';
    if (escuro) document.documentElement.dataset.tema = 'escuro';
    else delete document.documentElement.dataset.tema;
    localStorage.setItem('consulta-dns-tema', escuro ? 'escuro' : 'claro');
    atualizarBotaoTema();
  });

  document.querySelectorAll('.botao-exemplo').forEach((botao) => {
    botao.addEventListener('click', () => {
      $('dominio').value = botao.dataset.dominio;
      $('formulario').requestSubmit();
    });
  });

  $('marcar-todos').addEventListener('click', () => {
    document.querySelectorAll('#tipos input').forEach((c) => { c.checked = true; });
  });
  $('marcar-essenciais').addEventListener('click', () => {
    document.querySelectorAll('#tipos input').forEach((c) => { c.checked = ESSENCIAIS.includes(c.value); });
  });

  async function consultarTipo(resolvedor, dominio, tipo) {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), 8000);
    try {
      const resposta = await fetch(RESOLVEDORES[resolvedor].url(dominio, tipo), {
        headers: { accept: 'application/dns-json' },
        signal: controle.signal
      });
      if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
      return interpretarResposta(await resposta.json(), tipo);
    } finally {
      clearTimeout(relogio);
    }
  }

  function escapar(texto) {
    return String(texto).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function tabelaDoTipo(tipo, porResolvedor, comparar) {
    const chaves = Object.keys(porResolvedor);
    let html = '<h3>Registro ' + tipo + '</h3>';
    const primeiro = porResolvedor[chaves[0]][tipo];

    if (primeiro.situacao === 'nxdomain') {
      return html + '<p class="sem-registro">Domínio não existe (NXDOMAIN).</p>';
    }

    if (comparar) {
      const [a, b] = chaves.map((c) => porResolvedor[c][tipo]);
      const iguais = compararValores(a.registros, b.registros);
      if (!iguais) {
        html += '<p class="divergencia">Os resolvedores responderam diferente — pode ser propagação em andamento ou cache com TTL diferente.</p>';
      }
    }

    for (const chave of chaves) {
      const r = porResolvedor[chave][tipo];
      if (comparar) html += '<p class="nota"><strong>' + escapar(RESOLVEDORES[chave].nome) + '</strong></p>';
      if (r.situacao !== 'ok') {
        html += '<p class="sem-registro">' + escapar(r.mensagem) + '</p>';
        continue;
      }
      if (!r.registros.length) {
        html += '<p class="sem-registro">Nenhum registro ' + tipo + ' publicado.</p>';
        continue;
      }
      html += '<table><thead><tr><th>Valor</th><th>TTL</th></tr></thead><tbody>';
      for (const reg of r.registros) {
        html += '<tr><td class="valor">' + escapar(reg.valor) + '</td>' +
          '<td class="ttl">' + escapar(formatarTtl(reg.ttl)) + '</td></tr>';
      }
      html += '</tbody></table>';
      if (r.apelidos.length) {
        html += '<p class="nota">Passando por apelido (CNAME): ' +
          r.apelidos.map((x) => escapar(x.valor)).join(', ') + '</p>';
      }
    }
    return html;
  }

  function salvarHistorico(dominio) {
    let lista = [];
    try { lista = JSON.parse(localStorage.getItem('consulta-dns-historico') || '[]'); } catch { lista = []; }
    lista = [dominio].concat(lista.filter((d) => d !== dominio)).slice(0, 8);
    localStorage.setItem('consulta-dns-historico', JSON.stringify(lista));
    mostrarHistorico();
  }

  function mostrarHistorico() {
    let lista = [];
    try { lista = JSON.parse(localStorage.getItem('consulta-dns-historico') || '[]'); } catch { lista = []; }
    $('secao-historico').hidden = lista.length === 0;
    $('historico').innerHTML = lista.map((d) =>
      '<li><button type="button" data-dominio="' + escapar(d) + '">' + escapar(d) + '</button></li>'
    ).join('');
    $('historico').querySelectorAll('button').forEach((botao) => {
      botao.addEventListener('click', () => {
        $('dominio').value = botao.dataset.dominio;
        $('formulario').requestSubmit();
      });
    });
  }
  mostrarHistorico();
  $('limpar-historico').addEventListener('click', () => {
    localStorage.removeItem('consulta-dns-historico');
    mostrarHistorico();
  });

  $('formulario').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('erro').hidden = true;
    const normalizado = normalizarDominio($('dominio').value);
    if (normalizado.erro) {
      $('erro').textContent = normalizado.erro;
      $('erro').hidden = false;
      return;
    }
    const dominio = normalizado.dominio;
    let tipos = Array.from(document.querySelectorAll('#tipos input:checked')).map((c) => c.value);
    if (normalizado.reversoDe && !tipos.includes('PTR')) tipos = ['PTR'];
    if (!tipos.length) {
      $('erro').textContent = 'Marque pelo menos um tipo de registro.';
      $('erro').hidden = false;
      return;
    }
    const escolha = document.querySelector('input[name="resolvedor"]:checked').value;
    const resolvedores = escolha === 'ambos' ? ['cloudflare', 'google'] : [escolha];

    const botao = $('botao-consultar');
    botao.disabled = true;
    $('estado').textContent = 'Consultando ' + dominio + '...';
    const inicio = performance.now();

    try {
      const porResolvedor = {};
      await Promise.all(resolvedores.map(async (chave) => {
        porResolvedor[chave] = {};
        await Promise.all(tipos.map(async (tipo) => {
          try {
            porResolvedor[chave][tipo] = await consultarTipo(chave, dominio, tipo);
          } catch (e) {
            porResolvedor[chave][tipo] = {
              tipo, situacao: 'erro', dnssec: false, registros: [], apelidos: [],
              mensagem: e.name === 'AbortError'
                ? 'A consulta demorou demais e foi cancelada. Tente de novo.'
                : 'Não consegui falar com o resolvedor (' + e.message + '). Confira sua conexão.'
            };
          }
        }));
      }));

      const ms = Math.round(performance.now() - inicio);
      ultimoDominio = dominio;
      ultimoTexto = montarTextoResultado(dominio, porResolvedor);

      $('resultado-titulo').textContent = 'Resultado — ' + dominio;
      $('resultado-nota').textContent =
        (normalizado.reversoDe ? 'Consulta reversa do IP ' + normalizado.reversoDe + '. ' : '') +
        'Respondido em ' + ms + ' ms por ' +
        resolvedores.map((c) => RESOLVEDORES[c].nome).join(' e ') + '.';

      const leitura = leituraRapida(porResolvedor[resolvedores[0]]);
      $('leitura').innerHTML = leitura.length
        ? leitura.map((l) =>
            '<li><span class="marca-' + l.marca + '">' + (l.marca === 'ok' ? '✓' : '!') + '</span> ' +
            escapar(l.texto) + '</li>').join('')
        : '<li>Nada para concluir com os tipos marcados. Marque A, MX e TXT para uma leitura completa.</li>';

      $('tabelas').innerHTML = tipos
        .map((tipo) => tabelaDoTipo(tipo, porResolvedor, resolvedores.length > 1))
        .join('');

      $('resultado').hidden = false;
      $('aviso-copia').textContent = '';
      salvarHistorico(normalizado.reversoDe || dominio);
      $('resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      botao.disabled = false;
      $('estado').textContent = '';
    }
  });

  $('botao-copiar').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(ultimoTexto);
      $('aviso-copia').textContent = 'Resultado copiado.';
    } catch {
      $('aviso-copia').textContent = 'Não consegui copiar automaticamente neste navegador.';
    }
  });

  $('botao-baixar').addEventListener('click', () => {
    const blob = new Blob([ultimoTexto], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'dns-' + ultimoDominio + '.txt';
    link.click();
    URL.revokeObjectURL(link.href);
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TIPOS, RESOLVEDORES, ESSENCIAIS, normalizarDominio, formatarTtl,
    explicarStatus, interpretarResposta, limparValor, prioridadeMx,
    ehMxNulo, leituraRapida, compararValores, montarTextoResultado
  };
}
