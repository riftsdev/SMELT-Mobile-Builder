# SMELT Mobile Builder — Alpha 0.1
Empacota jogos web estáticos já prontos (HTML/CSS/JS/Three.js) em apps nativos com Capacitor 7.
Não compila Godot, Unity, APK ou IPA existentes.

## Uso
1. Publique o HTML ou ZIP (index.html na raiz ou em uma pasta comum) como asset de uma Release pública de um repositório riftsdev.
2. Abra Actions > SMELT Mobile Builder > Run workflow.
3. Informe nome, package ID, link direto do asset, e plataforma. Deixe o link vazio para compilar o demo.
4. Após sucesso, baixe os artifacts: APK debug assinado com chave temporária de teste; IPA sem assinatura de distribuição. O IPA precisa ser assinado de forma compatível antes de instalar (ex. AltStore, sujeito às regras da Apple).
5. Teste no dispositivo antes de distribuir. Builds debug podem não atualizar versões anteriores por diferença de chave. Não são builds de loja.
Limites: 64 MiB comprimidos, 128 MiB expandidos, 2000 arquivos. Não são executados scripts de build enviados. Apenas arquivos estáticos permitidos. Repositório público: não envie jogos privados ou credenciais. Apenas o responsável pelo repositório dispara builds. Artefatos expiram após 7 dias.
A integração de disparo pelo site requer autenticação de servidor e controle de cotas. Não exponha tokens GitHub no navegador.
