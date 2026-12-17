# Canga Register: teste e instalação

## 1. Teste rápido no computador (sem internet)
1. Baixe o `canga-register.zip` e extraia em uma pasta.
2. Abra o `index.html` com o Chrome ou o Edge (botão direito > Abrir com).
3. Aceite o aviso LGPD, crie um PIN e faça alguns cadastros de teste.
> Neste modo, o app não funciona offline e não pode ser instalado. Serve só para conferir.

## 2. Instalar no celular (precisa de um link HTTPS)
Só o código do app fica online. Os cadastros e as fotos ficam **somente no celular**.

**Opção A, Netlify Drop (mais simples e gratuita)**
1. No computador, acesse app.netlify.com/drop e crie uma conta gratuita.
2. Arraste a **pasta extraída** (não o .zip) para a página.
3. Copie o link gerado (ex.: `https://nome-aleatorio.netlify.app`). Em "Site settings", dá para trocar o nome.

**Opção B, GitHub Pages**: crie um repositório **público**, envie os arquivos e ative Settings > Pages.
Pages em repositório privado exige plano pago.

## 3. No celular
- **Android (Chrome):** abra o link > menu ⋮ > **Instalar app** (ou "Adicionar à tela inicial").
- **iPhone (Safari):** abra o link > botão Compartilhar > **Adicionar à Tela de Início**.
- Abra o app uma vez com internet. Depois ele funciona **offline**.

## 4. Checklist de testes iniciais no celular
- [ ] Aviso LGPD aparece no 1º uso; PIN é criado e pedido ao reabrir
- [ ] 📷 Câmera abre a câmera traseira; 🖼️ Galeria permite várias fotos
- [ ] Salvar cadastro; abrir o card; editar e incluir nova abordagem (histórico)
- [ ] 📄 Preencher com print: escolha um print de consulta, confira os campos e toque em Aplicar
  Funciona com prints de sistema ("Nome: ...") e de conversa ("Fulano, vulgo X"); dá para recortar a foto da pessoa do print
  (na 1ª vez baixa o leitor de ~5 MB; depois funciona offline e a imagem nunca sai do celular)
- [ ] Busca por tatuagem/local; filtros (sexo, idade, bairro, período)
- [ ] Modo avião: o app abre e salva normalmente
- [ ] ☰ > Compartilhar todos os registros: gera arquivo (com senha opcional) e abre o WhatsApp/e-mail
- [ ] ☰ > Importar / somar registros: junta a base do colega sem apagar nada
- [ ] Compartilhar mostra o alerta LGPD; Exportar backup gera o arquivo .json
- [ ] Bloqueio automático após 2 min em segundo plano

## Cuidados
- **Faça backup com frequência** (menu ☰ > Exportar). Se o app for desinstalado ou os dados do navegador forem limpos, os cadastros são apagados.
- O PIN bloqueia a tela, mas **não criptografa** os dados. Mantenha o celular com bloqueio de tela.
- Ao atualizar o app, publique os novos arquivos no mesmo link. Os cadastros são mantidos.
