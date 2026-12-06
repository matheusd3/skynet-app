/* Skynet TV: abertura, login, inicio, conta e favoritos. */
'use strict';

var Screens = {};

function makeScreen(name) {
  var d = el('div', 'screen');
  d.id = 'scr-' + name;
  $('screens').appendChild(d);
  return d;
}

function header(t) { $('header').textContent = t || ''; }

/* ---------- Abertura: so a logo e a bolinha enquanto entra com a conta salva ---------- */
Screens.splash = {
  init: function () {
    this.el = makeScreen('splash');
    var l = el('img', 'logo'); l.src = 'img/logo.png';
    this.el.appendChild(l);
    this.el.appendChild(el('div', 'spin'));
    this.msg = el('div'); this.msg.id = 'splashMsg';
    this.el.appendChild(this.msg);
  },
  enter: function (p) { header(''); this.msg.textContent = (p && p.msg) || 'Entrando...'; }
};

/* ---------- Login ---------- */
Screens.login = {
  init: function () {
    var self = this;
    this.el = makeScreen('login');
    var box = el('div', 'box');
    box.appendChild(el('h2', null, 'Entre com os dados da sua conta (Xtream Codes)'));
    function field(id, label, type, next) {
      var f = el('div', 'field');
      f.appendChild(el('label', null, label));
      var i = el('input'); i.id = id; i.type = type; i.setAttribute('autocomplete', 'off'); i.setAttribute('data-next', next);
      i.className = 'fx';
      f.appendChild(i);
      box.appendChild(f);
      return i;
    }
    this.server = field('lgServer', 'Servidor', 'text', 'lgUser');
    this.user = field('lgUser', 'Usuário', 'text', 'lgPass');
    this.pass = field('lgPass', 'Senha', 'password', 'lgGo');
    this.msg = el('div'); this.msg.id = 'loginMsg';
    box.appendChild(this.msg);
    var go = Ui.btn('ENTRAR', function () { self.submit(); });
    go.id = 'lgGo';
    box.appendChild(go);
    this.el.appendChild(box);
    var logo = el('img', 'logo'); logo.src = 'img/logo.png';
    this.el.appendChild(logo);
    this.el.appendChild(el('div', 'tip', 'Dica: o servidor fica assim  http://endereco.com:8080   ·   Para escrever, leve o ponteiro até o campo e aperte OK.'));
  },
  enter: function (p) {
    header('Entrar');
    var c = Account.load() || {};
    this.server.value = c.server || 'http://redesk.site';
    this.user.value = c.user || '';
    this.pass.value = '';
    this.msg.textContent = (p && p.msg) || '';
  },
  submit: function () {
    var self = this;
    var c = { server: normalizeServer(this.server.value), user: this.user.value.trim(), pass: this.pass.value };
    if (!c.server || !c.user || !c.pass) { this.msg.textContent = 'Preencha servidor, usuário e senha.'; return; }
    this.server.value = c.server;
    this.msg.textContent = 'Entrando...';
    Api.creds = c;
    Api.login().then(function () {
      Account.save(c);
      App.reset('home');
    }).catch(function (e) {
      dbg('login falhou: ' + e.message);
      self.msg.textContent = e.message;
    });
  },
  onBack: function () { return true; }
};

