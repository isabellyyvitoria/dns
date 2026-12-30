import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  normalizarDominio, formatarTtl, explicarStatus, interpretarResposta,
  limparValor, prioridadeMx, ehMxNulo, leituraRapida, compararValores,
  montarTextoResultado
} = require('../script.js');

let total = 0;
function verificar(nome, fn) {
  fn();
  total += 1;
  console.log(`ok ${total} - ${nome}`);
}

verificar('limpa endereço colado com protocolo, caminho e porta', () => {
  assert.equal(normalizarDominio('https://www.Exemplo.com.br:8443/pagina?x=1').dominio, 'www.exemplo.com.br');
  assert.equal(normalizarDominio('  tiabcvagas.com.br. ').dominio, 'tiabcvagas.com.br');
});

verificar('recusa domínio inválido com explicação', () => {
  assert.ok(normalizarDominio('').erro);
  assert.ok(normalizarDominio('semterminacao').erro);
  assert.ok(normalizarDominio('-comeco-errado.com').erro);
  assert.ok(normalizarDominio('999.1.1.1').erro);
});

verificar('IP vira nome reverso para PTR', () => {
  const r = normalizarDominio('8.8.8.8');
  assert.equal(r.dominio, '8.8.8.8.in-addr.arpa');
  assert.equal(r.reversoDe, '8.8.8.8');
});

verificar('formata TTL em linguagem simples', () => {
  assert.equal(formatarTtl(30), '30 s');
  assert.equal(formatarTtl(300), '5 min');
  assert.equal(formatarTtl(3600), '1 h');
  assert.equal(formatarTtl(86400), '1 dia');
  assert.equal(formatarTtl(172800), '2 dias');
});

verificar('explica status do DNS', () => {
  assert.equal(explicarStatus(0).situacao, 'ok');
  assert.equal(explicarStatus(3).situacao, 'nxdomain');
  assert.equal(explicarStatus(2).situacao, 'erro');
});

verificar('interpreta resposta A e separa apelido CNAME', () => {
  const r = interpretarResposta({
    Status: 0, AD: true,
    Answer: [
      { name: 'www.exemplo.com.', type: 5, TTL: 300, data: 'exemplo.com.' },
      { name: 'exemplo.com.', type: 1, TTL: 300, data: '192.0.2.10' }
    ]
  }, 'A');
  assert.equal(r.registros.length, 1);
  assert.equal(r.registros[0].valor, '192.0.2.10');
  assert.equal(r.apelidos[0].valor, 'exemplo.com');
  assert.equal(r.dnssec, true);
});

verificar('MX ordenado por prioridade e MX nulo reconhecido', () => {
  const r = interpretarResposta({
    Status: 0,
    Answer: [
      { name: 'exemplo.com.', type: 15, TTL: 3600, data: '20 mx2.exemplo.com.' },
      { name: 'exemplo.com.', type: 15, TTL: 3600, data: '10 mx1.exemplo.com.' }
    ]
  }, 'MX');
  assert.equal(r.registros[0].valor, '10 mx1.exemplo.com');
  assert.equal(prioridadeMx('10 mx1.exemplo.com'), 10);
  assert.equal(ehMxNulo('0 .'), true);
  assert.equal(ehMxNulo(limparValor('0 .', 'MX')), true); // caso real: tiabcvagas.com.br
  assert.equal(ehMxNulo('10 mx1.exemplo.com'), false);
});

verificar('TXT sem aspas e pedaços juntados', () => {
  assert.equal(limparValor('"v=spf1 include:_spf.google.com ~all"', 'TXT'),
    'v=spf1 include:_spf.google.com ~all');
  assert.equal(limparValor('"parte1" "parte2"', 'TXT'), 'parte1parte2');
});

verificar('leitura rápida: site, e-mail e SPF', () => {
  const resultados = {
    A: interpretarResposta({ Status: 0, Answer: [{ name: 'e.com.', type: 1, TTL: 300, data: '192.0.2.1' }] }, 'A'),
    MX: interpretarResposta({ Status: 0, Answer: [{ name: 'e.com.', type: 15, TTL: 300, data: '10 mx.e.com.' }] }, 'MX'),
    TXT: interpretarResposta({ Status: 0, Answer: [{ name: 'e.com.', type: 16, TTL: 300, data: '"v=spf1 -all"' }] }, 'TXT')
  };
  const linhas = leituraRapida(resultados).map((l) => l.texto).join(' ');
  assert.match(linhas, /192\.0\.2\.1/);
  assert.match(linhas, /mx\.e\.com/);
  assert.match(linhas, /SPF publicado, rígido/);
});

verificar('leitura rápida avisa MX sem SPF e domínio inexistente', () => {
  const semSpf = leituraRapida({
    MX: interpretarResposta({ Status: 0, Answer: [{ name: 'e.com.', type: 15, TTL: 300, data: '10 mx.e.com.' }] }, 'MX'),
    TXT: interpretarResposta({ Status: 0, Answer: [] }, 'TXT')
  });
  assert.ok(semSpf.some((l) => /não achei SPF/.test(l.texto)));

  const nx = leituraRapida({ A: interpretarResposta({ Status: 3 }, 'A') });
  assert.equal(nx.length, 1);
  assert.match(nx[0].texto, /não existe/);
});

verificar('compara resolvedores ignorando ordem', () => {
  const a = [{ valor: '192.0.2.1' }, { valor: '192.0.2.2' }];
  const b = [{ valor: '192.0.2.2' }, { valor: '192.0.2.1' }];
  const c = [{ valor: '192.0.2.9' }];
  assert.equal(compararValores(a, b), true);
  assert.equal(compararValores(a, c), false);
});

verificar('texto do resultado para copiar', () => {
  const texto = montarTextoResultado('exemplo.com', {
    cloudflare: {
      A: interpretarResposta({ Status: 0, Answer: [{ name: 'exemplo.com.', type: 1, TTL: 300, data: '192.0.2.1' }] }, 'A'),
      MX: interpretarResposta({ Status: 0, Answer: [] }, 'MX')
    }
  });
  assert.match(texto, /Consulta DNS — exemplo\.com/);
  assert.match(texto, /A {2}192\.0\.2\.1 {2}\(TTL 5 min\)/);
  assert.match(texto, /MX: nenhum registro/);
});

console.log(`\n${total} verificações aprovadas.`);
