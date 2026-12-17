# Integração Android

A entrada continua sujeita ao piloto em `/api/native/pilot?resource=profile`. O app reutiliza a sessão HttpOnly recebida em `/api/auth/login` para consultar as APIs existentes e a encerra em `/api/auth/logout`. A interface é renderizada em React Native. O código descarta respostas que não sejam JSON. Capas e anexos usam os endereços autorizados de mídia e o leitor converte o conteúdo dos capítulos em componentes nativos.

O menu lista os fluxos implementados para Android. Uma notificação ou outro vínculo para uma rota ainda não implementada recebe uma tela nativa de área indisponível.
