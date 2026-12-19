# LIFEPACS — revisão de segurança

## O que esta branch propõe

- Chave de dados aleatória de 256 bits por conta.
- AES-256-GCM para cifrar o estado antes da gravação no Firestore.
- PBKDF2-SHA256 com 600.000 iterações para proteger a chave com frase-senha.
- Código de recuperação aleatório e independente da senha do Firebase.
- Espelho local cifrado e separado por UID para cada conta autenticada.
- Remoção da cópia legada compartilhada em texto puro somente após gravar o espelho cifrado por UID, e apenas quando a cópia foi identificada como pertencente à conta ou importada no cadastro.
- Criptografia de anexos do Cofre antes do armazenamento no IndexedDB.
- Migração apenas dos anexos legados cujo ownerUid já corresponde ao usuário autenticado.
- Bloqueio da sincronização enquanto a chave não estiver desbloqueada.
- Indicadores sem alegar que CSP/XSS ou regras remotas foram verificadas pelo navegador.
- Testes automatizados da criptografia, da sintaxe dos scripts inline, dos hashes CSP e de padrões conhecidos de credenciais privadas.

## CSP, scripts e credenciais do repositório

A política usa hashes SHA-256 para os três blocos de script inline revisados e remove `unsafe-inline` de `script-src`. Isso bloqueia blocos `<script>` inline não autorizados. Para manter a interface legada, `script-src-attr 'unsafe-inline'` continua ativo para os handlers inline existentes; portanto, a proteção contra XSS ainda é parcial, não uma mitigação completa.

A configuração web do Firebase (`apiKey`, `authDomain`, `projectId` e `appId`) é configuração cliente pública necessária ao SDK. Ela não substitui uma credencial de servidor e não deve ser tratada como segredo. Restrinja a chave no Google Cloud Console aos domínios e APIs necessários. Não inclua service-account keys, tokens privados ou chaves administrativas no repositório.

O teste de segredos percorre os arquivos atualmente versionados e detecta padrões conhecidos de credenciais privadas. Ele não examina, por si só, o histórico Git completo nem detecta todo tipo de segredo. Se uma credencial privada tiver sido commitada em qualquer momento, revogue/rotacione a credencial e trate a limpeza do histórico como etapa separada.
- Modelo de regras do Firestore fornecido separadamente para aplicação manual no Firebase Console; as regras não são armazenadas neste repositório.

## Acesso e recuperação

A senha do Firebase e a frase-senha de criptografia são independentes. No primeiro acesso com esta versão, o estado antigo em JSON deve ser lido, criptografado e substituído pelo envelope cifrado. O app pede uma frase-senha nova. Em outros dispositivos, será solicitada a mesma frase-senha.

A chave de dados é envolvida por uma chave derivada da frase-senha e por outra derivada de um código de recuperação aleatório. O código aparece somente durante a configuração e precisa ser salvo pelo usuário antes de prosseguir.

Perder a frase-senha e o código de recuperação significa perder permanentemente a possibilidade de descriptografar os dados. O Firebase e o desenvolvedor não conseguem recuperar o conteúdo.

## Regras do Firestore

As regras do Firestore são gerenciadas diretamente no Firebase Console e não são armazenadas neste repositório. O modelo fornecido separadamente restringe gravações ao documento dashboard/state e exige a estrutura do envelope E2EE v1. A leitura pelo dono continua permitida para que o estado antigo possa ser migrado. Depois da publicação das novas regras, uma versão antiga do frontend não conseguirá sobrescrever o estado cifrado com JSON em claro.

As regras não comprovam criptograficamente que payload é ciphertext; elas impõem a estrutura e sinalizadores esperados, além do isolamento por UID. A proteção criptográfica é validada no cliente.

**As regras devem ser publicadas manualmente no Firebase Console.** Não publique regras novas antes de preparar a nova versão do site: isso bloqueará gravações feitas pela versão antiga. Também não deixe versões antigas abertas durante a migração.

## Migração

- O primeiro login com esta versão detecta o documento legado sem perfil criptográfico e grava um novo payload cifrado.
- Antes de publicar, faça backup independente e confirme que a restauração funciona.
- A migração de anexos alcança somente arquivos referenciados por documentos do Cofre e cujo ownerUid já é exatamente igual ao UID atual.
- Arquivos sem UID confirmado não são associados automaticamente a uma conta. Eles permanecem fora da migração e não são servidos a sessões autenticadas.
- Evite usar versões antigas e novas simultaneamente durante a migração.

## Limitações ainda existentes

- A CSP bloqueia blocos de script inline sem hash, mas ainda mantém `script-src-attr 'unsafe-inline'` para os handlers de eventos existentes. Uma política estrita completa exige migrar esses handlers e tratar os pontos de inserção HTML. A proteção contra XSS permanece parcial.
- Chaves de API usadas pelo frontend continuam acessíveis ao JavaScript da aplicação enquanto as integrações são utilizadas. Criptografia em repouso não protege contra XSS ativo, extensões maliciosas, malware ou dispositivo comprometido.
- Dados de convidado sem conta continuam locais e não possuem o envelope E2EE de conta.
- Anexos do Cofre continuam locais a cada navegador; esta alteração não sincroniza binários entre dispositivos.
- As regras implantadas no Firebase não foram lidas diretamente nesta implementação.
- Ainda é necessário teste funcional real com conta fictícia, dois dispositivos e backup restaurável antes de usar dados sensíveis.

## Checklist antes da publicação

1. Fazer backup criptografado da conta e testar a restauração.
2. Testar com conta fictícia, sem dados médicos ou financeiros reais.
3. Salvar e confirmar o código de recuperação.
4. Coordenar a publicação das regras no Firebase Console com a nova versão do site e pedir que todos fechem/atualizem abas antigas.
5. Testar logout/login, redefinição da senha Firebase e acesso em segundo dispositivo.
6. Testar estado legado e anexos antigos com UID correspondente.
7. Confirmar no Firestore que o campo payload contém apenas o envelope cifrado.
8. Revisar CSP, XSS, chaves de API e integrações remanescentes.

Esta branch é uma proposta de endurecimento e não substitui auditoria profissional ou avaliação de conformidade para dados de saúde.
