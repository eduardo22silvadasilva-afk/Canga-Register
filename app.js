'use strict';
const $ = s => document.querySelector(s);
const ST = 'pessoas';
const CAMPOS = ['nome', 'idade', 'alcunha', 'nasc', 'mae', 'end', 'bairro', 'cidade', 'sexo', 'tat', 'regPris'];
let db, cur = null, fotos = [], hiddenAt = 0;

/* ---------- Textos LGPD ---------- */
const TERMOS_V = '2';
const LGPD = {
  inicio: 'Este app armazena dados pessoais de terceiros (incluindo fotos) SOMENTE neste aparelho, para seu uso pessoal.\n\n' +
    '• Você é o responsável pelo tratamento e pela guarda desses dados.\n' +
    '• O tratamento para fins de segurança pública segue legislação específica (LGPD, art. 4º, III), mas os princípios de necessidade, segurança e finalidade continuam valendo (art. 4º, §1º).\n' +
    '• Observe as normas da sua corporação.\n' +
    '• Não compartilhe dados com pessoas ou canais não autorizados.\n\n' +
    'LEITURA DE PRINTS\n' +
    '• O texto e a foto dos prints são lidos no próprio aparelho; nenhuma imagem é enviada para a internet.\n' +
    '• O print não é guardado: só ficam salvos os campos que você conferir e aplicar (e a foto, se você recortar).\n' +
    '• Use apenas prints obtidos de forma lícita e no exercício da função. Confira os dados antes de salvar: a leitura automática pode errar.',
  print: 'Antes de ler o print, lembre que:\n\n' +
    '• A leitura é feita só neste aparelho; nada é enviado para a internet.\n' +
    '• O print não fica salvo no app: apenas os campos que você conferir e aplicar.\n' +
    '• Use somente prints obtidos de forma lícita, no exercício da função, e confira tudo antes de salvar.',
  compartilhar: 'Você vai compartilhar dados pessoais de terceiros para fora deste aparelho.\n\n' +
    'Envie apenas a destinatários autorizados e por canal seguro. O compartilhamento indevido pode gerar responsabilização (LGPD, normas internas e legislação penal/administrativa).',
  exportar: 'O backup contém TODOS os registros e fotos e NÃO é criptografado.\n\n' +
    'Guarde-o em local seguro e não o envie a terceiros. Qualquer pessoa com o arquivo poderá ler os dados.'
};

/* ---------- Utilidades ---------- */
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const anos = d => { const n = new Date(d + 'T00:00'), h = new Date(); let a = h.getFullYear() - n.getFullYear(); if (h < new Date(h.getFullYear(), n.getMonth(), n.getDate())) a--; return a; };
const fotosDe = p => p.fotos || (p.foto ? [p.foto] : []);
const dBR = d => d ? d.split('-').reverse().join('/') : '';
function show(id) { document.querySelectorAll('.v').forEach(v => v.classList.toggle('on', v.id === id)); scrollTo(0, 0); }

function ask(tit, msg, ok = 'OK', cancel = 'Cancelar') {
  return new Promise(res => {
    const d = $('#dlg');
    $('#dTit').textContent = tit; $('#dMsg').textContent = msg;
    $('#dOk').textContent = ok; $('#dNo').textContent = cancel;
    $('#dNo').style.display = cancel ? '' : 'none';
    $('#dIn').hidden = true;
    $('#dOk').onclick = () => { d.close(); res(true); };
    $('#dNo').onclick = () => { d.close(); res(false); };
    d.oncancel = e => { e.preventDefault(); if (cancel) { d.close(); res(false); } };
    d.showModal();
  });
}

