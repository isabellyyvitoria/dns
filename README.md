# Consulta DNS

![Consulta DNS](assets/previa.svg)

Ferramenta para consultar os registros DNS públicos de qualquer domínio — para onde o site aponta, quem recebe o e-mail, quais servidores administram a zona — com uma leitura rápida em português simples, sem precisar decorar comando.

A consulta sai do navegador da pessoa direto para um resolvedor público, usando DNS over HTTPS. Não há servidor próprio no meio.

## Demonstração

▶ [Acessar a Consulta DNS](https://isabellyyvitoria.github.io/dns/)

## O problema

Muita coisa que "parou de funcionar" é DNS: o site trocou de servidor e o registro A ficou antigo, o e-mail não chega porque o MX aponta para o lugar errado, a verificação de domínio não passa porque o TXT foi publicado no nome errado.

Conferir isso normalmente exige terminal (`nslookup`, `dig`) ou sites cheios de propaganda e termo técnico sem explicação. Para quem está começando em redes ou suporte, falta uma ferramenta direta: digitar o domínio e ler a resposta entendendo o que ela significa.

## A solução

A Consulta DNS recebe um domínio (pode colar o endereço completo, com `https://` e caminho) e mostra os registros em tabelas simples, com TTL traduzido para linguagem comum ("5 min", "1 dia"):

- registros A, AAAA, CNAME, MX, TXT, NS, SOA e CAA, marcáveis um a um;
- resolvedor à escolha: Cloudflare (1.1.1.1), Google (8.8.8.8) ou **os dois comparando** — útil para acompanhar propagação depois de uma alteração;
- **leitura rápida** com conclusões diretas: para onde o domínio aponta, quem recebe o e-mail, se há SPF publicado e com qual rigor, se o domínio declara MX nulo, verificações de propriedade no TXT e validação DNSSEC quando o resolvedor informa;
- MX ordenado por prioridade, apelidos CNAME indicados quando a resposta passa por um;
- domínio inexistente explicado como NXDOMAIN em português, sem código solto;
- IP digitado vira consulta reversa (PTR) automaticamente;
- copiar o resultado ou baixar em `.txt`, histórico das consultas recentes no próprio navegador;
- glossário curto do que cada registro significa, na própria página.

## Como usar

1. Digite ou cole o domínio.
2. Marque os registros que quer ver (os essenciais já vêm marcados).
3. Escolha o resolvedor — ou os dois, para comparar.
4. Clique em **Consultar** e leia a leitura rápida antes das tabelas.

## Limites honestos

- A resposta é a visão do resolvedor público escolhido, com o cache dele. Logo depois de uma alteração de DNS, resolvedores diferentes podem responder diferente até o TTL vencer; a ferramenta mostra a divergência em vez de escondê-la.
- Só consulta registros públicos. Não enxerga DNS interno de empresa nem edita registro nenhum.
- O resolvedor escolhido recebe as consultas (é assim que DNS over HTTPS funciona); a ferramenta em si não guarda nem envia nada para outro lugar. O histórico fica no navegador da pessoa.
- Sem conexão com o resolvedor, a consulta falha com aviso claro — nada é inventado.

## O que pratiquei

- Estrutura do DNS: zona, registros A/AAAA/CNAME/MX/TXT/NS/SOA/CAA, TTL e cache.
- DNS over HTTPS com resposta em JSON, nos resolvedores da Cloudflare e do Google.
- Segurança de e-mail na prática: MX, MX nulo, SPF e o que a ausência dele significa.
- Propagação: por que duas consultas honestas podem discordar por um tempo.
- Traduzir resposta técnica em conclusão que uma pessoa de suporte consegue usar.

## Tecnologias

HTML, CSS e JavaScript separados, sem framework. Fetch API para o DNS over HTTPS, `localStorage` só para tema e histórico de consultas.

## Estrutura

```text
dns/
├── index.html
├── style.css
├── script.js
├── assets/
│   └── previa.svg
└── tests/
    └── dns.test.mjs
```

## Testes

Os testes automatizados foram executados com sucesso: 12 verificações aprovadas, sem falhas — limpeza de endereço colado, domínio inválido, consulta reversa, formatação de TTL, interpretação das respostas, ordenação de MX, MX nulo, leitura rápida, comparação entre resolvedores e texto para copiar.

Além disso, a consulta foi exercitada contra os resolvedores reais da Cloudflare e do Google, incluindo um domínio com MX nulo e um domínio inexistente (NXDOMAIN).

---

**Isabelly Santos**

Técnica em Redes de Computadores e fundadora do TIABC Vagas.

<a href="https://www.linkedin.com/in/isabellysvantos/" title="LinkedIn"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/linkedin/linkedin-original.svg" alt="LinkedIn" width="22" height="22"/></a>&nbsp;&nbsp;<a href="https://github.com/isabellyyvitoria" title="GitHub"><img src="https://cdn.simpleicons.org/github/8b949e" alt="GitHub" width="22" height="22"/></a>