/* ---------- Inicio ---------- */
Screens.home = {
  init: function () {
    var self = this;
    this.el = makeScreen('home');
    var blocks = el('div'); blocks.id = 'homeBlocks';
    function block(label, sub, cls, x, y, fn) {
      var b = el('div', 'fx blk ' + cls, label);
      if (sub) b.appendChild(el('span', 'ic', sub));
      b.style.left = x + 'px'; if (y != null) b.style.top = y + 'px';
      b.addEventListener('click', fn);
      blocks.appendChild(b);
    }
    block('TV AO VIVO', 'canais e prévia', 'big', 0, 0, function () { App.go('live'); });
    block('FILMES', 'por categoria', 'big', 410, 0, function () { App.go('browse', { kind: 'vod' }); });
    block('SÉRIES', 'temporadas e episódios', 'big', 820, 0, function () { App.go('browse', { kind: 'series' }); });
    block('FAVORITOS', null, 'sm', 0, null, function () { App.go('favs'); });
    block('CONTA', null, 'sm', 410, null, function () { App.go('account'); });
    block('SAIR', null, 'sm', 820, null, function () { self.logout(); });
    var sm = blocks.querySelectorAll('.sm');
    for (var i = 0; i < sm.length; i++) sm[i].style.width = '380px';
    this.el.appendChild(blocks);
    this.cont = el('div'); this.cont.id = 'homeCont';
    this.el.appendChild(this.cont);
    this.cpg = 0;
  },
  enter: function () {
    header(Api.account && Api.account.exp ? 'Conta vence em ' + ddmmyyyy(Api.account.exp) : '');
    Player.stop();
    this.renderCont();
  },
  renderCont: function () {
    var self = this, rows = Progress.continueList(10);
    clear(this.cont);
    if (!rows.length) return;
    this.cont.appendChild(el('h3', null, 'Continuar assistindo'));
    var strip = el('div', 'strip'), per = 5;
    var pages = Math.ceil(rows.length / per);
    if (this.cpg >= pages) this.cpg = 0;
    var prev = el('div', 'fx pager', '◀');
    if (this.cpg === 0) prev.style.visibility = 'hidden';
    prev.addEventListener('click', function () { self.cpg--; self.renderCont(); });
    strip.appendChild(prev);
    rows.slice(this.cpg * per, this.cpg * per + per).forEach(function (r) {
      var c = el('div', 'fx card');
      c.appendChild(Ui.img(r.item.icon));
      c.appendChild(el('div', 't', r.item.name));
      c.appendChild(el('div', 's', r.sub));
      if (r.ratio > 0) { c.appendChild(el('div', 'barbg')); var b = el('div', 'bar'); b.style.width = Math.round(r.ratio * 100) + '%'; c.appendChild(b); }
      c.addEventListener('click', function () { Continue.open(r); });
      strip.appendChild(c);
    });
    var next = el('div', 'fx pager', '▶');
    if (this.cpg >= pages - 1) next.style.visibility = 'hidden';
    next.addEventListener('click', function () { self.cpg++; self.renderCont(); });
    strip.appendChild(next);
    this.cont.appendChild(strip);
  },
  logout: function () {
    Modal.ask('Sair da conta nesta TV? Vai precisar digitar usuário e senha de novo.', [{ label: 'SAIR', value: 'y' }, { label: 'CANCELAR', value: null }]).then(function (v) {
      if (v !== 'y') return;
      var c = Account.load();
      if (c) Account.save({ server: c.server, user: c.user, pass: '' });
      Api.creds = null;
      App.reset('login');
    });
  },
  onBack: function () { return true; }
};

/* Clique na faixa "Continuar assistindo" */
var Continue = {
  open: function (r) {
    if (!r.series) {
      var e = Progress.get(r.item);
      askResume(r.item, e).then(function (start) { if (start != null) App.go('player', { item: r.item, start: start }); });
      return;
    }
    var se = Progress.seriesEntry(r.item.id);
    if (!se) { App.go('series', { series: r.item }); return; }
    Ui.toast('Abrindo ' + r.item.name + '...', 2000);
    Api.seriesInfo(r.item).then(function (info) {
      var eps = info.episodes, le = Progress.get(se.last), target = se.last;
      if (!(le && Progress.inProgress(le)) && se.next) target = se.next;
      var idx = -1;
      for (var i = 0; i < eps.length; i++) if (eps[i].id === target.id) { idx = i; break; }
      if (idx < 0) { App.go('series', { series: r.item }); return; }
      playEpisode(r.item, eps, idx);
    }).catch(function (e) { Ui.toast(e.message); });
  }
};

/* Pergunta Continuar / Do inicio. Promise -> segundos de inicio, ou null se desistiu */
function askResume(item, entry) {
  if (!entry || !Progress.inProgress(entry)) return Promise.resolve(0);
  return Modal.ask(item.name, [
    { label: 'CONTINUAR DE ' + fmtTime(entry.p), value: 'c' },
    { label: 'DO INÍCIO', value: 'i' }
  ]).then(function (v) {
    if (v === 'c') return entry.p;
    if (v === 'i') { Progress.reset(item); return 0; }
    return null;
  });
}