/* ---------- IndexedDB ---------- */
function openDB() {
  return new Promise((ok, er) => {
    const r = indexedDB.open('canga', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => er(r.error);
  });
}
function tx(mode, fn) {
  return new Promise((ok, er) => {
    const t = db.transaction(ST, mode), r = fn(t.objectStore(ST));
    t.oncomplete = () => ok(r && r.result); t.onerror = () => er(t.error);
  });
}
const all = () => tx('readonly', s => s.getAll());
const get = id => tx('readonly', s => s.get(id));
const put = p => tx('readwrite', s => s.put(p));
const del = id => tx('readwrite', s => s.delete(id));

/* ---------- PIN ---------- */
async function hash(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(localStorage.salt + t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function lock() {
  $('#pin').value = '';
  $('#lockMsg').textContent = localStorage.pin ? 'Digite seu PIN' : 'Crie um PIN de 4 a 8 dígitos';
  show('vLock');
}
$('#btnPin').onclick = async () => {
  const p = $('#pin').value;
  if (!/^\d{4,8}$/.test(p)) return ask('PIN', 'Use de 4 a 8 dígitos.', 'OK', '');
  if (!localStorage.pin) {
    localStorage.salt = uid();
    localStorage.pin = await hash(p);
  } else if (await hash(p) !== localStorage.pin) {
    $('#pin').value = ''; return ask('PIN', 'PIN incorreto.', 'OK', '');
  }
  render(); show('vList');
};
$('#kp').onclick = e => {
  const b = e.target.closest('button'); if (!b || b.id === 'btnPin') return;
  const p = $('#pin');
  if (b.dataset.k === 'del') p.value = p.value.slice(0, -1);
  else if (p.value.length < 8) p.value += b.textContent;
};
// Teclado físico também funciona
document.addEventListener('keydown', e => {
  if (!$('#vLock').classList.contains('on') || $('#dlg').open) return;
  if (/^\d$/.test(e.key) && $('#pin').value.length < 8) $('#pin').value += e.key;
  else if (e.key === 'Backspace') $('#pin').value = $('#pin').value.slice(0, -1);
  else if (e.key === 'Enter') $('#btnPin').click();
});
// Bloqueia ao voltar após 2 min em segundo plano (permite usar a câmera sem perder o formulário)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 120000 && !$('#vLock').classList.contains('on')) lock();
});

/* ---------- Lista ---------- */
/* ---------- Consulta ---------- */
const idadeDe = p => p.nasc ? anos(p.nasc) : (p.idade !== '' && p.idade != null ? +p.idade : null);
const ultima = p => (p.ocorrencias || []).reduce((m, o) => (o.data || '') > m ? o.data : m, '');
// todo o texto do registro, para a busca livre
const texto = p => norm([p.nome, p.alcunha, p.mae, p.end, p.bairro, p.cidade, p.tat, p.regPris,
  ...(p.ocorrencias || []).flatMap(o => [o.local, o.fato, o.obs, o.natureza])].join(' '));
function opcoes(sel, vals) {
  const v = sel.value, u = [...new Set(vals.filter(Boolean).map(x => x.trim()))].sort((a, b) => a.localeCompare(b));
  sel.innerHTML = '<option value="">Todos</option>' + u.map(x => `<option>${esc(x)}</option>`).join('');
  sel.value = u.includes(v) ? v : '';
}
async function render() {
  const todos = await all();
  opcoes($('#fBairro'), todos.map(p => p.bairro)); opcoes($('#fCidade'), todos.map(p => p.cidade));
  const termos = norm($('#q').value).split(/\s+/).filter(Boolean);
  const sx = $('#fSexo').value, iMin = $('#fIdMin').value, iMax = $('#fIdMax').value;
  const bai = $('#fBairro').value, cid = $('#fCidade').value, de = $('#fDe').value, ate = $('#fAte').value;
  const ps = todos.filter(p => {
    if (termos.length) { const t = texto(p); if (!termos.every(x => t.includes(x))) return false; }
    if (sx && p.sexo !== sx) return false;
    const id = idadeDe(p);
    if (iMin !== '' && (id == null || id < +iMin)) return false;
    if (iMax !== '' && (id == null || id > +iMax)) return false;
    if (bai && (p.bairro || '').trim() !== bai) return false;
    if (cid && (p.cidade || '').trim() !== cid) return false;
    if ((de || ate) && !(p.ocorrencias || []).some(o => o.data && (!de || o.data >= de) && (!ate || o.data <= ate))) return false;
    if ($('#fFoto').checked && !fotosDe(p).length) return false;
    return true;
  });
  const ord = $('#fOrd').value;
  ps.sort(ord === 'rec' ? (a, b) => ultima(b).localeCompare(ultima(a))
    : ord === 'qtd' ? (a, b) => (b.ocorrencias || []).length - (a.ocorrencias || []).length
    : (a, b) => a.nome.localeCompare(b.nome));
  const filtrando = termos.length || [...document.querySelectorAll('#fil input, #fil select')].some(e => e.type === 'checkbox' ? e.checked : e.value && e.id !== 'fOrd');
  $('#cnt').textContent = filtrando ? `${ps.length} de ${todos.length} registro(s) encontrados` : `${todos.length} registro(s)`;
  $('#btnFil').style.background = filtrando && !termos.length ? '#7b7e82' : '';
  $('#lista').innerHTML = ps.length ? ps.map(p => {
    const u = ultima(p), n = (p.ocorrencias || []).length;
    return `
    <div class="it" data-id="${p.id}">
      ${fotosDe(p)[0] ? `<img src="${fotosDe(p)[0]}" alt="">` : '<div class="ph"></div>'}
      <div><b>${esc(p.nome)}</b><small>${[p.alcunha, p.bairro, p.cidade].filter(Boolean).map(esc).join(' · ')}</small>
      ${u ? `<small><i>Última abordagem: ${dBR(u)}${n > 1 ? ` · ${n} no total` : ''}</i></small>` : ''}</div>
    </div>`; }).join('') : '<p>Nenhum registro encontrado.</p>';
}
$('#q').oninput = render;
$('#fil').oninput = $('#fil').onchange = render;
$('#btnFil').onclick = () => { $('#fil').hidden = !$('#fil').hidden; };
$('#btnLimpa').onclick = () => {
  document.querySelectorAll('#fil input, #fil select').forEach(e => e.type === 'checkbox' ? e.checked = false : e.value = '');
  $('#fOrd').value = 'nome'; render();
};
$('#lista').onclick = e => { const it = e.target.closest('.it'); if (it) openCard(it.dataset.id); };
$('#btnMenu').onclick = e => { e.stopPropagation(); const m = $('#menu'); m.style.display = m.style.display ? '' : 'none'; };
document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('#menu').style.display = 'none'; });
$('#btnLock').onclick = lock;
$('#btnAviso').onclick = () => ask('Aviso LGPD', LGPD.inicio, 'OK', '');

