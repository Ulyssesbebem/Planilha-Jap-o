/* Motor de fórmulas da Planilha do Bar.
 * Fórmulas no padrão do Excel em português: ";" separa argumentos e "," é decimal.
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

  // ---------- erros ----------
  class Erro { constructor(t) { this.t = t; } toString() { return this.t; } }
  const E = {
    div: new Erro('#DIV/0!'), valor: new Erro('#VALOR!'), ref: new Erro('#REF!'),
    nome: new Erro('#NOME?'), circ: new Erro('#CIRC!'), nd: new Erro('#N/D'), num: new Erro('#NÚM!')
  };
  const ehErro = v => v instanceof Erro;

  // ---------- leitura de valores digitados ----------
  // "3,50" -> 3.5 | "1.234,56" -> 1234.56 | "R$ 10" -> 10 (moeda) | "15%" -> 0.15 (porcentagem)
  function lerNumero(txt) {
    let s = String(txt).trim();
    if (!s) return null;
    let fmt = null;
    if (/^-?\s*R\$/i.test(s)) { fmt = 'brl'; s = s.replace(/R\$/i, '').replace(/\s+/g, ''); }
    if (/%$/.test(s)) { fmt = 'pct'; s = s.slice(0, -1).trim(); }
    if (!/^[-+]?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$|^[-+]?\d*\.\d+$|^[-+]?\d+\.$/.test(s)) {
      if (!/^[-+]?,\d+$/.test(s)) return null;
    }
    let n;
    if (s.includes(',')) n = parseFloat(s.replace(/\./g, '').replace(',', '.'));
    else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) n = parseFloat(s.replace(/\./g, ''));
    else n = parseFloat(s);
    if (!isFinite(n)) return null;
    if (fmt === 'pct') n = n / 100;
    return { n, fmt };
  }

  // ---------- tokens ----------
  // tipos: num, str, bool, ref (com folha opcional), func, op, sep, ap, fp, dp (":")
  function tokenizar(f, ingles) {
    const t = [];
    let i = 0;
    const s = f;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (s.startsWith('#REF!', i)) throw E.ref;
      if (ch === '"') {
        let j = i + 1, v = '';
        while (j < s.length) {
          if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; }
          v += s[j++];
        }
        if (j >= s.length) throw E.valor;
        t.push({ tipo: 'str', v }); i = j + 1; continue;
      }
      // número: 12 | 12,5 | 12.5 | ,5
      let m = (ingles ? /^(\d+(\.\d+)?|\.\d+)/ : /^(\d+([.,]\d+)?|\.\d+)/).exec(s.slice(i));
      if (m && !/[A-Za-z_]/.test(s[i - 1] || '')) {
        // não confundir com referência (ex.: A1 já foi pego antes)
        t.push({ tipo: 'num', v: parseFloat(m[0].replace(',', '.')) }); i += m[0].length; continue;
      }
      // referência a outra folha: 'Minha aba'!A1 ou Estoque!A1
      m = /^'((?:[^']|'')+)'!/.exec(s.slice(i)) || /^([A-Za-zÀ-ÿ_][\wÀ-ÿ.]*)!/.exec(s.slice(i));
      if (m) {
        const folha = m[1].replace(/''/g, "'");
        i += m[0].length;
        const r = /^\$?[A-Za-z]{1,3}\$?\d+/.exec(s.slice(i));
        if (!r) throw E.ref;
        t.push({ tipo: 'ref', v: r[0].toUpperCase(), folha, txt: m[0] + r[0] }); i += r[0].length; continue;
      }
      // função ou nome ou referência
      m = /^[A-Za-zÀ-ÿ_][\wÀ-ÿ.]*/.exec(s.slice(i));
      if (m) {
        const palavra = m[0];
        let k = i + palavra.length;
        while (s[k] === ' ') k++;
        if (s[k] === '(') { t.push({ tipo: 'func', v: palavra.toUpperCase() }); i += palavra.length; continue; }
        const up = palavra.toUpperCase();
        if (/^\$?[A-Z]{1,3}\$?\d+$/.test(up.replace(/\$/g, '')) && /^\$?[A-Za-z]{1,3}\$?\d+$/.test(palavra)) {
          t.push({ tipo: 'ref', v: up, txt: palavra }); i += palavra.length; continue;
        }
        if (up === 'VERDADEIRO' || up === 'TRUE') { t.push({ tipo: 'bool', v: true }); i += palavra.length; continue; }
        if (up === 'FALSO' || up === 'FALSE') { t.push({ tipo: 'bool', v: false }); i += palavra.length; continue; }
        throw E.nome;
      }
      // $A$1 começa com $
      m = /^\$[A-Za-z]{1,3}\$?\d+/.exec(s.slice(i));
      if (m) { t.push({ tipo: 'ref', v: m[0].toUpperCase(), txt: m[0] }); i += m[0].length; continue; }
      const dois = s.substr(i, 2);
      if (dois === '<=' || dois === '>=' || dois === '<>') { t.push({ tipo: 'op', v: dois }); i += 2; continue; }
      if ('+-*/^&=<>%'.includes(ch)) { t.push({ tipo: 'op', v: ch }); i++; continue; }
      if (ch === ';' || ch === ',') { t.push({ tipo: 'sep' }); i++; continue; }
      if (ch === '(') { t.push({ tipo: 'ap' }); i++; continue; }
      if (ch === ')') { t.push({ tipo: 'fp' }); i++; continue; }
      if (ch === ':') { t.push({ tipo: 'dp' }); i++; continue; }
      throw E.valor;
    }
    return t;
  }

  // ---------- análise (árvore) ----------
  function analisar(f) {
    const t = tokenizar(f);
    let p = 0;
    const olha = () => t[p];
    const pega = () => t[p++];
    const ehOp = (...ops) => olha() && olha().tipo === 'op' && ops.includes(olha().v);

    function expr() { return comparacao(); }
    function comparacao() {
      let a = concat();
      while (ehOp('=', '<>', '<', '>', '<=', '>=')) { const o = pega().v; a = { k: 'bin', o, a, b: concat() }; }
      return a;
    }
    function concat() {
      let a = soma();
      while (ehOp('&')) { pega(); a = { k: 'bin', o: '&', a, b: soma() }; }
      return a;
    }
    function soma() {
      let a = mult();
      while (ehOp('+', '-')) { const o = pega().v; a = { k: 'bin', o, a, b: mult() }; }
      return a;
    }
    function mult() {
      let a = pot();
      while (ehOp('*', '/')) { const o = pega().v; a = { k: 'bin', o, a, b: pot() }; }
      return a;
    }
    function pot() {
      let a = unario();
      while (ehOp('^')) { pega(); a = { k: 'bin', o: '^', a, b: unario() }; }
      return a;
    }
    function unario() {
      if (ehOp('-')) { pega(); return { k: 'neg', a: unario() }; }
      if (ehOp('+')) { pega(); return unario(); }
      let a = primario();
      while (ehOp('%')) { pega(); a = { k: 'pct', a }; }
      return a;
    }
    function primario() {
      const tk = pega();
      if (!tk) throw E.valor;
      if (tk.tipo === 'num') return { k: 'num', v: tk.v };
      if (tk.tipo === 'str') return { k: 'str', v: tk.v };
      if (tk.tipo === 'bool') return { k: 'bool', v: tk.v };
      if (tk.tipo === 'ap') { const e = expr(); if (!olha() || olha().tipo !== 'fp') throw E.valor; pega(); return e; }
      if (tk.tipo === 'ref') {
        if (olha() && olha().tipo === 'dp') {
          pega();
          const fim = pega();
          if (!fim || fim.tipo !== 'ref') throw E.ref;
          return { k: 'int', folha: tk.folha, de: lerEndereco(tk.v), ate: lerEndereco(fim.v) };
        }
        return { k: 'ref', folha: tk.folha, e: lerEndereco(tk.v) };
      }
      if (tk.tipo === 'func') {
        if (!olha() || olha().tipo !== 'ap') throw E.valor;
        pega();
        const args = [];
        if (olha() && olha().tipo === 'fp') { pega(); return { k: 'func', nome: tk.v, args }; }
        while (true) {
          // argumento vazio: SE(A1;;2)
          if (olha() && (olha().tipo === 'sep' || olha().tipo === 'fp')) args.push({ k: 'vazio' });
          else args.push(expr());
          const s = pega();
          if (!s) throw E.valor;
          if (s.tipo === 'fp') break;
          if (s.tipo !== 'sep') throw E.valor;
        }
        return { k: 'func', nome: tk.v, args };
      }
      throw E.valor;
    }
    const arvore = expr();
    if (p < t.length) throw E.valor;
    return arvore;
  }

  // ---------- conversões ----------
  function paraNumero(v) {
    if (ehErro(v)) return v;
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    const r = lerNumero(v);
    return r ? r.n : E.valor;
  }
  function paraTexto(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? 'VERDADEIRO' : 'FALSO';
    if (typeof v === 'number') return formatarGeral(v);
    return String(v);
  }
  function paraBool(v) {
    if (ehErro(v)) return v;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    if (v === null || v === '') return false;
    const u = String(v).toUpperCase();
    if (u === 'VERDADEIRO' || u === 'TRUE') return true;
    if (u === 'FALSO' || u === 'FALSE') return false;
    return E.valor;
  }
  function formatarGeral(n) {
    if (!isFinite(n)) return '#NÚM!';
    const r = Math.round(n * 1e10) / 1e10;
    if (Math.abs(r) >= 1e15 || (Math.abs(r) > 0 && Math.abs(r) < 1e-9)) return r.toExponential(4).replace('.', ',');
    return String(r).replace('.', ',');
  }

  // ---------- critérios de CONT.SE / SOMASE ----------
  function criterio(c) {
    if (typeof c === 'number' || typeof c === 'boolean') return v => v === c || (typeof v === 'string' && lerNumero(v) && lerNumero(v).n === c);
    const s = paraTexto(c);
    const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(s);
    const op = m[1] || '=';
    const alvo = m[2];
    const num = lerNumero(alvo);
    const curinga = !num && /[*?]/.test(alvo);
    const re = curinga ? new RegExp('^' + alvo.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i') : null;
    return v => {
      if (ehErro(v)) return false;
      if (num) {
        const n = typeof v === 'number' ? v : (typeof v === 'string' && lerNumero(v) ? lerNumero(v).n : null);
        if (n === null) return op === '<>';
        switch (op) {
          case '=': return n === num.n; case '<>': return n !== num.n;
          case '<': return n < num.n; case '>': return n > num.n;
          case '<=': return n <= num.n; case '>=': return n >= num.n;
        }
      }
      const tv = paraTexto(v).toLowerCase(), ta = alvo.toLowerCase();
      const igual = re ? re.test(paraTexto(v)) : tv === ta;
      switch (op) {
        case '=': return alvo === '' ? (v === null || v === '') : igual;
        case '<>': return alvo === '' ? !(v === null || v === '') : !igual;
        case '<': return tv < ta; case '>': return tv > ta;
        case '<=': return tv <= ta; case '>=': return tv >= ta;
      }
      return false;
    };
  }

  // ---------- funções ----------
  // cada função recebe args "crus" (já avaliados): valores ou {intervalo: [[...]]}
  function achatar(args, soNumeros) {
    const out = [];
    for (const a of args) {
      if (a && a.intervalo) {
        for (const linha of a.intervalo) for (const v of linha) {
          if (ehErro(v)) throw v;
          if (typeof v === 'number') out.push(v);
          else if (!soNumeros && v !== null && v !== '') out.push(v);
        }
      } else {
        if (ehErro(a)) throw a;
        if (a === null || a === undefined) continue;
        if (soNumeros) { const n = paraNumero(a); if (ehErro(n)) throw n; out.push(n); }
        else out.push(a);
      }
    }
    return out;
  }
  function escalar(a) {
    if (a && a.intervalo) {
      const l = a.intervalo;
      if (l.length === 1 && l[0].length === 1) return l[0][0];
      return E.valor;
    }
    return a;
  }
  function num(a) { const v = paraNumero(escalar(a)); if (ehErro(v)) throw v; return v; }
  function lista(a) { return a && a.intervalo ? a.intervalo.flat() : [a]; }

  const F = {
    SOMA: a => achatar(a, true).reduce((x, y) => x + y, 0),
    'MÉDIA': a => { const v = achatar(a, true); if (!v.length) throw E.div; return v.reduce((x, y) => x + y, 0) / v.length; },
    'MÍNIMO': a => { const v = achatar(a, true); return v.length ? Math.min(...v) : 0; },
    'MÁXIMO': a => { const v = achatar(a, true); return v.length ? Math.max(...v) : 0; },
    'CONT.NÚM': a => a.flatMap(lista).filter(v => typeof v === 'number').length,
    'CONT.VALORES': a => a.flatMap(lista).filter(v => v !== null && v !== undefined && v !== '').length,
    'CONT.SE': a => { const t = criterio(escalar(a[1])); return lista(a[0]).filter(t).length; },
    SOMASE: a => {
      const t = criterio(escalar(a[1]));
      const base = lista(a[0]);
      const soma = a.length > 2 ? lista(a[2]) : base;
      let s = 0;
      base.forEach((v, i) => { if (t(v)) { const n = soma[i]; if (typeof n === 'number') s += n; } });
      return s;
    },
    SE: a => {
      const c = paraBool(escalar(a[0])); if (ehErro(c)) throw c;
      const r = c ? (a.length > 1 ? a[1] : true) : (a.length > 2 ? a[2] : false);
      return r === undefined || r === null ? 0 : escalar(r);
    },
    SEERRO: a => { const v = escalar(a[0]); return ehErro(v) ? escalar(a[1]) : v; },
    E: a => { for (const v of achatar(a, false)) { const b = paraBool(v); if (ehErro(b)) throw b; if (!b) return false; } return true; },
    OU: a => { for (const v of achatar(a, false)) { const b = paraBool(v); if (ehErro(b)) throw b; if (b) return true; } return false; },
    'NÃO': a => { const b = paraBool(escalar(a[0])); if (ehErro(b)) throw b; return !b; },
    ARRED: a => { const d = a.length > 1 ? num(a[1]) : 0; const f = Math.pow(10, d); const x = num(a[0]); return Math.sign(x) * Math.round(Math.abs(x) * f + 1e-9) / f; },
    ABS: a => Math.abs(num(a[0])),
    INT: a => Math.floor(num(a[0])),
    MULT: a => achatar(a, true).reduce((x, y) => x * y, 1),
    CONCATENAR: a => achatar(a, false).map(paraTexto).join(''),
    HOJE: () => { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); },
    PROCV: a => {
      const alvo = escalar(a[0]);
      const tab = a[1] && a[1].intervalo;
      if (!tab) throw E.valor;
      const col = num(a[2]);
      if (col < 1 || col > tab[0].length) throw E.ref;
      // 4º argumento VERDADEIRO = busca aproximada (tabela ordenada); senão, busca exata
      const aproximado = a.length > 3 && paraBool(escalar(a[3])) === true;
      const ta = paraTexto(alvo).toLowerCase();
      if (!aproximado) {
        for (const linha of tab) {
          const v = linha[0];
          if (typeof alvo === 'number' && typeof v === 'number' ? v === alvo : paraTexto(v).toLowerCase() === ta) return vazioZero(linha[col - 1]);
        }
        throw E.nd;
      }
      let achou = null;
      for (const linha of tab) { const v = linha[0]; if (typeof v === 'number' && v <= alvo) achou = linha; else if (typeof v === 'number' && v > alvo) break; }
      if (!achou) throw E.nd;
      return vazioZero(achou[col - 1]);
    }
  };
  function vazioZero(v) { return v === null || v === undefined ? 0 : v; }

  // nomes alternativos (sem acento e em inglês)
  const APELIDOS = {
    SUM: 'SOMA', MEDIA: 'MÉDIA', AVERAGE: 'MÉDIA', MINIMO: 'MÍNIMO', MIN: 'MÍNIMO', MAXIMO: 'MÁXIMO', MAX: 'MÁXIMO',
    'CONT.NUM': 'CONT.NÚM', COUNT: 'CONT.NÚM', COUNTA: 'CONT.VALORES', COUNTIF: 'CONT.SE', SUMIF: 'SOMASE',
    IF: 'SE', IFERROR: 'SEERRO', AND: 'E', OR: 'OU', NAO: 'NÃO', NOT: 'NÃO', ROUND: 'ARRED', PRODUCT: 'MULT',
    CONCATENATE: 'CONCATENAR', CONCAT: 'CONCATENAR', TODAY: 'HOJE', VLOOKUP: 'PROCV'
  };
  // nome em inglês para gravar no .xlsx
  const INGLES = {
    SOMA: 'SUM', 'MÉDIA': 'AVERAGE', 'MÍNIMO': 'MIN', 'MÁXIMO': 'MAX', 'CONT.NÚM': 'COUNT', 'CONT.VALORES': 'COUNTA',
    'CONT.SE': 'COUNTIF', SOMASE: 'SUMIF', SE: 'IF', SEERRO: 'IFERROR', E: 'AND', OU: 'OR', 'NÃO': 'NOT',
    ARRED: 'ROUND', ABS: 'ABS', INT: 'INT', MULT: 'PRODUCT', CONCATENAR: 'CONCATENATE', HOJE: 'TODAY', PROCV: 'VLOOKUP'
  };
  const nomeOficial = n => F[n] ? n : (APELIDOS[n] || null);
  const PORTUGUES = {}; for (const k in INGLES) PORTUGUES[INGLES[k]] = k;

  // ---------- avaliação ----------
  // pasta: { folhas: [{nome, celulas: {A1: {v: '...'}}}] }
  // ctx: { pasta, cache: Map, pilha: Set }
  function novoContexto(pasta) { return { pasta, cache: new Map(), pilha: new Set(), arvores: new Map() }; }

  function achaFolha(ctx, nome, atual) {
    if (nome === undefined) return atual;
    const n = nome.toLowerCase();
    return ctx.pasta.folhas.findIndex(f => f.nome.toLowerCase() === n);
  }

  // valor de uma célula (número, texto, booleano, erro ou null)
  function valorCelula(ctx, fi, end) {
    const chave = fi + '!' + end;
    if (ctx.cache.has(chave)) return ctx.cache.get(chave);
    const folha = ctx.pasta.folhas[fi];
    const cel = folha && folha.celulas[end];
    const bruto = cel ? cel.v : '';
    let v;
    if (bruto === undefined || bruto === null || bruto === '') v = null;
    else if (typeof bruto === 'string' && bruto[0] === "'") v = bruto.slice(1);
    else if (typeof bruto === 'string' && bruto[0] === '=' && bruto.length > 1) {
      if (ctx.pilha.has(chave)) return E.circ;
      ctx.pilha.add(chave);
      try {
        let arv = ctx.arvores.get(bruto);
        if (!arv) { arv = analisar(bruto.slice(1)); ctx.arvores.set(bruto, arv); }
        v = escalar(avaliar(arv, ctx, fi));
        if (v === null) v = 0;
        if (typeof v === 'number' && !isFinite(v)) v = E.num;
      } catch (e) {
        v = ehErro(e) ? e : E.valor;
      }
      ctx.pilha.delete(chave);
    } else {
      const r = lerNumero(bruto);
      v = r ? r.n : String(bruto);
    }
    ctx.cache.set(chave, v);
    return v;
  }

  function avaliar(n, ctx, fi) {
    switch (n.k) {
      case 'num': case 'str': case 'bool': return n.v;
      case 'vazio': return null;
      case 'ref': {
        const f = achaFolha(ctx, n.folha, fi);
        if (f < 0 || !n.e) throw E.ref;
        return valorCelula(ctx, f, endereco(n.e.c, n.e.l));
      }
      case 'int': {
        const f = achaFolha(ctx, n.folha, fi);
        if (f < 0 || !n.de || !n.ate) throw E.ref;
        const c1 = Math.min(n.de.c, n.ate.c), c2 = Math.max(n.de.c, n.ate.c);
        const l1 = Math.min(n.de.l, n.ate.l), l2 = Math.max(n.de.l, n.ate.l);
        if ((c2 - c1 + 1) * (l2 - l1 + 1) > 200000) throw E.ref;
        const m = [];
        for (let l = l1; l <= l2; l++) { const linha = []; for (let c = c1; c <= c2; c++) linha.push(valorCelula(ctx, f, endereco(c, l))); m.push(linha); }
        return { intervalo: m };
      }
      case 'neg': { const v = paraNumero(escalar(avaliar(n.a, ctx, fi))); if (ehErro(v)) throw v; return -v; }
      case 'pct': { const v = paraNumero(escalar(avaliar(n.a, ctx, fi))); if (ehErro(v)) throw v; return v / 100; }
      case 'bin': {
        const a = escalar(avaliar(n.a, ctx, fi)), b = escalar(avaliar(n.b, ctx, fi));
        if (ehErro(a)) throw a; if (ehErro(b)) throw b;
        if (n.o === '&') return paraTexto(a) + paraTexto(b);
        if (['=', '<>', '<', '>', '<=', '>='].includes(n.o)) return comparar(n.o, a, b);
        const x = paraNumero(a), y = paraNumero(b);
        if (ehErro(x)) throw x; if (ehErro(y)) throw y;
        switch (n.o) {
          case '+': return x + y; case '-': return x - y; case '*': return x * y;
          case '/': if (y === 0) throw E.div; return x / y;
          case '^': return Math.pow(x, y);
        }
        throw E.valor;
      }
      case 'func': {
        const nome = nomeOficial(n.nome);
        if (!nome) throw E.nome;
        // SE e SEERRO avaliam só o ramo necessário
        if (nome === 'SE') {
          const c = paraBool(escalar(avaliar(n.args[0], ctx, fi))); if (ehErro(c)) throw c;
          if (c) return n.args.length > 1 ? vazioZero(escalar(avaliar(n.args[1], ctx, fi))) : true;
          return n.args.length > 2 ? vazioZero(escalar(avaliar(n.args[2], ctx, fi))) : false;
        }
        if (nome === 'SEERRO') {
          try { const v = escalar(avaliar(n.args[0], ctx, fi)); if (ehErro(v)) throw v; return v; }
          catch (e) { if (!ehErro(e)) throw e; return n.args.length > 1 ? vazioZero(escalar(avaliar(n.args[1], ctx, fi))) : ''; }
        }
        const args = n.args.map(a => avaliar(a, ctx, fi));
        return F[nome](args);
      }
    }
    throw E.valor;
  }

  function comparar(o, a, b) {
    if (a === null) a = typeof b === 'string' ? '' : 0;
    if (b === null) b = typeof a === 'string' ? '' : 0;
    let x = a, y = b;
    if (typeof a === 'string' && typeof b === 'string') { x = a.toLowerCase(); y = b.toLowerCase(); }
    else if (typeof a !== typeof b) {
      // número < texto < booleano (como no Excel)
      const ordem = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2;
      x = ordem(a); y = ordem(b);
    }
    switch (o) {
      case '=': return x === y; case '<>': return x !== y;
      case '<': return x < y; case '>': return x > y;
      case '<=': return x <= y; case '>=': return x >= y;
    }
  }

  // ---------- reescrever referências (copiar/colar, inserir/excluir linhas, renomear aba) ----------
  // fn(info) devolve o novo texto da referência (sem a folha) ou undefined para manter
  // info: { folha, abC, c, abL, l, inicio (é início de intervalo), fim (é fim de intervalo) }
  function reescrever(f, fn, fnFolha) {
    if (typeof f !== 'string' || f[0] !== '=') return f;
    let tokens;
    try { tokens = tokenizar(f.slice(1)); } catch (e) { return f; }
    let out = '', i = 1;
    for (let k = 0; k < tokens.length; k++) {
      const t = tokens[k];
      if (t.tipo !== 'ref') continue;
      const pos = f.indexOf(t.txt, i);
      if (pos < 0) continue;
      out += f.slice(i, pos);
      const corte = t.folha !== undefined ? t.txt.lastIndexOf('!') + 1 : 0;
      let prefixo = t.txt.slice(0, corte);
      const refTxt = t.txt.slice(corte);
      if (t.folha !== undefined && fnFolha) {
        const nf = fnFolha(t.folha);
        if (nf !== undefined) prefixo = citarFolha(nf) + '!';
      }
      const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/.exec(refTxt);
      let novo;
      if (m && fn) {
        const ehFim = !!(tokens[k - 1] && tokens[k - 1].tipo === 'dp');
        // o fim de um intervalo (Aba!A1:B5) pertence à mesma aba do início
        const folhaEf = t.folha !== undefined ? t.folha : (ehFim && tokens[k - 2] && tokens[k - 2].tipo === 'ref' ? tokens[k - 2].folha : undefined);
        novo = fn({
          folha: folhaEf, abC: !!m[1], c: colParaNum(m[2]), abL: !!m[3], l: parseInt(m[4], 10) - 1,
          inicio: !!(tokens[k + 1] && tokens[k + 1].tipo === 'dp'), fim: !!(tokens[k - 1] && tokens[k - 1].tipo === 'dp')
        });
      }
      out += prefixo + (novo === undefined ? refTxt : novo);
      i = pos + t.txt.length;
    }
    return '=' + out + f.slice(i);
  }
  function citarFolha(n) { return /^[A-Za-zÀ-ÿ_][\wÀ-ÿ.]*$/.test(n) && !/^[A-Za-z]{1,3}\d+$/.test(n) ? n : "'" + n.replace(/'/g, "''") + "'"; }
  function montarRef(r, c, l) { return (c < 0 || l < 0) ? '#REF!' : (r.abC ? '$' : '') + numParaCol(c) + (r.abL ? '$' : '') + (l + 1); }

  function deslocarFormula(f, dc, dl) {
    return reescrever(f, r => montarRef(r, r.abC ? r.c : r.c + dc, r.abL ? r.l : r.l + dl));
  }

  // eixo 'l' (linhas) ou 'c' (colunas); delta > 0 insere, < 0 exclui |delta| a partir de pos
  // alvo(folha) diz se a referência aponta para a aba alterada
  function ajustarEstrutura(f, alvo, eixo, pos, delta) {
    return reescrever(f, r => {
      if (!alvo(r.folha)) return undefined;
      let idx = eixo === 'l' ? r.l : r.c;
      if (delta > 0) { if (idx >= pos) idx += delta; else return undefined; }
      else {
        const n = -delta;
        if (idx >= pos + n) idx -= n;
        else if (idx >= pos) {
          if (r.inicio) idx = pos;
          else if (r.fim) idx = pos - 1;
          else return '#REF!';
        } else return undefined;
      }
      return eixo === 'l' ? montarRef(r, r.c, idx) : montarRef(r, idx, r.l);
    });
  }

  function renomearFolhaEm(f, antigo, novo) {
    const a = antigo.toLowerCase();
    return reescrever(f, null, nome => nome.toLowerCase() === a ? novo : undefined);
  }

  // ---------- tradução para o .xlsx (inglês, vírgula como separador) ----------
  function traduzir(f, paraIngles) {
    let tokens;
    try { tokens = tokenizar(f, !paraIngles); } catch (e) { return null; }
    // remonta a partir dos tokens
    let out = '';
    for (const t of tokens) {
      switch (t.tipo) {
        case 'num': out += paraIngles ? String(t.v) : String(t.v).replace('.', ','); break;
        case 'str': out += '"' + t.v.replace(/"/g, '""') + '"'; break;
        case 'bool': out += paraIngles ? (t.v ? 'TRUE' : 'FALSE') : (t.v ? 'VERDADEIRO' : 'FALSO'); break;
        case 'ref': out += t.txt; break;
        case 'func': {
          if (paraIngles) { const n = nomeOficial(t.v); out += n ? INGLES[n] : t.v; }
          else out += PORTUGUES[t.v] || t.v;
          break;
        }
        case 'op': out += t.v; break;
        case 'sep': out += paraIngles ? ',' : ';'; break;
        case 'ap': out += '('; break;
        case 'fp': out += ')'; break;
        case 'dp': out += ':'; break;
      }
    }
    return out;
  }

  const Motor = {
    colParaNum, numParaCol, endereco, lerEndereco, lerNumero, analisar, tokenizar,
    novoContexto, valorCelula, formatarGeral, paraTexto, ehErro, Erro, deslocarFormula, ajustarEstrutura, renomearFolhaEm, citarFolha,
    paraExcel: f => traduzir(f, true), deExcel: f => traduzir(f, false),
    FUNCOES: Object.keys(F)
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Motor;
  else raiz.Motor = Motor;
})(typeof window !== 'undefined' ? window : globalThis);