/* Toca o episodio idx da lista (com pergunta se parou no meio) */
function playEpisode(series, eps, idx) {
  var ep = eps[idx];
  askResume(ep, Progress.get(ep)).then(function (start) {
    if (start == null) return;
    Progress.onStartEpisode(series, ep, eps[idx + 1] || null);
    App.go('player', { item: ep, start: start, series: series, eps: eps, idx: idx });
  });
}

/* ---------- Conta ---------- */
Screens.account = {
  init: function () {
    var self = this;
    this.el = makeScreen('account');
    this.info = el('div'); this.info.id = 'accInfo';
    this.el.appendChild(this.info);
    var b = el('div'); b.id = 'accBtns';
    b.appendChild(Ui.btn('VOLTAR', function () { App.back(); }));
    b.appendChild(Ui.btn('SAIR DA CONTA', function () { Screens.home.logout(); }));
    b.appendChild(Ui.btn('RECARREGAR APP', function () { location.reload(); }));
    this.el.appendChild(b);
  },
  enter: function () {
    header('Conta');
    var a = Api.account || {}, c = Api.creds || {};
    clear(this.info);
    var self = this;
    [['Usuário', c.user], ['Servidor', c.server], ['Situação', a.status === 'Active' ? 'Ativa' : a.status],
     ['Vencimento', ddmmyyyy(a.exp)], ['Conexões', (a.active || '0') + ' em uso de ' + (a.max || '?')],
     ['Favoritos', Favs.list.length + ''], ['Versão do Skynet TV', VERSION]].forEach(function (r) {
      var d = el('div'); d.appendChild(el('b', null, r[0])); d.appendChild(document.createTextNode(str(r[1])));
      self.info.appendChild(d);
    });
  }
};

/* ---------- Favoritos ---------- */
Screens.favs = {
  init: function () {
    var self = this;
    this.el = makeScreen('favs');
    var tools = el('div', 'tools');
    tools.appendChild(el('div', 'title', 'Favoritos'));
    this.tabs = {};
    [['live', 'CANAIS'], ['vod', 'FILMES'], ['series', 'SÉRIES']].forEach(function (t) {
      var b = Ui.btn(t[1], function () { self.show(t[0]); });
      self.tabs[t[0]] = b;
      tools.appendChild(b);
    });
    this.el.appendChild(tools);
    this.empty = el('div', 'empty hidden', 'Nada aqui ainda. Para favoritar, use o botão FAVORITAR ou a tecla vermelha.');
    this.empty.style.left = '40px'; this.empty.style.top = '120px';
    this.el.appendChild(this.empty);
    this.list = new Paged({ parent: this.el, x: 40, y: 84, w: 1200, h: 520, cols: 6, cellW: 186, cellH: 205,
      render: function (it, e) { var i = Ui.img(it.icon); i.style.height = '152px'; e.appendChild(i); e.appendChild(el('div', 't', it.name)); },
      onClick: function (it, idx) { self.open(it, idx); } });
    this.kind = 'live';
  },
  enter: function (p, back) { header('Favoritos'); Player.stop(); this.show(back ? this.kind : 'live', back); },
  show: function (kind, keep) {
    this.kind = kind;
    for (var k in this.tabs) this.tabs[k].style.outline = k === kind ? '3px solid #E0102A' : '';
    var items = Favs.of(kind);
    this.list.setItems(items, keep);
    this.empty.classList.toggle('hidden', items.length > 0);
  },
  open: function (it, idx) {
    if (it.kind === 'live') App.go('livefull', { list: Favs.of('live'), idx: idx, title: 'Favoritos' });
    else if (it.kind === 'vod') App.go('movie', { movie: it });
    else App.go('series', { series: it });
  },
  onKey: function (a) {
    if (a === 'pgup' || a === 'pgdn') { this.list.page(a === 'pgdn' ? 1 : -1); return true; }
    return false;
  }
};