/* ---------- Formulário ---------- */
function compress(file, max = 800, lim = 200000) {
  return new Promise((ok, er) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width, h = img.height;
      if (w > max || h > max) { const r = max / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r); }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      let q = 0.8, d = c.toDataURL('image/jpeg', q);
      while (d.length * 0.75 > lim && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
      URL.revokeObjectURL(img.src); ok(d);
    };
    img.onerror = er; img.src = URL.createObjectURL(file);
  });
}
function drawThumbs() {
  $('#thumbs').innerHTML = fotos.map((f, i) => `<div><img src="${f}" alt=""><b data-i="${i}">×</b></div>`).join('');
}
$('#thumbs').onclick = e => { const i = e.target.dataset.i; if (i != null) { fotos.splice(+i, 1); drawThumbs(); } };
$('#btnCam').onclick = () => $('#fCam').click();
$('#btnGal').onclick = () => $('#fGal').click();
async function addFotos(e) {
  for (const f of e.target.files) fotos.push(await compress(f));
  e.target.value = ''; drawThumbs();
}
$('#fCam').onchange = $('#fGal').onchange = addFotos;
// Nascimento preenche a idade automaticamente
$('#frm').nasc.onchange = e => { if (e.target.value) $('#frm').idade.value = anos(e.target.value); };
function openForm(p) {
  cur = p || null; fotos = p ? [...fotosDe(p)] : [];
  const f = $('#frm'); f.reset();
  $('#fTit').textContent = p ? 'Editar cadastro' : 'Novo cadastro';
  if (p) CAMPOS.forEach(k => f[k].value = p[k] ?? '');
  f.oData.value = new Date().toLocaleDateString('sv');
  drawThumbs();
  show('vForm');
}
$('#btnNovo').onclick = () => openForm();
$('#fBack').onclick = () => $('#btnCanc').click();
$('#btnCanc').onclick = () => cur ? openCard(cur.id) : show('vList');
$('#frm').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, v = k => f[k].value.trim();
  const p = cur ? { ...cur } : { id: uid(), criado: new Date().toISOString(), ocorrencias: [] };
  CAMPOS.forEach(k => p[k] = v(k));
  p.fotos = fotos; delete p.foto; if (p.nasc) p.idade = String(anos(p.nasc)); p.atualizado = new Date().toISOString();
  // Data/Local/Anotações formam uma entrada do histórico (data sozinha não conta, pois já vem preenchida)
  if (v('oLocal') || v('oObs'))
    p.ocorrencias = [...(p.ocorrencias || []), { data: v('oData'), local: v('oLocal'), fato: v('oObs') }];
  await put(p); openCard(p.id);
};

/* ---------- Preencher com print (OCR local) ---------- */
let printFile = null, ocrTexto = '';
const ROTULOS = { nome: 'Nome', alcunha: 'Vulgo', nasc: 'Nascimento', idade: 'Idade', mae: 'Mãe', end: 'Endereço',
  bairro: 'Bairro', cidade: 'Cidade', sexo: 'Sexo', tat: 'Tatuagens', regPris: 'Nº prisional' };
$('#btnPrint').onclick = async () => {
  if (localStorage.printOk !== TERMOS_V) {
    if (!await ask('📄 Leitura de prints', LGPD.print, 'Entendi', 'Cancelar')) return;
    localStorage.printOk = TERMOS_V;
  }
  $('#fPrint').click();
};
$('#ocrNo').onclick = () => $('#ocrDlg').close();
$('#fPrint').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const d = $('#ocrDlg'); printFile = f; $('#ocrNota').checked = false; $('#btnCrop').textContent = '✂️ Recortar foto da pessoa do print';
  $('#ocrImg').src = URL.createObjectURL(f);
  $('#ocrSt').hidden = false; $('#ocrRes').hidden = true; $('#ocrOk').disabled = true;
  $('#ocrMsg').textContent = 'Carregando o leitor (na 1ª vez baixa ~5 MB e depois funciona offline)…';
  $('#ocrBar').removeAttribute('value');
  d.showModal();
  try {
    const txt = await OCR.ler(f, m => {
      if (m.status === 'recognizing text') { $('#ocrMsg').textContent = 'Lendo o texto…'; $('#ocrBar').value = m.progress; }
    });
    if (!d.open) return;
    const r = OCR.interpreta(txt);
    $('#ocrTxt').textContent = txt.trim() || '(nenhum texto encontrado)';
    const ks = Object.keys(ROTULOS).filter(k => r[k]);
    $('#ocrCampos').innerHTML = ks.length ? ks.map(k => `<div class="oc-f"><input type="checkbox" data-k="${k}" checked>
      <label>${ROTULOS[k]}</label><input data-v="${k}" value="${esc(r[k])}" ${k === 'nasc' ? 'type="date"' : ''}></div>`).join('')
      : '<p>Não encontrei campos com rótulo (ex.: "Nome:", "Mãe:"). Veja o texto lido abaixo e copie o que precisar.</p>';
    ocrTexto = r._texto || '';
    $('#ocrNota').checked = ks.length < 3 && !!ocrTexto;
    $('#ocrSt').hidden = true; $('#ocrRes').hidden = false; $('#ocrOk').disabled = false;
  } catch (err) {
    $('#ocrMsg').textContent = 'Não foi possível ler o print. Na primeira vez é preciso estar com internet.';
  }
};
$('#ocrOk').onclick = () => {
  const f = $('#frm');
  document.querySelectorAll('#ocrCampos [data-k]').forEach(c => {
    if (!c.checked) return;
    const k = c.dataset.k, v = $(`#ocrCampos [data-v="${k}"]`).value.trim();
    if (!v) return;
    if (k === 'sexo') { const r = f.querySelector(`[name=sexo][value="${v.toUpperCase()[0]}"]`); if (r) r.checked = true; }
    else f[k].value = v;
  });
  if (f.nasc.value) f.idade.value = anos(f.nasc.value);
  if ($('#ocrNota').checked && ocrTexto) f.oObs.value = (f.oObs.value ? f.oObs.value + '\n' : '') + ocrTexto;
  $('#ocrDlg').close();
};

