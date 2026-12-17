'use strict';
/* Leitura de prints (OCR) 100% no aparelho: nenhuma imagem é enviada para a internet.
   O motor (pasta ocr/) só é carregado quando o botão "Ler print" é usado. */
const OCR = (() => {
  let worker = null;
  const base = new URL('ocr/', location.href).href;

  function loadScript(src) {
    return new Promise((ok, er) => {
      if (window.Tesseract) return ok();
      const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = er;
      document.head.appendChild(s);
    });
  }

  async function getWorker(onProg) {
    if (worker) return worker;
    await loadScript(base + 'tesseract.min.js');
    worker = await Tesseract.createWorker('por', 1, {
      workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: true,
      logger: m => onProg && onProg(m)
    });
    return worker;
  }

  // Prints pequenos são ampliados e passados para tons de cinza: melhora bastante a leitura.
  function prepara(file) {
    return new Promise((ok, er) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(3, Math.max(1, 1600 / img.width));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.3)';
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src); ok(c);
      };
      img.onerror = er; img.src = URL.createObjectURL(file);
    });
  }

  async function ler(file, onProg) {
    const w = await getWorker(onProg);
    const { data } = await w.recognize(await prepara(file));
    return data.text || '';
  }

  /* ---------- Interpretação do texto ---------- */
  const sa = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Ordem importa: rótulos mais específicos primeiro ("nome da mãe" antes de "nome").
  const ROT = [
    ['mae', 'nome da mae|nome mae|mae|genitora'],
    ['pai', 'nome do pai|pai|genitor'],
    ['_x', 'nome social'],
    ['alcunha', 'vulgo|alcunha|apelido|codinome'],
    ['nasc', 'data de nascimento|data nascimento|dt\\.? ?nasc\\.?|nascimento|nascido em|d\\.? ?n\\.?'],
    ['idade', 'idade'],
    ['sexo', 'sexo|genero'],
    ['regPris', 'n[o°º]?\\.? ?(?:de )?registro prisional|registro prisional|reg\\.? prisional|prontuario|infopen|seeu|rji|matricula'],
    ['tat', 'tatuage(?:m|ns)|sinais particulares|sinais'],
    ['end', 'endereco residencial|endereco|logradouro|residencia|rua'],
    ['bairro', 'bairro'],
    ['cidade', 'cidade/uf|cidade|municipio|naturalidade'],
    ['_x', 'uf|cep|cpf|rg|telefone|celular|cor|raca|olhos|cabelos?|altura|estado civil|profissao|escolaridade|nacionalidade|situacao|observac(?:ao|oes)|documento|orgao expedidor|data|hora'],
    ['nome', 'nome completo|nome civil|nome do (?:individuo|abordado|preso|envolvido)|nome']
  ];
  const SOLO = new RegExp('^\\s*(' + ROT.map(r => r[1]).join('|') + ')\\s*:?\\s*$', 'i');
  const ALL = new RegExp('(^|[\\s|;,])(' + ROT.map(r => r[1]).join('|') + ')\\s*[:\\-–]', 'gi');

  const data = v => { const m = v.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/); if (!m) return '';
    let [, d, mo, y] = m; if (y.length === 2) y = (+y > 30 ? '19' : '20') + y;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`; };
  const limpa = v => v.replace(/\s{2,}/g, ' ').replace(/^[\s:.\-–|]+|[\s:.\-–|]+$/g, '').trim();
  const titulo = v => v.toLowerCase().replace(/(^|\s)(\S)/g, (a, s, c) => s + c.toUpperCase())
    .replace(/\s(Da|De|Do|Das|Dos|E)\s/g, m => m.toLowerCase());

  // Remove ruído típico de prints de celular/WhatsApp: horários, "Encaminhada", datas, barra de status.
  function limpaChat(txt) {
    return txt.split(/\r?\n/).map(l => l
      .replace(/\b\d{1,2}:\d{2}\b\s*[✓✔vV/]*\s*$/g, '')          // horário no fim da linha
      .replace(/^[\s>»→↪©@®]*encaminhad[ao]s?\b/i, '')
      .trim())
      .filter(l => !(/encaminhad/i.test(l) && l.length < 25))
      .filter(l => l && !/^(\d{1,2}:\d{2}.*|hoje|ontem|mensagem|digite uma mensagem|\d{1,2} de [a-zç]+ de \d{4}|[\W\d_]{1,6})$/i.test(sa(l)))
      .join('\n');
  }

  function interpreta(txt) {
    const linhas = txt.split(/\r?\n/).map(l => l.replace(/[|_]{2,}/g, ' ').trim()).filter(Boolean);
    const out = {};
    linhas.forEach((ln, i) => {
      const plano = sa(ln);
      const so = plano.match(SOLO);
      if (so) { // rótulo sozinho (sem ":"), valor na linha seguinte
        const campo = ROT.find(r => new RegExp('^(?:' + r[1] + ')$', 'i').test(so[1].toLowerCase()))?.[0];
        const nx = linhas[i + 1];
        if (campo && campo[0] !== '_' && !out[campo] && nx && !sa(nx).match(SOLO) && !sa(nx).match(ALL))
          linhas[i + 1] = so[1] + ': ' + nx; // reaproveita a regra normal na próxima linha
        return;
      }
      const hits = [...plano.matchAll(ALL)];
      hits.forEach((h, j) => {
        const rot = h[2].toLowerCase();
        const campo = ROT.find(r => new RegExp('^(?:' + r[1] + ')$', 'i').test(rot))?.[0];
        if (!campo || campo[0] === '_' || out[campo]) return;
        const ini = h.index + h[0].length, fim = j + 1 < hits.length ? hits[j + 1].index : ln.length;
        let v = limpa(ln.slice(ini, fim));
        // rótulo sozinho na linha: o valor está na linha de baixo
        if (!v && linhas[i + 1] && !sa(linhas[i + 1]).match(ALL)) v = limpa(linhas[i + 1]);
        if (!v) return;
        if (rot === 'rua') v = 'Rua ' + v;
        if (campo === 'nasc') v = data(v);
        else if (campo === 'idade') v = (v.match(/\d{1,3}/) || [''])[0];
        else if (campo === 'sexo') v = /^\s*f/i.test(sa(v)) ? 'F' : /^\s*m/i.test(sa(v)) ? 'M' : '';
        else if (campo === 'regPris') v = (v.match(/[\d.\-\/]{3,}/) || [v])[0];
        else if (campo === 'cidade') v = titulo(v.split(/\s*[\/\-]\s*[A-Z]{2}\b/)[0]);
        else if (['nome', 'mae', 'pai', 'alcunha', 'bairro'].includes(campo) && v === v.toUpperCase()) v = titulo(v);
        if (v) out[campo] = v;
      });
    });
    delete out.pai;
    // Texto livre (prints de conversa): "Fulano, vulgo 'X'", "conhecido como X"
    const limpo = limpaChat(txt);
    const mv = limpo.match(/(?:vulgo|vulg\.|conhecid[oa] como|apelidad[oa] de|alcunha)\s*[:\-]?\s*(?:["'“”‘’`]([^"'“”‘’`\n]{1,30})["'“”‘’`]|([^\s.,;!?\n]+(?:\s+[^\s.,;!?\n]+)?))/i);
    if (mv) {
      if (!out.alcunha) { const v = limpa(mv[1] || mv[2]); out.alcunha = v === v.toLowerCase() || v === v.toUpperCase() ? titulo(v) : v; }
      if (!out.nome) {
        const antes = limpo.slice(0, mv.index).split('\n').pop();
        const mn = antes.match(/([A-ZÀ-Ý][a-zà-ÿ]+(?:\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ý][a-zà-ÿ]+)*)\s*[,(\-–]?\s*$/);
        if (mn) out.nome = mn[1];
      }
    }
    out._texto = limpo;
    return out;
  }

  return { ler, interpreta };
})();
