/* Motor da Planilha Japão: tradução de fórmulas (português do Brasil <-> inglês),
 * leitura do que é digitado (números, R$, %, datas, horas) e ajuste de referências
 * ao copiar, inserir/excluir linhas e colunas e renomear abas.
 * O cálculo em si é feito pelo HyperFormula, que recebe as fórmulas em inglês.
 * Funciona no navegador (window.Motor) e no Node (module.exports) para testes. */
(function (raiz) {
  'use strict';

  // ---------- endereços ----------
  function colParaNum(c) { let n = 0; for (const ch of c.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
  function numParaCol(n) { let s = ''; n++; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
  function endereco(c, l) { return numParaCol(c) + (l + 1); }
  function lerEndereco(a) {
    const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(a);
    if (!m) return null;
    return { c: colParaNum(m[1]), l: parseInt(m[2], 10) - 1 };
  }
  function lerIntervalo(a) {
    const p = String(a).toUpperCase().split(':');
    const x = lerEndereco(p[0]), y = p[1] ? lerEndereco(p[1]) : x;
    if (!x || !y) return null;
    return { c1: Math.min(x.c, y.c), l1: Math.min(x.l, y.l), c2: Math.max(x.c, y.c), l2: Math.max(x.l, y.l) };
  }

  // ---------- datas (número de série do Excel: dias desde 30/12/1899) ----------
  const BASE = Date.UTC(1899, 11, 30);
  function serialDeData(a, m, d, h, mi, s) { return (Date.UTC(a, m - 1, d, h || 0, mi || 0, s || 0) - BASE) / 864e5; }
  function dataDeSerial(n) {
    const ms = Math.round(n * 864e5) + BASE;
    const d = new Date(ms);
    return { a: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
  }
  const p2 = n => String(n).padStart(2, '0');
  function textoData(n) { const x = dataDeSerial(n); return p2(x.d) + '/' + p2(x.m) + '/' + x.a; }
  function textoHora(n, seg) { const x = dataDeSerial(n); return p2(x.h) + ':' + p2(x.mi) + (seg || x.s ? ':' + p2(x.s) : ''); }

  // ---------- leitura do que é digitado ----------
  // "3,50" -> 3.5 | "1.234,56" -> 1234.56 | "R$ 10" -> moeda | "15%" -> 0,15 | "05/12/2026" -> data | "18:30" -> hora
  function lerNumero(txt) {
    let s = String(txt).trim();
    if (!s) return null;
    let fmt = null;
    if (/^-?\s*R\$/i.test(s)) { fmt = 'brl'; s = s.replace(/R\$/i, '').replace(/\s+/g, ''); }
    if (/%$/.test(s)) { fmt = 'pct'; s = s.slice(0, -1).trim(); }
    if (!/^[-+]?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$|^[-+]?\d*\.\d+$|^[-+]?\d+\.$|^[-+]?,\d+$/.test(s)) return null;
    let n;
    if (s.includes(',')) n = parseFloat(s.replace(/\./g, '').replace(',', '.'));
    else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) n = parseFloat(s.replace(/\./g, ''));
    else n = parseFloat(s);
    if (!isFinite(n)) return null;
    if (fmt === 'pct') n = n / 100;
    return { n, fmt };
  }
  function lerValor(txt) {
    const r = lerNumero(txt);
    if (r) return r;
    const s = String(txt).trim();
    let m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (m) {
      const d = +m[1], me = +m[2];
      let a = m[3] ? +m[3] : new Date().getFullYear();
      if (a < 100) a += a < 70 ? 2000 : 1900;
      if (me < 1 || me > 12 || d < 1 || d > 31) return null;
      const dt = new Date(Date.UTC(a, me - 1, d));
      if (dt.getUTCDate() !== d) return null;
      if (m[4] !== undefined) return { n: serialDeData(a, me, d, +m[4], +m[5], +(m[6] || 0)), fmt: 'datahora' };
      return { n: serialDeData(a, me, d), fmt: 'data' };
    }
    m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
    if (m && +m[1] < 24 && +m[2] < 60) return { n: (+m[1] * 3600 + +m[2] * 60 + +(m[3] || 0)) / 86400, fmt: 'hora' };
    return null;
  }
  function formatarGeral(n) {
    if (!isFinite(n)) return '#NÚM!';
    const r = Math.round(n * 1e10) / 1e10;
    if (Math.abs(r) >= 1e15 || (Math.abs(r) > 0 && Math.abs(r) < 1e-9)) return r.toExponential(4).replace('.', ',');
    return String(r).replace('.', ',');
  }

  // ---------- nomes das funções (Excel em português do Brasil <-> inglês) ----------
  const PT_EN = {
    'ABS': 'ABS', 'ACOS': 'ACOS', 'ACOSH': 'ACOSH', 'AGORA': 'NOW', 'ALEATÓRIO': 'RAND', 'ALEATÓRIOENTRE': 'RANDBETWEEN',
    'ANO': 'YEAR', 'ARRED': 'ROUND', 'ARREDMULTB': 'FLOOR', 'ARREDMULTB.MAT': 'FLOOR.MATH', 'ARREDONDAR.PARA.BAIXO': 'ROUNDDOWN',
    'ARREDONDAR.PARA.CIMA': 'ROUNDUP', 'ARRUMAR': 'TRIM', 'ASEN': 'ASIN', 'ASENH': 'ASINH', 'ATAN': 'ATAN', 'ATAN2': 'ATAN2',
    'ATANH': 'ATANH', 'CARACT': 'CHAR', 'CLASSIFICAR': 'SORT', 'COD': 'CODE', 'CÓDIGO': 'CODE', 'COL': 'COLUMN', 'COLS': 'COLUMNS',
    'COMBIN': 'COMBIN', 'CONCAT': 'CONCAT', 'CONCATENAR': 'CONCATENATE', 'CONT.NÚM': 'COUNT', 'CONT.SE': 'COUNTIF',
    'CONT.SES': 'COUNTIFS', 'CONT.VALORES': 'COUNTA', 'CONTAR.VAZIO': 'COUNTBLANK', 'CORREL': 'CORREL', 'CORRESP': 'MATCH',
    'COS': 'COS', 'COSH': 'COSH', 'COT': 'COT', 'DATA': 'DATE', 'DATA.VALOR': 'DATEVALUE', 'DATADIF': 'DATEDIF', 'DATAM': 'EDATE',
    'DESLOC': 'OFFSET', 'DESVPAD': 'STDEV', 'DESVPAD.A': 'STDEV.S', 'DESVPAD.P': 'STDEV.P', 'DESVPADP': 'STDEVP', 'DIA': 'DAY',
    'DIA.DA.SEMANA': 'WEEKDAY', 'DIAS': 'DAYS', 'DIAS360': 'DAYS360', 'DIATRABALHO': 'WORKDAY', 'DIATRABALHOTOTAL': 'NETWORKDAYS',
    'DIREITA': 'RIGHT', 'E': 'AND', 'ÉCÉL.VAZIA': 'ISBLANK', 'ÉERRO': 'ISERR', 'ÉERROS': 'ISERROR', 'ÉFÓRMULA': 'ISFORMULA',
    'ÉIMPAR': 'ISODD', 'ÉLÓGICO': 'ISLOGICAL', 'É.NÃO.DISP': 'ISNA', 'É.NÃO.TEXTO': 'ISNONTEXT', 'ÉNÚM': 'ISNUMBER',
    'ÉPAR': 'ISEVEN', 'ÉREF': 'ISREF', 'ÉTEXTO': 'ISTEXT', 'ENDEREÇO': 'ADDRESS', 'ESCOLHER': 'CHOOSE', 'ESQUERDA': 'LEFT',
    'EXATO': 'EXACT', 'EXP': 'EXP', 'EXT.TEXTO': 'MID', 'FALSO': 'FALSE', 'FATORIAL': 'FACT', 'FILTRO': 'FILTER', 'FIMMÊS': 'EOMONTH',
    'FREQUÊNCIA': 'FREQUENCY', 'GRAUS': 'DEGREES', 'HIPERLINK': 'HYPERLINK', 'HOJE': 'TODAY', 'HORA': 'HOUR', 'ÍMPAR': 'ODD',
    'INCLINAÇÃO': 'SLOPE', 'ÍNDICE': 'INDEX', 'INT': 'INT', 'INTERCEPÇÃO': 'INTERCEPT', 'IPGTO': 'IPMT', 'LIN': 'ROW', 'LINS': 'ROWS',
    'LN': 'LN', 'LOCALIZAR': 'SEARCH', 'LOG': 'LOG', 'LOG10': 'LOG10', 'MAIOR': 'LARGE', 'MAIÚSCULA': 'UPPER', 'MARRED': 'MROUND',
    'MÁXIMO': 'MAX', 'MÁXIMOA': 'MAXA', 'MÁXIMOSES': 'MAXIFS', 'MDC': 'GCD', 'MED': 'MEDIAN', 'MÉDIA': 'AVERAGE', 'MÉDIAA': 'AVERAGEA',
    'MÉDIA.GEOMÉTRICA': 'GEOMEAN', 'MÉDIASE': 'AVERAGEIF', 'MÉDIASES': 'AVERAGEIFS', 'MENOR': 'SMALL', 'MÊS': 'MONTH',
    'MÍNIMO': 'MIN', 'MÍNIMOA': 'MINA', 'MÍNIMOSES': 'MINIFS', 'MINUTO': 'MINUTE', 'MINÚSCULA': 'LOWER', 'MMC': 'LCM', 'MOD': 'MOD',
    'MODO': 'MODE', 'MUDAR': 'REPLACE', 'MULT': 'PRODUCT', 'N': 'N', 'NÃO': 'NOT', 'NÃO.DISP': 'NA', 'NPER': 'NPER',
    'NÚM.CARACT': 'LEN', 'NÚMSEMANA': 'WEEKNUM', 'ORDEM': 'RANK', 'ORDEM.EQ': 'RANK.EQ', 'OU': 'OR', 'OUEXCL': 'XOR', 'PAR': 'EVEN',
    'PARÂMETRO': 'SWITCH', 'PERCENTIL': 'PERCENTILE', 'PGTO': 'PMT', 'PI': 'PI', 'POTÊNCIA': 'POWER', 'PPGTO': 'PPMT',
    'PREVISÃO': 'FORECAST', 'PRI.MAIÚSCULA': 'PROPER', 'PROCH': 'HLOOKUP', 'PROCURAR': 'FIND', 'PROCV': 'VLOOKUP', 'PROCX': 'XLOOKUP',
    'QUARTIL': 'QUARTILE', 'QUOCIENTE': 'QUOTIENT', 'RADIANOS': 'RADIANS', 'RAIZ': 'SQRT', 'REPT': 'REPT', 'ROMANO': 'ROMAN',
    'SE': 'IF', 'SEERRO': 'IFERROR', 'SEGUNDO': 'SECOND', 'SEN': 'SIN', 'SENH': 'SINH', 'SENÃODISP': 'IFNA', 'SEQUÊNCIA': 'SEQUENCE',
    'SES': 'IFS', 'SINAL': 'SIGN', 'SOMA': 'SUM', 'SOMAQUAD': 'SUMSQ', 'SOMARPRODUTO': 'SUMPRODUCT', 'SOMASE': 'SUMIF',
    'SOMASES': 'SUMIFS', 'SUBSTITUIR': 'SUBSTITUTE', 'SUBTOTAL': 'SUBTOTAL', 'TAN': 'TAN', 'TANH': 'TANH', 'TAXA': 'RATE',
    'TEMPO': 'TIME', 'TETO': 'CEILING', 'TETO.MAT': 'CEILING.MATH', 'TEXTO': 'TEXT', 'TIPO': 'TYPE', 'TIR': 'IRR', 'TIRAR': 'CLEAN',
    'TRANSPOR': 'TRANSPOSE', 'TRUNCAR': 'TRUNC', 'ÚNICO': 'UNIQUE', 'UNIRTEXTO': 'TEXTJOIN', 'VALOR': 'VALUE', 'VALOR.TEMPO': 'TIMEVALUE',
    'VAR': 'VAR', 'VAR.A': 'VAR.S', 'VAR.P': 'VAR.P', 'VERDADEIRO': 'TRUE', 'VF': 'FV', 'VP': 'PV', 'VPL': 'NPV'
  };
  const tirarAcento = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const EN_PT = {}, SEM_ACENTO = {};
  for (const [pt, en] of Object.entries(PT_EN)) {
    if (!EN_PT[en] || pt.length > EN_PT[en].length) EN_PT[en] = pt;
    SEM_ACENTO[tirarAcento(pt)] = pt;
  }
  EN_PT.CODE = 'CÓDIGO';
  // funções novas que o Excel grava com o prefixo _xlfn.
  const XLFN = new Set(['XLOOKUP', 'IFS', 'SWITCH', 'TEXTJOIN', 'CONCAT', 'MAXIFS', 'MINIFS', 'FILTER', 'SORT', 'UNIQUE', 'SEQUENCE',
    'IFNA', 'DAYS', 'STDEV.S', 'STDEV.P', 'VAR.S', 'VAR.P', 'RANK.EQ', 'CEILING.MATH', 'FLOOR.MATH', 'ISFORMULA', 'XOR', 'COT']);

  function ptParaIngles(nome) {
    const n = nome.toUpperCase().replace(/^_XLFN\./, '').replace(/^_XLWS\./, '');
    if (PT_EN[n]) return PT_EN[n];
    const s = tirarAcento(n);
    if (SEM_ACENTO[s]) return PT_EN[SEM_ACENTO[s]];
    return n; // já está em inglês (ou não existe)
  }
  function nomePortugues(nome) {
    const n = nome.toUpperCase().replace(/^_XLFN\./, '').replace(/^_XLWS\./, '');
    if (PT_EN[n]) return n;
    const s = tirarAcento(n);
    if (SEM_ACENTO[s]) return SEM_ACENTO[s];
    return EN_PT[n] || n;
  }

  // ---------- erros ----------
  const ERROS_PT = { '#N/A': '#N/D', '#NAME?': '#NOME?', '#VALUE!': '#VALOR!', '#NUM!': '#NÚM!', '#NULL!': '#NULO!', '#CYCLE!': '#CICLO!', '#ERROR!': '#ERRO!', '#SPILL!': '#DESPEJAR!', '#LIC!': '#LIC!', '#DIV/0!': '#DIV/0!', '#REF!': '#REF!' };
  const ERROS_EN = {}; for (const [en, pt] of Object.entries(ERROS_PT)) ERROS_EN[pt] = en;
  const RE_ERRO = /^#(N\/A|N\/D|REF!|VALUE!|VALOR!|DIV\/0!|NAME\?|NOME\?|NUM!|NÚM!|NULL!|NULO!)/i;

  // ---------- tokens ----------
  // tipos: num, str, bool, err, ref (célula), cint (colunas A:C), lint (linhas 1:5), func, op, sep, ap, fp, dp, ac, fc
  const RE_FOLHA = [/^'((?:[^']|'')+)'!/, /^([A-Za-zÀ-ÿ_][\wÀ-ÿ.]*)!/];
  const RE_CINT = /^\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![\wÀ-ÿ(!])/;
  const RE_LINT = /^\$?\d+:\$?\d+(?![\w.,])/;
  const RE_CEL = /^\$?[A-Za-z]{1,3}\$?\d+(?![\wÀ-ÿ(!])/;

  function tokenizar(f, ingles) {
    const t = [];
    let i = 0;
    const s = f;
    const resto = () => s.slice(i);
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') {
        let j = i + 1, v = '';
        while (j < s.length) {
          if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; }
          v += s[j++];
        }
        if (j >= s.length) throw new Error('aspas');
        t.push({ tipo: 'str', v }); i = j + 1; continue;
      }
      let m = RE_ERRO.exec(resto());
      if (m) { t.push({ tipo: 'err', v: m[0].toUpperCase() }); i += m[0].length; continue; }
      // referência com aba: 'Minha aba'!A1, Estoque!A:B, Aba!1:3
      m = RE_FOLHA[0].exec(resto()) || RE_FOLHA[1].exec(resto());
      if (m) {
        const folha = m[1].replace(/''/g, "'");
        const prefixo = m[0];
        i += prefixo.length;
        let r, tipo;
        if ((r = RE_CINT.exec(resto()))) tipo = 'cint';
        else if ((r = RE_LINT.exec(resto()))) tipo = 'lint';
        else if ((r = RE_CEL.exec(resto()))) tipo = 'ref';
        else throw new Error('ref');
        t.push({ tipo, v: r[0].toUpperCase(), folha, txt: prefixo + r[0] }); i += r[0].length; continue;
      }
      m = RE_CINT.exec(resto());
      if (m) { t.push({ tipo: 'cint', v: m[0].toUpperCase(), txt: m[0] }); i += m[0].length; continue; }
      m = RE_LINT.exec(resto());
      if (m && (t.length === 0 || ['op', 'sep', 'ap'].includes(t[t.length - 1].tipo))) { t.push({ tipo: 'lint', v: m[0], txt: m[0] }); i += m[0].length; continue; }
      m = (ingles ? /^(\d+(\.\d+)?([eE][-+]?\d+)?|\.\d+)/ : /^(\d+([.,]\d+)?([eE][-+]?\d+)?|\.\d+)/).exec(resto());
      if (m) { t.push({ tipo: 'num', v: parseFloat(m[0].replace(',', '.')), txt: m[0] }); i += m[0].length; continue; }
      m = RE_CEL.exec(resto());
      if (m) {
        // pode ser nome de função como LOG10( — RE_CEL já exclui o caso seguido de "("
        t.push({ tipo: 'ref', v: m[0].toUpperCase(), txt: m[0] }); i += m[0].length; continue;
      }
      m = /^[A-Za-zÀ-ÿ_][\wÀ-ÿ.]*/.exec(resto());
      if (m) {
        const palavra = m[0];
        let k = i + palavra.length;
        while (s[k] === ' ') k++;
        if (s[k] === '(') { t.push({ tipo: 'func', v: palavra.toUpperCase() }); i += palavra.length; continue; }
        const up = palavra.toUpperCase();
        if (up === 'VERDADEIRO' || up === 'TRUE') { t.push({ tipo: 'bool', v: true }); i += palavra.length; continue; }
        if (up === 'FALSO' || up === 'FALSE') { t.push({ tipo: 'bool', v: false }); i += palavra.length; continue; }
        // nome definido (named range): passa adiante
        t.push({ tipo: 'nome', v: palavra }); i += palavra.length; continue;
      }
      const dois = s.substr(i, 2);
      if (dois === '<=' || dois === '>=' || dois === '<>') { t.push({ tipo: 'op', v: dois }); i += 2; continue; }
      if ('+-*/^&=<>%'.includes(ch)) { t.push({ tipo: 'op', v: ch }); i++; continue; }
      if (ch === ';') { t.push({ tipo: 'sep', v: ';' }); i++; continue; }
      if (ch === ',') { t.push({ tipo: 'sep', v: ',' }); i++; continue; }
      if (ch === '\\') { t.push({ tipo: 'sep', v: '\\' }); i++; continue; }
      if (ch === '(') { t.push({ tipo: 'ap' }); i++; continue; }
      if (ch === ')') { t.push({ tipo: 'fp' }); i++; continue; }
      if (ch === ':') { t.push({ tipo: 'dp' }); i++; continue; }
      if (ch === '{') { t.push({ tipo: 'ac' }); i++; continue; }
      if (ch === '}') { t.push({ tipo: 'fc' }); i++; continue; }
      throw new Error('caractere ' + ch);
    }
    return t;
  }

  // ---------- tradução ----------
  function citarFolha(n) { return /^[A-Za-z_][\w.]*$/.test(n) && !/^[A-Za-z]{1,3}\d+$/.test(n) ? n : "'" + n.replace(/'/g, "''") + "'"; }
  const aspas = n => "'" + n.replace(/'/g, "''") + "'";
  function refTexto(t, modo) {
    if (t.folha === undefined) return t.v;
    return (modo === 'hf' ? aspas(t.folha) : citarFolha(t.folha)) + '!' + t.v;
  }
  // modo: 'hf' (para o HyperFormula), 'excel' (para gravar .xlsx), 'pt' (de inglês para português)
  function traduzir(f, modo) {
    let tokens;
    try { tokens = tokenizar(f, modo === 'pt'); } catch (e) { return null; }
    const ingles = modo !== 'pt';
    let out = '', chaves = 0;
    for (const t of tokens) {
      switch (t.tipo) {
        case 'num': out += ingles ? String(t.v) : String(t.v).replace('.', ','); break;
        case 'str': out += '"' + t.v.replace(/"/g, '""') + '"'; break;
        case 'bool': out += modo === 'hf' ? (t.v ? 'TRUE()' : 'FALSE()') : ingles ? (t.v ? 'TRUE' : 'FALSE') : (t.v ? 'VERDADEIRO' : 'FALSO'); break;
        case 'err': out += ingles ? (ERROS_EN[t.v] || t.v) : (ERROS_PT[t.v] || t.v); break;
        case 'ref': case 'cint': case 'lint': out += refTexto(t, modo); break;
        case 'nome': out += t.v; break;
        case 'func': {
          if (ingles) { const en = ptParaIngles(t.v); out += (modo === 'excel' && XLFN.has(en) ? '_xlfn.' : '') + en; }
          else out += nomePortugues(t.v);
          break;
        }
        case 'op': out += t.v; break;
        case 'sep':
          if (chaves > 0) {
            // em constantes de matriz: português usa ";" para linha e "\" para coluna; inglês usa ";" e ","
            if (ingles) out += t.v === '\\' ? ',' : ';';
            else out += t.v === ',' ? '\\' : ';';
          } else out += ingles ? ',' : ';';
          break;
        case 'ap': out += '('; break;
        case 'fp': out += ')'; break;
        case 'dp': out += ':'; break;
        case 'ac': chaves++; out += '{'; break;
        case 'fc': chaves--; out += '}'; break;
      }
    }
    return out;
  }

  // ---------- reescrever referências (copiar/colar, inserir/excluir, renomear aba) ----------
  // fn(ponta) devolve {c, l} novos (ou null para #REF!) ou undefined para manter
  // ponta: { folha, abC, c, abL, l, inicio, fim } — c ou l é null em intervalos de coluna/linha inteiros
  function reescrever(f, fn, fnFolha) {
    if (typeof f !== 'string' || f[0] !== '=') return f;
    let tokens;
    try { tokens = tokenizar(f.slice(1)); } catch (e) { return f; }
    let out = '', i = 1, folhaAnterior;
    for (let k = 0; k < tokens.length; k++) {
      const t = tokens[k];
      if (t.tipo !== 'ref' && t.tipo !== 'cint' && t.tipo !== 'lint') { if (t.tipo !== 'dp') folhaAnterior = undefined; continue; }
      const pos = f.indexOf(t.txt, i);
      if (pos < 0) continue;
      out += f.slice(i, pos);
      const corte = t.folha !== undefined ? t.txt.lastIndexOf('!') + 1 : 0;
      let prefixo = t.txt.slice(0, corte);
      const corpo = t.txt.slice(corte);
      if (t.folha !== undefined && fnFolha) {
        const nf = fnFolha(t.folha);
        if (nf !== undefined) prefixo = citarFolha(nf) + '!';
      }
      const ehFim = !!(tokens[k - 1] && tokens[k - 1].tipo === 'dp');
      const folhaEf = t.folha !== undefined ? t.folha : (ehFim ? folhaAnterior : undefined);
      const ehInicio = !!(tokens[k + 1] && tokens[k + 1].tipo === 'dp');
      let novo = corpo;
      if (fn) {
        const partes = t.tipo === 'ref' ? [corpo] : corpo.split(':');
        const res = partes.map((p, idx) => {
          const m = /^(\$?)([A-Za-z]{1,3})?(\$?)(\d+)?$/.exec(p);
          if (!m) return p;
          const ponta = {
            folha: folhaEf, abC: !!m[1] && !!m[2], c: m[2] ? colParaNum(m[2]) : null,
            abL: t.tipo === 'lint' ? !!m[1] : !!m[3], l: m[4] ? parseInt(m[4], 10) - 1 : null,
            inicio: t.tipo === 'ref' ? ehInicio : idx === 0, fim: t.tipo === 'ref' ? ehFim : idx === 1
          };
          const r = fn(ponta);
          if (r === undefined) return p;
          if (r === null) return '#REF!';
          if (ponta.c !== null && r.c < 0) return '#REF!';
          if (ponta.l !== null && r.l < 0) return '#REF!';
          const col = ponta.c !== null ? (ponta.abC ? '$' : '') + numParaCol(r.c) : '';
          const lin = ponta.l !== null ? (ponta.abL ? '$' : '') + (r.l + 1) : '';
          return col + lin;
        });
        novo = res.includes('#REF!') ? '#REF!' : res.join(':');
      }
      out += (novo === '#REF!' ? '' : prefixo) + novo;
      i = pos + t.txt.length;
      folhaAnterior = folhaEf;
    }
    return '=' + out + f.slice(i);
  }

  function deslocarFormula(f, dc, dl) {
    return reescrever(f, r => ({ c: r.c === null || r.abC ? r.c : r.c + dc, l: r.l === null || r.abL ? r.l : r.l + dl }));
  }

  // eixo 'l' (linhas) ou 'c' (colunas); delta > 0 insere, < 0 exclui |delta| a partir de pos
  function ajustarEstrutura(f, alvo, eixo, pos, delta) {
    return reescrever(f, r => {
      if (!alvo(r.folha)) return undefined;
      let idx = eixo === 'l' ? r.l : r.c;
      if (idx === null) return undefined;
      if (delta > 0) { if (idx >= pos) idx += delta; else return undefined; }
      else {
        const n = -delta;
        if (idx >= pos + n) idx -= n;
        else if (idx >= pos) {
          if (r.inicio) idx = pos;
          else if (r.fim) idx = pos - 1;
          else return null;
        } else return undefined;
      }
      return eixo === 'l' ? { c: r.c, l: idx } : { c: idx, l: r.l };
    });
  }

  function renomearFolhaEm(f, antigo, novo) {
    const a = antigo.toLowerCase();
    return reescrever(f, null, nome => nome.toLowerCase() === a ? novo : undefined);
  }

  function primeiraRef(f) {
    try { return tokenizar(f.replace(/^=/, '')).find(k => k.tipo === 'ref') || null; } catch (e) { return null; }
  }

  const Motor = {
    colParaNum, numParaCol, endereco, lerEndereco, lerIntervalo, lerNumero, lerValor, formatarGeral, tokenizar,
    serialDeData, dataDeSerial, textoData, textoHora,
    deslocarFormula, ajustarEstrutura, renomearFolhaEm, citarFolha, primeiraRef,
    paraHF: f => traduzir(f, 'hf'), paraExcel: f => traduzir(f, 'excel'), deExcel: f => traduzir(f, 'pt'),
    erroPt: e => ERROS_PT[e] || e, nomePortugues, ptParaIngles,
    FUNCOES_PT: Object.keys(PT_EN).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Motor;
  else raiz.Motor = Motor;
})(typeof window !== 'undefined' ? window : globalThis);