/* ---------- Recortar a foto da pessoa a partir do print ---------- */
let cropImg = null, sel = null;
$('#btnCrop').onclick = () => {
  if (!printFile) return;
  const img = new Image();
  img.onload = () => {
    cropImg = img; sel = null; $('#cropOk').disabled = true;
    const cv = $('#cropCv'); cv.width = img.width; cv.height = img.height; drawCrop();
    $('#cropDlg').showModal();
  };
  img.src = URL.createObjectURL(printFile);
};
function drawCrop() {
  const cv = $('#cropCv'), g = cv.getContext('2d');
  g.drawImage(cropImg, 0, 0);
  if (!sel) return;
  const x = Math.min(sel.x0, sel.x1), y = Math.min(sel.y0, sel.y1), w = Math.abs(sel.x1 - sel.x0), h = Math.abs(sel.y1 - sel.y0);
  g.fillStyle = '#000a'; g.beginPath(); g.rect(0, 0, cv.width, cv.height); g.rect(x, y, w, h); g.fill('evenodd');
  g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, cv.width / 200); g.setLineDash([10, 6]); g.strokeRect(x, y, w, h);
}
const pos = e => { const cv = $('#cropCv'), r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
$('#cropCv').onpointerdown = e => { const p = pos(e); sel = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, on: true }; e.target.setPointerCapture(e.pointerId); };
$('#cropCv').onpointermove = e => { if (!sel?.on) return; const p = pos(e); sel.x1 = p.x; sel.y1 = p.y; drawCrop(); };
$('#cropCv').onpointerup = () => { if (!sel) return; sel.on = false;
  $('#cropOk').disabled = Math.abs(sel.x1 - sel.x0) < 20 || Math.abs(sel.y1 - sel.y0) < 20; };
