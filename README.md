# CRM Vértice Advocacia

Sistema web de gestão de leads desenvolvido como projeto independente de portfólio, simulando as necessidades operacionais de um escritório de advocacia.

## Demonstração

**Aplicação online:** https://vertice-advocacia-b27f4.web.app

## Sobre o projeto

O CRM foi desenvolvido para centralizar o gerenciamento de contatos e oportunidades, permitindo controlar o atendimento, distribuir leads entre usuários e acompanhar as operações realizadas no sistema.

## Funcionalidades

- Dashboard para acompanhamento dos leads.
- Cadastro, edição e exclusão de leads.
- Formulário público para captação de contatos.
- Autenticação de usuários.
- Controle de acesso por perfil: administrador e atendente.
- Atribuição e redistribuição de leads.
- Restrição de visualização conforme o usuário responsável.
- Registro de auditoria das operações.
- Regras de segurança no Firestore.

## Tecnologias utilizadas

- HTML5
- CSS3
- JavaScript
- Firebase Authentication
- Cloud Firestore
- Firebase Cloud Functions
- Firebase Hosting
- Node.js

## Arquitetura e segurança

O projeto utiliza Firebase Authentication para autenticação, Cloud Functions para operações administrativas e regras de segurança do Firestore para controlar o acesso aos dados.

As operações de gerenciamento de usuários e redistribuição de leads são executadas no backend, com registro de auditoria.

## Estrutura do projeto

```text
vertice-advocacia/
├── assets/
├── css/
├── functions/
│   ├── index.js
│   ├── package.json
│   └── package-lock.json
├── js/
├── crm.html
├── dashboard.html
├── index.html
├── usuarios.html
├── firebase.json
├── firestore.rules
└── README.md
```

## Contexto

Projeto desenvolvido de forma independente para fins de estudo, demonstração técnica e composição de portfólio. O cenário de escritório de advocacia é fictício.

Não utilizar dados reais ou informações confidenciais na demonstração.