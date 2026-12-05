# 📊 Planilha Japão

Planilha estilo Excel para o celular, feita para usar no bar. Funciona sem internet e salva tudo sozinha no aparelho.

**Baixar o app (APK):** https://github.com/Ulyssesbebem/Planilha-Jap-o/releases/download/apk/Planilha.apk

- Cerca de 400 funções do Excel com os nomes em português (`SOMA`, `PROCV`, `PROCX`, `SOMASES`, `SE`, `SEERRO`, `ÍNDICE`, `CORRESP`, `TEXTO`, datas…), também aceita nomes em inglês
- Colunas inteiras (`A:A`), referência a outras abas (`=Cardápio!B2`), `$` para fixar, copiar/colar e preencher com ajuste automático
- Datas e horas, R$, %, formatos de número
- Negrito, itálico, sublinhado, cor da letra e do fundo, bordas, alinhamento, quebra de texto, mesclar células
- Filtro, ordenar, lista de opções (validação de dados), congelar linhas/colunas
- Inserir/excluir linhas e colunas (as fórmulas se ajustam); várias abas e várias planilhas salvas; desfazer/refazer
- Abre e salva **.xlsx** mantendo fórmulas e formatação (também abre .xls, .ods e .csv); compartilha pelo WhatsApp, e-mail, Drive…
- Modelo pronto do bar: Vendas, Cardápio, Estoque e Caixa do dia

Usa [HyperFormula 3.5](https://github.com/handsontable/hyperformula) (GPL-3.0) para os cálculos, [ExcelJS](https://github.com/exceljs/exceljs) e [SheetJS](https://sheetjs.com) para os arquivos (licenças em `vendor/`).
Por usar o HyperFormula sob a GPL, este app também é distribuído sob a GPL-3.0 (veja `LICENSE`).

## App Android

A pasta `android/` tem a casca do app. O GitHub Actions monta o APK a cada mudança e publica no link acima.