$('#cropNo').onclick = () => $('#cropDlg').close();
$('#cropOk').onclick = () => {
  const x = Math.min(sel.x0, sel.x1), y = Math.min(sel.y0, sel.y1), w = Math.abs(sel.x1 - sel.x0), h = Math.abs(sel.y1 - sel.y0);
  const k = Math.min(1, 800 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(cropImg, x, y, w, h, 0, 0, c.width, c.height);
  let q = 0.85, d = c.toDataURL('image/jpeg', q);
  while (d.length * 0.75 > 200000 && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
  fotos.unshift(d); drawThumbs();   // vira a foto principal
  $('#cropDlg').close();
  $('#btnCrop').textContent = '✂️ Foto recortada ✓ (recortar outra)';
};

/* ---------- Card de identificação ---------- */
async function openCard(id) {
  const p = await get(id); if (!p) return show('vList');
  cur = p;
  const oc = [...(p.ocorrencias || [])].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const fs = fotosDe(p);
  const li = (r, v) => v ? `<p><label>${r}</label><br>${esc(v)}</p>` : '';
  $('#card').innerHTML = `
    ${fs[0] ? `<img id="cImg" src="${fs[0]}" alt="Foto">` : ''}
    ${fs.length > 1 ? `<div class="gal">${fs.map(f => `<img src="${f}" alt="">`).join('')}</div>` : ''}
    <h2>${esc(p.nome)}</h2>
    ${p.alcunha ? `<p>Vulgo: <b>${esc(p.alcunha)}</b></p>` : ''}
    ${li('Nascimento', dBR(p.nasc))}${li('Idade', p.nasc ? anos(p.nasc) + ' anos' : p.idade && p.idade + ' anos')}${li('Mãe', p.mae)}${li('Sexo', { M: 'Masculino', F: 'Feminino' }[p.sexo])}
    ${li('Endereço', [p.end, p.bairro, p.cidade].filter(Boolean).join(' – '))}
    ${li('Tatuagens', p.tat)}${li('Nº registro prisional', p.regPris)}
    <h2>Histórico (${oc.length})</h2>
    ${oc.map(o => `<div class="oc"><b>${dBR(o.data) || 's/ data'}</b>${o.local ? ' · ' + esc(o.local) : ''}${(o.fato || o.obs) ? '<br>' + esc(o.fato || o.obs) : ''}</div>`).join('') || '<p>Sem ocorrências.</p>'}`;
  show('vCard');
}
$('#card').onclick = e => { if (e.target.closest('.gal') && e.target.tagName === 'IMG') $('#cImg').src = e.target.src; };
$('#cVolta').onclick = () => { render(); show('vList'); };
$('#cEdit').onclick = () => openForm(cur);
$('#cDel').onclick = async () => {
  if (await ask('Excluir', `Excluir definitivamente o registro de ${cur.nome}? Não pode ser desfeito.`, 'Excluir')) {
    await del(cur.id); render(); show('vList');
  }
};
/* ---------- Relatório do cadastro (ficha em imagem + texto) ---------- */
const SEXO = { M: 'Masculino', F: 'Feminino' };
const agora = () => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const idadeTxt = p => { const i = idadeDe(p); return i != null && !isNaN(i) ? i + ' anos' : ''; };
function relOpc() {
  return { foto: $('#rFoto').checked, mais: $('#rMais').checked, end: $('#rEnd').checked, tat: $('#rTat').checked,
    reg: $('#rReg').checked, obs: $('#rObs').checked, hist: +$('#rHist').value, wa: $('#rFmt').value === 'wa' };
}
function relDados(p, o) {
  const oc = [...(p.ocorrencias || [])].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  return {
    campos: [['Nascimento', p.nasc ? `${dBR(p.nasc)} (${idadeTxt(p)})` : ''], ['Idade', !p.nasc && idadeTxt(p)], ['Mãe', p.mae],
      ['Sexo', SEXO[p.sexo]], ['Reg. prisional', o.reg && p.regPris]].filter(x => x[1]),
    longos: [['Endereço', o.end && [p.end, p.bairro, p.cidade].filter(Boolean).join(' – ')], ['Tatuagens', o.tat && p.tat]].filter(x => x[1]),
    oc: oc.slice(0, o.hist), total: oc.length
  };
}
function relTexto(p, o) {
  const d = relDados(p, o), b = s => o.wa ? `*${s}*` : s, it = s => o.wa ? `_${s}_` : s, L = '━━━━━━━━━━━━━━';
  const t = [b('🪪 FICHA DE IDENTIFICAÇÃO'), L, `${b('Nome:')} ${p.nome.toUpperCase()}`];
  if (p.alcunha) t.push(`${b('Vulgo:')} ${p.alcunha}`);
  [...d.campos, ...d.longos].forEach(([k, v]) => t.push(`${b(k + ':')} ${v}`));
  if (o.hist && d.total) {
    t.push('', b(`📋 HISTÓRICO (${d.oc.length < d.total ? `${d.oc.length} de ${d.total}` : d.total})`));
    d.oc.forEach(x => {
      t.push(`• ${dBR(x.data) || 's/ data'}${x.local ? ' – ' + x.local : ''}`);
      const f = x.fato || x.obs; if (o.obs && f) t.push('   ' + f.replace(/\s*\n\s*/g, ' '));
    });
  }
  t.push(L, it(`Gerado em ${agora()} · Canga Register`), it('⚠️ USO RESTRITO – dados pessoais protegidos (LGPD). Não repassar a terceiros.'));
  return t.join('\n');
}
const loadImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
function wrap(g, txt, w) {
  const out = [];
  String(txt).split('\n').forEach(par => {
    let ln = '';
    par.split(/\s+/).forEach(wd => {
      const t = ln ? ln + ' ' + wd : wd;
      if (g.measureText(t).width <= w || !ln) ln = t; else { out.push(ln); ln = wd; }
    });
    out.push(ln);
  });
  return out;
}
async function relImagem(p, o) {
  try { await document.fonts.load('40px Stencil'); } catch (_) {}
  const W = 1080, M = 48, d = relDados(p, o), c = document.createElement('canvas'); c.width = W; c.height = 6000;
  const g = c.getContext('2d'), ST = 'Stencil,Impact,sans-serif', SS = 'system-ui,Arial,sans-serif';
  const font = (px, f = SS, w = '') => g.font = `${w} ${px}px ${f}`;
  g.fillStyle = '#f3f2ee'; g.fillRect(0, 0, W, c.height);
  // cabeçalho
  g.fillStyle = '#1c1f22'; g.fillRect(0, 0, W, 132);
  g.strokeStyle = '#ffffff70'; g.lineWidth = 3; g.setLineDash([14, 9]); g.strokeRect(12, 12, W - 24, 108); g.setLineDash([]);
  g.fillStyle = '#fff'; font(54, ST); g.textBaseline = 'middle'; g.fillText('FICHA DE IDENTIFICAÇÃO', M, 58);
  font(24, SS); g.fillStyle = '#b9bdc1'; g.fillText('CANGA REGISTER', M, 102);
  g.textAlign = 'right'; g.fillText(agora(), W - M, 102); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  let y = 172, xR = M, yFoto = y;
  const img = o.foto && fotosDe(p)[0] ? await loadImg(fotosDe(p)[0]) : null;
  if (img) { // foto 3x4, recortada pelo centro (levemente puxada para cima, onde fica o rosto)
    const fw = 400, fh = 520, r = Math.max(fw / img.width, fh / img.height), sw = fw / r, sh = fh / r;
    const sx = (img.width - sw) / 2, sy = Math.max(0, (img.height - sh) * 0.3);
    g.drawImage(img, sx, sy, sw, sh, M, y, fw, fh);
    g.strokeStyle = '#1c1f22'; g.lineWidth = 6; g.strokeRect(M, y, fw, fh);
    xR = M + fw + 36; yFoto = y + fh;
  }
  const wR = W - M - xR;
  // nome e vulgo
  g.fillStyle = '#111'; font(52, ST);
  wrap(g, p.nome.toUpperCase(), wR).forEach(l => { y += 54; g.fillText(l, xR, y); });
  if (p.alcunha) { y += 46; font(34, SS, 'bold'); g.fillStyle = '#9a1c1c'; wrap(g, `"${p.alcunha}"`, wR).forEach((l, i) => { if (i) y += 40; g.fillText(l, xR, y); }); }
  y += 26;
  const campo = (k, v, x, w) => {
    y += 30; font(22, SS, 'bold'); g.fillStyle = '#6b6f74'; g.fillText(k.toUpperCase(), x, y);
    font(32, SS); g.fillStyle = '#111';
    wrap(g, v, w).forEach(l => { y += 40; g.fillText(l, x, y); }); y += 12;
  };
  d.campos.forEach(([k, v]) => campo(k, v, xR, wR));
  y = Math.max(y, yFoto) + 10;
  d.longos.forEach(([k, v]) => campo(k, v, M, W - 2 * M));
  // histórico
  if (o.hist && d.total) {
    y += 30; g.fillStyle = '#1c1f22'; g.fillRect(M, y, W - 2 * M, 52);
    font(30, ST); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.fillText(`HISTÓRICO  (${d.oc.length < d.total ? `${d.oc.length} de ${d.total}` : d.total})`, M + 18, y + 27);
    g.textBaseline = 'alphabetic'; y += 52;
    d.oc.forEach((x, i) => {
      y += 44; font(30, SS, 'bold'); g.fillStyle = '#111';
      const cab = `${dBR(x.data) || 's/ data'}${x.local ? '  ·  ' + x.local : ''}`;
      wrap(g, cab, W - 2 * M - 20).forEach((l, j) => { if (j) y += 38; g.fillText(l, M + 18, y); });
      const f = x.fato || x.obs;
      if (o.obs && f) { font(28, SS); g.fillStyle = '#3a3d41'; wrap(g, f, W - 2 * M - 20).forEach(l => { y += 38; g.fillText(l, M + 18, y); }); }
      y += 18; g.strokeStyle = '#c9c7c0'; g.lineWidth = 2; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke();
    });
  }
  // rodapé de restrição
  y += 40; g.fillStyle = '#8f1d1d'; g.fillRect(0, y, W, 96);
  g.fillStyle = '#fff'; font(28, ST); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('USO RESTRITO  •  DADOS PESSOAIS (LGPD)  •  NÃO REPASSAR', W / 2, y + 48);
  y += 96;
  const out = document.createElement('canvas'); out.width = W; out.height = y;
  out.getContext('2d').drawImage(c, 0, 0);
  return out;
}
const toBlob = cv => new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.88));
const nomeArq = p => 'ficha-' + norm(p.nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '.jpg';
let rel = null; // { txt, blob }
async function relAtualiza() {
  const p = cur, o = relOpc();
  rel = { txt: relTexto(p, o) };
  $('#relTxt').textContent = rel.txt;
  rel.blob = await toBlob(await relImagem(p, o));
  const u = $('#relImg').src; $('#relImg').src = URL.createObjectURL(rel.blob); if (u.startsWith('blob:')) URL.revokeObjectURL(u);
}
$('#relOp').onchange = relAtualiza;
$('#cShare').onclick = async () => {
  if (!await ask('⚠️ Aviso LGPD', LGPD.compartilhar, 'Continuar')) return;
  const n = fotosDe(cur).length;
  $('#rFoto').checked = !!n; $('#rFoto').disabled = !n; $('#rMais').checked = false;
  $('#rMaisL').style.display = n < 2 ? 'none' : ''; $('#rMaisN').textContent = n - 1;
  $('#rHist').value = (cur.ocorrencias || []).length > 3 ? '3' : '99';
  $('#relImg').removeAttribute('src');
  $('#relDlg').showModal(); relAtualiza();
};
$('#relNo').onclick = () => $('#relDlg').close();
function baixa(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
async function copia(txt) { try { await navigator.clipboard.writeText(txt); return true; } catch (_) { return false; } }
$('#relCopy').onclick = async () => ask('Texto', await copia(rel.txt) ? 'Texto copiado. Cole na conversa do app que preferir.' : 'Não foi possível copiar. Abra "Ver texto" e copie manualmente.', 'OK', '');
$('#relSave').onclick = () => baixa(rel.blob, nomeArq(cur));
$('#relSend').onclick = async () => {
  if (!rel?.blob) return;
  const files = [new File([rel.blob], nomeArq(cur), { type: 'image/jpeg' })];
  if (relOpc().mais) for (const [i, f] of fotosDe(cur).slice(1).entries())
    files.push(new File([await (await fetch(f)).blob()], `foto-${i + 2}.jpg`, { type: 'image/jpeg' }));
  try {
    if (navigator.canShare?.({ files })) await navigator.share({ files, title: cur.nome, text: rel.txt });
    else if (navigator.share) { await navigator.share({ title: cur.nome, text: rel.txt }); }
    else { files.forEach(f => baixa(f, f.name)); const ok = await copia(rel.txt);
      ask('Relatório', `A ficha foi salva em Downloads${ok ? ' e o texto foi copiado' : ''}. Envie pelo app que preferir.`, 'OK', ''); }
  } catch (_) { /* cancelado pelo usuário */ }
};

/* ---------- Backup, compartilhamento e soma de registros ---------- */
function askSenha(tit, msg, ok) {
  return new Promise(res => {
    const d = $('#dlg'), i = $('#dIn');
    $('#dTit').textContent = tit; $('#dMsg').textContent = msg;
    $('#dOk').textContent = ok; $('#dNo').textContent = 'Cancelar'; $('#dNo').style.display = '';
    i.value = ''; i.hidden = false; i.placeholder = 'Senha';
    $('#dOk').onclick = () => { d.close(); res(i.value); };
    $('#dNo').onclick = () => { d.close(); res(null); };
    d.oncancel = e => { e.preventDefault(); d.close(); res(null); };
    d.showModal(); i.focus();
  });
}
const b64 = u => btoa(String.fromCharCode(...u)), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function chave(senha, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
// Gera o arquivo com toda a base; com senha, o conteúdo vai criptografado (AES-256-GCM).
async function gerarArquivo(senha) {
  const dados = JSON.stringify(await all());
  if (!senha) return { app: 'canga', v: 2, data: JSON.parse(dados) };
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const cif = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chave(senha, salt), new TextEncoder().encode(dados));
  return { app: 'canga', v: 2, enc: { salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(cif)) } };
}
function baixar(blob, nome) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const hoje = () => new Date().toLocaleDateString('sv');

$('#btnShareAll').onclick = async () => {
  const n = (await all()).length;
  if (!n) return ask('Compartilhar', 'Não há registros para compartilhar.', 'OK', '');
  if (!await ask('⚠️ Aviso LGPD', `Você vai enviar TODOS os ${n} registro(s), com fotos, para outra pessoa.\n\n` + LGPD.compartilhar, 'Continuar')) return;
  const senha = await askSenha('🔒 Proteger com senha', 'Recomendado: crie uma senha para o arquivo e passe ao colega por outro canal (pessoalmente ou ligação).\nDeixe em branco para enviar sem senha.', 'Gerar arquivo');
  if (senha === null) return;
  const blob = new Blob([JSON.stringify(await gerarArquivo(senha))], { type: 'application/json' });
  const nome = `canga-registros-${hoje()}${senha ? '-protegido' : ''}.json`;
  const file = new File([blob], nome, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Canga Register', text: `${n} registro(s) do Canga Register. Importe em ☰ > Importar / somar registros.` }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  baixar(blob, nome);
  ask('Compartilhar', 'O arquivo foi salvo em Downloads. Envie pelo app que preferir (WhatsApp, e-mail...).', 'OK', '');
};

$('#btnExp').onclick = async () => {
  if (!await ask('⚠️ Aviso LGPD', LGPD.exportar, 'Exportar mesmo assim')) return;
  baixar(new Blob([JSON.stringify(await gerarArquivo(''))], { type: 'application/json' }), `canga-backup-${hoje()}.json`);
};

// Soma dois registros da mesma pessoa sem perder nada: campos vazios são completados,
// histórico e fotos são unidos (sem repetir).
function somar(a, b) {
  const p = { ...a };
  for (const k of CAMPOS) if (!p[k] && b[k]) p[k] = b[k];
  const chaveOc = o => [o.data, o.local, o.fato || o.obs].join('|');
  const oc = new Map([...(a.ocorrencias || []), ...(b.ocorrencias || [])].map(o => [chaveOc(o), o]));
  p.ocorrencias = [...oc.values()];
  p.fotos = [...new Set([...fotosDe(a), ...fotosDe(b)])]; delete p.foto;
  p.atualizado = new Date().toISOString();
  return p;
}
const mesmaPessoa = (a, b) => norm(a.nome) === norm(b.nome) && (
  (a.nasc && a.nasc === b.nasc) || (a.mae && norm(a.mae) === norm(b.mae)) || (!a.nasc && !b.nasc && !a.mae && !b.mae && norm(a.alcunha) === norm(b.alcunha)));

$('#btnImp').onclick = () => $('#fImp').click();
$('#fImp').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let lista;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'canga') throw 0;
    if (j.enc) {
      const senha = await askSenha('🔒 Arquivo protegido', 'Digite a senha que o colega combinou com você.', 'Abrir');
      if (senha === null) return;
      try {
        const txt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.enc.iv) }, await chave(senha, unb64(j.enc.salt)), unb64(j.enc.data));
        lista = JSON.parse(new TextDecoder().decode(txt));
      } catch (_) { return ask('Importar', 'Senha incorreta.', 'OK', ''); }
    } else lista = j.data;
    if (!Array.isArray(lista)) throw 0;
  } catch (_) { return ask('Importar', 'Arquivo inválido.', 'OK', ''); }
  lista = lista.filter(p => p && p.id && p.nome);
  const meus = await all();
  let novos = 0, somados = 0;
  const plano = new Map();
  for (const p of lista) {
    const i = meus.findIndex(m => m.id === p.id || mesmaPessoa(m, p));
    if (i >= 0) { if (!plano.has(meus[i].id) && !meus[i]._novo) somados++; meus[i] = somar(meus[i], p); plano.set(meus[i].id, meus[i]); }
    else { novos++; const q = { ...p, _novo: 1 }; meus.push(q); plano.set(q.id, q); }
  }
  if (!await ask('📥 Somar registros', `O arquivo tem ${lista.length} registro(s):\n\n• ${novos} pessoa(s) nova(s) serão adicionadas\n• ${somados} já existem aqui e serão completadas (histórico e fotos somados)\n\nNenhum registro seu será apagado.`, 'Importar')) return;
  for (const p of plano.values()) { delete p._novo; await put(p); }
  render(); ask('Importar', `Pronto: ${novos} adicionado(s) e ${somados} completado(s).`, 'OK', '');
};

