# CRM Vértice Advocacia

Sistema web de gestão de leads desenvolvido como projeto independente de portfólio, simulando as necessidades operacionais de um escritório de advocacia.

<p align="center">
  <a href="https://vertice-advocacia-b27f4.web.app">
    <strong>🚀 Acessar demonstração online</strong>
  </a>
</p>

## 📸 Demonstração visual

### Dashboard

Painel de acompanhamento com indicadores e informações operacionais.

![Dashboard](assets/images/screenshots/dashboard.png)

### Gerenciamento de leads

Interface para visualizar, cadastrar, editar, excluir e acompanhar leads.

![Gerenciamento de leads](assets/images/screenshots/crm-leads.png)

### Gerenciamento de usuários

Administração dos usuários e controle de acesso por perfil.

![Gerenciamento de usuários](assets/images/screenshots/crm-usuarios.png)

## 🎯 Sobre o projeto

O CRM foi desenvolvido para centralizar o gerenciamento de contatos e oportunidades, permitindo controlar o atendimento, distribuir leads entre usuários e acompanhar as operações realizadas no sistema.

## ⚙️ Funcionalidades

- Dashboard para acompanhamento dos leads.
- Cadastro, edição e exclusão de leads.
- Formulário público para captação de contatos.
- Autenticação de usuários.
- Controle de acesso por perfil: administrador e atendente.
- Atribuição e redistribuição de leads.
- Restrição de visualização conforme o usuário responsável.
- Registro de auditoria das operações.
- Regras de segurança no Firestore.

## 🛠️ Tecnologias utilizadas

| Tecnologia | Aplicação |
|---|---|
| HTML5 | Estrutura das páginas |
| CSS3 | Estilização e responsividade |
| JavaScript | Lógica e interações |
| Firebase Authentication | Autenticação |
| Cloud Firestore | Banco de dados |
| Cloud Functions | Operações no backend |
| Firebase Hosting | Hospedagem |
| Node.js | Ambiente das Functions |

## 🔐 Arquitetura e segurança

O projeto utiliza Firebase Authentication para autenticação, Cloud Functions para operações administrativas e regras de segurança do Firestore para controlar o acesso aos dados.

As operações de gerenciamento de usuários e redistribuição de leads são executadas no backend, com registro de auditoria.

## 📁 Estrutura do projeto

```text
crm-vertice-advocacia/
├── assets/
│   └── images/
│       └── screenshots/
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

## 🌐 Links

- **Demonstração:** https://vertice-advocacia-b27f4.web.app
- **Repositório:** https://github.com/MatheusFernandesCarillo/crm-vertice-advocacia

## 📌 Contexto

Projeto desenvolvido de forma independente para fins de estudo, demonstração técnica e composição de portfólio. O cenário de escritório de advocacia é fictício.

Não utilizar dados reais ou informações confidenciais na demonstração.