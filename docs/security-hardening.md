# LIFEPACS — revisão de segurança

## O que esta branch propõe

- Chave de dados aleatória de 256 bits por conta.
- AES-256-GCM para cifrar o estado antes da gravação no Firestore.
- PBKDF2-SHA256 com 600.000 iterações para proteger a chave com frase-senha.
- Código de recuperação aleatório e independente da senha do Firebase.
- Espelho local cifrado para contas autenticadas e desbloqueadas.
- Criptografia de anexos do Cofre antes do armazenamento no IndexedDB.
- Migração de anexos legados encontrados por referência nos documentos do Cofre.
- Bloqueio da sincronização enquanto a chave não estiver desbloqueada.
- Indicadores de segurança sem alegar que CSP/XSS ou regras remotas foram verificados pelo navegador.
- Testes automatizados da criptografia e da sintaxe dos scripts inline.

## Acesso e recuperação

A senha do Firebase e a frase-senha de criptografia são independentes. No primeiro acesso com esta versão, o estado antigo em JSON deve ser lido, criptografado e substituído pelo envelope cifrado. O app pede uma frase-senha nova. Em outros dispositivos, será solicitada a mesma frase-senha.

A chave de dados é envolvida por uma chave derivada da frase-senha e por outra derivada de um código de recuperação aleatório. O código aparece apenas na configuração e precisa ser salvo pelo usuário antes de prosseguir.

Perder a frase-senha e o código de recuperação significa perder permanentemente a possibilidade de descriptografar os dados. O Firebase e o desenvolvedor não conseguem recuperar o conteúdo.

## Migração

- A primeira sessão com esta versão detecta o documento legado sem perfil criptográfico e grava um novo payload cifrado.
- Antes de publicar, faça um backup independente e confirme que a restauração funciona.
- A migração de anexos alcança apenas arquivos referenciados por documentos do Cofre cujo `ownerUid` já corresponde exatamente ao UID autenticado.
- Arquivos antigos sem UID proprietário ou sem referência não são atribuídos automaticamente a uma conta; permanecem no IndexedDB para revisão manual.
- Evite usar versões antigas e novas simultaneamente durante a migração.

## Implantação coordenada

1. Não mescle esta branch enquanto não estiver pronto para atualizar o site publicado.
2. Antes da atualização, faça um backup independente de cada conta existente e confirme que ele pode ser restaurado.
3. Depois da atualização do frontend, cada conta precisa entrar, criar sua frase-senha e guardar o código de recuperação. A primeira entrada migra o JSON legado para um payload cifrado.
4. O arquivo `firestore.rules` nesta branch passa a exigir o formato criptografado no documento `dashboard/state`. Ele não é implantado pelo GitHub Pages: copie-o para Firebase Console → Firestore Database → Rules (ou publique por Firebase CLI) somente após revisar o rollout. Essas regras bloquearão gravações em texto puro feitas por versões antigas do frontend.
5. Teste uma conta fictícia primeiro. Não utilize dados identificáveis de pacientes até validar login em outro dispositivo, recuperação, backup e anexos.

## Limitações ainda existentes

- A CSP atual não é uma política forte contra XSS. O aplicativo contém scripts e handlers inline. Uma política rigorosa exige refatoração dos scripts, remoção de handlers inline e ajuste das dependências externas. Esta branch não declara que isso foi resolvido.
- Chaves de API usadas diretamente pelo navegador continuam expostas ao contexto JavaScript da aplicação enquanto as integrações são usadas. Criptografia em repouso não protege contra XSS ativo, extensões maliciosas, malware ou dispositivo comprometido.
- Dados de convidado sem conta continuam locais e não recebem o envelope E2EE de conta.
- Anexos do Cofre continuam locais a cada navegador; esta alteração não sincroniza binários entre dispositivos.
- As regras do Firestore fornecidas pelo proprietário parecem isolar os caminhos por UID, mas esta integração não lê a configuração implantada no Firebase Console.
- Ainda é necessário teste funcional real com uma conta fictícia, dois dispositivos e backup restaurável antes de utilizar dados sensíveis.

## Checklist antes da publicação

1. Fazer backup criptografado da conta e testar a restauração.
2. Testar com conta fictícia, sem dados médicos ou financeiros reais.
3. Salvar e confirmar o código de recuperação.
4. Testar logout/login, redefinição da senha Firebase e acesso em segundo dispositivo.
5. Testar estado legado e anexos antigos.
6. Confirmar no Firestore que o campo payload contém apenas o envelope cifrado.
7. Revisar CSP, XSS, chaves de API e integrações remanescentes.

Esta branch é uma proposta de endurecimento e não substitui auditoria profissional ou avaliação de conformidade para dados de saúde.