/* ---------- Instalação (PWA) ---------- */
let instEvt = null;
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
const android = /android/i.test(navigator.userAgent);
if (!instalado()) { $('#inst').hidden = false; $('#btnInst2').hidden = false; }
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEvt = e; });
const PASSOS = ios
  ? ['Use o <b>Safari</b>. Se abriu pelo WhatsApp, toque em <b>⋯</b> › <b>Abrir no Safari</b>.',
     'Toque em <b>Compartilhar ⬆️</b>, na barra de baixo.',
     'Toque em <b>Adicionar à Tela de Início</b>.',
     'Toque em <b>Adicionar</b>. Pronto: abra pelo ícone <b>CANGA</b>.']
  : android
  ? ['Use o <b>Chrome</b>. Se abriu pelo WhatsApp, toque em <b>⋮</b> › <b>Abrir no Chrome</b>.',
     'Toque em <b>⋮</b>, no canto de cima.',
     'Toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).',
     'Toque em <b>Instalar</b>. Pronto: abra pelo ícone <b>CANGA</b>.']
  : ['No computador: clique em <b>Instalar</b> na barra de endereço (ou ⋮ › <b>Instalar Canga Register</b>).',
     'Para o celular: abra este link no <b>Chrome</b> (Android) ou no <b>Safari</b> (iPhone).'];
