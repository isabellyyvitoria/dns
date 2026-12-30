# Consulta DNS

![Consulta DNS](assets/previa.svg)

**Consulta e interpretação de registros DNS**

## Demonstração

▶ [Acessar a Consulta DNS](https://isabellyyvitoria.github.io/dns/)

## Contexto

Problemas de resolução de nomes podem afetar o acesso a sites, o recebimento de e-mails e a validação de domínios. A análise dessas situações frequentemente exige conhecimento de comandos e registros específicos do DNS.

## Objetivo

Desenvolver uma ferramenta web que permita consultar registros DNS públicos e apresentar seus resultados de maneira organizada e compreensível.

## Solução desenvolvida

A Consulta DNS recebe um domínio, realiza consultas por DNS over HTTPS e apresenta os registros encontrados, permitindo inclusive comparar respostas de diferentes resolvedores públicos.

## Funcionalidades

- Consulta de registros A, AAAA, CNAME, MX, TXT, NS, SOA e CAA.
- Seleção de registros para consulta.
- Utilização dos resolvedores Cloudflare e Google.
- Comparação entre resolvedores.
- Interpretação de respostas DNS.
- Visualização de TTL em linguagem simples.
- Organização de registros MX por prioridade.
- Identificação de respostas NXDOMAIN.
- Consulta reversa PTR a partir de um endereço IP.
- Interpretação de informações relacionadas a SPF e DNSSEC.
- Histórico de consultas recentes.
- Exportação e cópia de resultados.

## Decisões técnicas

A aplicação utiliza a Fetch API para realizar consultas DNS over HTTPS diretamente aos resolvedores públicos. A interpretação das respostas é realizada em JavaScript, com apresentação dos resultados em tabelas e informações explicativas.

## Tecnologias

- HTML
- CSS
- JavaScript
- Fetch API
- DNS over HTTPS
- LocalStorage

## Testes

12 verificações automatizadas aprovadas, incluindo validação de domínios, consulta reversa, interpretação de registros e comparação entre resolvedores. Também foram realizadas consultas contra os resolvedores públicos reais.

```bash
node tests/dns.test.mjs
```

## Limitações

A ferramenta consulta somente registros DNS públicos. Não permite visualizar zonas DNS internas de empresas nem alterar configurações de domínios.

## Resultado

Uma ferramenta de apoio ao diagnóstico de infraestrutura de redes, demonstrando conhecimentos de DNS, resolução de nomes, registros de domínio e interpretação de respostas de resolvedores.

## Repositório

[https://github.com/isabellyyvitoria/dns](https://github.com/isabellyyvitoria/dns)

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

## Desenvolvedora

Isabelly Santos — técnica em Redes de Computadores e fundadora do TIABC Vagas.

[LinkedIn](https://www.linkedin.com/in/isabellysvantos) · [GitHub](https://github.com/isabellyyvitoria)
