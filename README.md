# 📊 Planilha Japão

Planilha estilo Excel para o celular, feita para usar no bar. Funciona sem internet e salva tudo sozinha no aparelho.

**Baixar o app (APK):** https://github.com/Ulyssesbebem/Planilha-Jap-o/releases/download/apk/Planilha.apk

- Fórmulas no padrão do Excel em português: `SOMA`, `MÉDIA`, `SE`, `PROCV`, `CONT.SE`, `SOMASE`, `SEERRO`, `ARRED`…
- Referência a outras abas (`=Cardápio!B2`), `$` para fixar, copiar/colar e preencher com ajuste automático
- R$, %, negrito, cores, alinhamento, largura de coluna, fixar a 1ª linha, ordenar
- Inserir/excluir linhas e colunas (as fórmulas se ajustam)
- Várias abas e várias planilhas salvas; desfazer/refazer
- Abre e salva **.xlsx** (e .csv); compartilha pelo WhatsApp, e-mail, Drive…
- Modelo pronto do bar: Vendas, Cardápio, Estoque e Caixa do dia

Usa [SheetJS](https://sheetjs.com) para ler e gravar .xlsx (licença em `vendor/`).

## App Android

A pasta `android/` tem a casca do app. O GitHub Actions monta o APK a cada mudança e publica no link acima.