const mostraPassos = () => { $('#instPassos').innerHTML = PASSOS.map(p => `<li>${p}</li>`).join(''); };
async function instalar() {
  if (instEvt) {
    instEvt.prompt(); const r = await instEvt.userChoice; instEvt = null;
    if (r.outcome === 'accepted') { $('#inst').hidden = true; $('#btnInst2').hidden = true; $('#btnInstGo').textContent = '✅ Instalado! Abra pelo ícone na tela inicial'; }
    return;
  }
  if ($('#vInst').classList.contains('on')) return mostraPassos();
  ask('📲 Instalar app', PASSOS.map((p, i) => `${i + 1}. ${p.replace(/<[^>]+>/g, '')}`).join('\n'), 'OK', '');
}
$('#btnInstGo').onclick = instalar;
// Tela de instalação: aparece ao abrir pelo navegador até o app ser instalado
// (ou até o usuário escolher continuar no navegador).
function telaInstalar() {
  return new Promise(res => {
    if (instalado() || localStorage.instSkip) return res();
    if (ios) { $('#btnInstGo').hidden = true; mostraPassos(); }
    show('vInst');
    $('#btnInstSkip').onclick = () => { localStorage.instSkip = '1'; res(); };
  });
}
$('#btnInst').onclick = $('#btnInst2').onclick = instalar;
window.addEventListener('appinstalled', () => { $('#inst').hidden = true; $('#btnInst2').hidden = true; });

/* ---------- Início ---------- */
(async () => {
  db = await openDB();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  await telaInstalar();
  // TERMOS_V sobe quando os termos mudam: quem aceitou uma versão anterior lê e aceita de novo.
  if (localStorage.lgpdV !== TERMOS_V) {
    await ask(localStorage.lgpdOk ? 'Termos de uso atualizados' : 'Termos de uso (LGPD)', LGPD.inicio, 'Li e concordo', '');
    localStorage.lgpdOk = new Date().toISOString(); localStorage.lgpdV = TERMOS_V;
  }
  lock();
})();
