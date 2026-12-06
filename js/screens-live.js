/* Skynet TV: ao vivo (categorias, canais, previa) e tela cheia do ao vivo. */
'use strict';

var Cache = { cats: {}, items: {}, all: {} };

function loadCats(kind) {
  if (Cache.cats[kind]) return Promise.resolve(Cache.cats[kind]);
  return Api.categories(kind).then(function (c) { Cache.cats[kind] = c; return c; });
}

/* Guarda poucas categorias abertas (memoria da TV) */
function loadItems(kind, catId) {
  var k = kind + ':' + catId;
  if (Cache.items[k]) return Promise.resolve(Cache.items[k]);
  return Api.items(kind, catId).then(function (list) {
    var keys = Object.keys(Cache.items);
    if (keys.length >= 6) delete Cache.items[keys[0]];
    Cache.items[k] = list;
    return list;
  });
}

/* Busca em todas as categorias (baixa a lista completa uma vez por abertura do app) */
function searchAll(kind, term) {
  var f = fold(term).trim();
  var p = Cache.all[kind] ? Promise.resolve(Cache.all[kind]) : Api.items(kind, '').then(function (list) {
    Cache.all[kind] = list; return list;
  });
  return p.then(function (list) {
    var out = [];
    for (var i = 0; i < list.length && out.length < 300; i++) if (fold(list[i].name).indexOf(f) >= 0) out.push(list[i]);
    return out;
  }).catch(function (e) {
    throw new Error('Não consegui buscar (' + e.message + '). A lista pode ser grande demais para a TV.');
  });
}

/* Barra de busca reaproveitada nas telas de lista */
function searchBar(parent, placeholder, onSearch) {
  var inp = el('input', 'fx');
  inp.type = 'text'; inp.placeholder = placeholder;
  inp.style.cssText = 'width:300px;height:54px;font-size:20px;padding:0 12px;vertical-align:top;border-radius:6px;border:3px solid #2A3452;margin-right:10px;';
  inp.id = 'srch' + Math.floor(Math.random() * 1e6);
  var b = Ui.btn('BUSCAR', function () { if (inp.value.trim().length >= 2) onSearch(inp.value.trim()); else Ui.toast('Digite pelo menos 2 letras.'); });
  b.id = inp.id + 'go';
  inp.setAttribute('data-next', b.id);
  parent.appendChild(inp); parent.appendChild(b);
  return inp;
}

Screens.live = {
  init: function () {
    var self = this;
    this.el = makeScreen('live');
    var tools = el('div', 'tools');
    tools.appendChild(el('div', 'title', 'TV ao vivo'));
    searchBar(tools, 'Nome do canal', function (t) { self.search(t); });
    this.el.appendChild(tools);
    this.cats = new Paged({ parent: this.el, x: 40, y: 84, w: 300, h: 520, rowH: 50,
      keyOf: function (c) { return c.id; },
      render: function (c, e) { e.textContent = c.name; },
      onClick: function (c) { self.openCat(c); } });
    this.chans = new Paged({ parent: this.el, x: 360, y: 84, w: 440, h: 520, rowH: 50,
      keyOf: function (c) { return c.id; },
      render: function (c, e, idx) {
        e.appendChild(el('span', 'num', c.num || String(idx + 1)));
        if (Favs.has(c)) e.appendChild(el('span', 'tag', '★'));
        e.appendChild(document.createTextNode(c.name));
      },
      onClick: function (c, idx) { self.pick(c, idx); } });
    var panel = el('div'); panel.id = 'livePanel';
    this.box = el('div', 'fx'); this.box.id = 'livePrevBox';
    this.box.addEventListener('click', function () { if (self.cur) self.full(); });
    panel.appendChild(this.box);
    this.name = el('div'); this.name.id = 'liveName';
    this.epgEl = el('div'); this.epgEl.id = 'liveEpg';
    panel.appendChild(this.name); panel.appendChild(this.epgEl);
    var btns = el('div', 'btns');
    btns.appendChild(Ui.btn('TELA CHEIA', function () { if (self.cur) self.full(); }));
    this.favBtn = Ui.btn('FAVORITAR', function () { self.fav(); });
    btns.appendChild(this.favBtn);
    panel.appendChild(btns);
    this.el.appendChild(panel);
    this.msg = el('div', 'empty hidden'); this.msg.style.left = '380px'; this.msg.style.top = '160px'; this.msg.style.width = '420px';
    this.el.appendChild(this.msg);
    this.cur = null; this.list = []; this.listTitle = '';
  },

  enter: function (p, back) {
    var self = this;
    header('TV ao vivo');
    if (back) {
      // voltou da tela cheia: o mesmo video volta para a previa, sem recarregar
      Player.setFull(false);
      Player.place(this.box);
      this.chans.render();
      return;
    }
    Player.stop();
    Player.place(this.box);
    this.cur = null; this.name.textContent = 'Escolha um canal'; clear(this.epgEl);
    this.setMsg('Carregando categorias...');
    loadCats('live').then(function (cats) {
      self.cats.setItems(cats);
      self.setMsg(cats.length ? '' : 'Nenhuma categoria.');
      if (cats.length) self.openCat(cats[0]);
    }).catch(function (e) { self.setMsg(e.message); });
  },

  leave: function (next) {
    if (next !== 'livefull') Player.stop();
  },

  setMsg: function (t) { this.msg.textContent = t; this.msg.classList.toggle('hidden', !t); },

  openCat: function (c) {
    var self = this;
    this.cats.setSel(c.id);
    this.chans.setItems([]);
    this.setMsg('Carregando canais...');
    loadItems('live', c.id).then(function (list) {
      self.list = list; self.listTitle = c.name;
      self.chans.setItems(list);
      self.setMsg(list.length ? '' : 'Nenhum canal nesta categoria.');
    }).catch(function (e) { self.setMsg(e.message); });
  },

  search: function (t) {
    var self = this;
    this.cats.setSel(null);
    this.chans.setItems([]);
    this.setMsg('Buscando "' + t + '" em todas as categorias...');
    searchAll('live', t).then(function (list) {
      self.list = list; self.listTitle = 'Busca: ' + t;
      self.chans.setItems(list);
      self.setMsg(list.length ? '' : 'Nenhum canal com "' + t + '".');
    }).catch(function (e) { self.setMsg(e.message); });
  },

  pick: function (c, idx) {
    if (this.cur && this.cur.id === c.id) { this.full(); return; }
    this.cur = c; this.curIdx = idx;
    this.chans.setSel(c.id);
    this.name.textContent = (c.num ? c.num + '  ' : '') + c.name;
    this.favBtn.textContent = Favs.has(c) ? 'DESFAVORITAR' : 'FAVORITAR';
    Player.place(this.box);
    Player.playLive(c);
    this.loadEpg(c);
  },

  loadEpg: function (c) {
    var self = this;
    clear(this.epgEl);
    this.epgEl.textContent = 'Carregando programação...';
    Api.epg(c.id, 4).then(function (list) {
      if (!self.cur || self.cur.id !== c.id) return;
      clear(self.epgEl);
      if (!list.length) { self.epgEl.textContent = 'Sem programação para este canal.'; return; }
      list.slice(0, 4).forEach(function (p, i) {
        var d = el('div');
        var b = el('b', null, hhmm(p.start) + '  ');
        d.appendChild(b);
        d.appendChild(document.createTextNode((i === 0 ? 'AGORA: ' : '') + p.title));
        self.epgEl.appendChild(d);
      });
    });
  },

  fav: function () {
    if (!this.cur) return;
    var on = Favs.toggle(this.cur);
    this.favBtn.textContent = on ? 'DESFAVORITAR' : 'FAVORITAR';
    Ui.toast(on ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 2000);
    this.chans.render();
  },

  full: function () {
    App.go('livefull', { list: this.list, idx: this.curIdx, title: this.listTitle, fromPreview: true });
  },

  onKey: function (a) {
    if (a === 'pgup' || a === 'pgdn') { (Ui.activeList || this.chans).page(a === 'pgdn' ? 1 : -1); return true; }
    if (a === 'red') { this.fav(); return true; }
    return false;
  }
};

/* ---------- Tela cheia do ao vivo ---------- */
Screens.livefull = {
  init: function () {
    var self = this;
    this.el = makeScreen('livefull');
    var layer = this.layer = el('div', 'fullLayer');
    layer.addEventListener('click', function (e) { if (e.target === layer) self.toggleOsd(); });
    var osd = this.osd = el('div', 'osd');
    this.l1 = el('div', 'l1');
    this.now = el('div', 'l2'); this.next = el('div', 'l2');
    osd.appendChild(this.l1); osd.appendChild(this.now); osd.appendChild(this.next);
    var btns = el('div', 'btns');
    btns.appendChild(Ui.btn('▲ CANAL', function () { self.zap(1); }, 'small'));
    btns.appendChild(Ui.btn('▼ CANAL', function () { self.zap(-1); }, 'small'));
    this.favBtn = Ui.btn('FAVORITAR', function () { self.fav(); }, 'small');
    btns.appendChild(this.favBtn);
    btns.appendChild(Ui.btn('VOLTAR', function () { App.back(); }, 'small'));
    osd.appendChild(btns);
    layer.appendChild(osd);
    $('app').appendChild(layer);
  },

  enter: function (p) {
    this.list = p.list || []; this.idx = p.idx || 0; this.title = p.title || ''; this.fromPreview = !!p.fromPreview;
    this.layer.classList.add('on');
    Player.setFull(true);
    this.tune(this.list[this.idx]);
  },

  leave: function () {
    this.layer.classList.remove('on');
    this.osd.classList.remove('on');
    clearTimeout(this.hideT);
    if (this.fromPreview) {
      // a previa continua com o canal que estava em tela cheia
      var lv = Screens.live, ch = this.list[this.idx];
      if (ch && lv.cur && lv.cur.id !== ch.id) { lv.cur = null; lv.pick(ch, this.idx); lv.chans.showIndex(this.idx); }
    } else {
      Player.stop();
      Player.setFull(false);
    }
  },

  tune: function (ch) {
    if (!ch) return;
    var self = this;
    Player.playLive(ch);
    this.l1.textContent = (ch.num ? ch.num + '  ' : '') + ch.name + (this.title ? '   ·   ' + this.title : '');
    this.favBtn.textContent = Favs.has(ch) ? 'DESFAVORITAR' : 'FAVORITAR';
    this.setEpg(null, null);
    this.showOsd();
    Api.epg(ch.id, 2).then(function (list) {
      if (self.list[self.idx] !== ch) return;
      self.setEpg(list[0], list[1]);
    });
  },

  setEpg: function (now, nx) {
    function line(e, lab, cls, p) {
      clear(e);
      var s = el('span', 'lab' + cls, lab); e.appendChild(s);
      e.appendChild(document.createTextNode(p ? hhmm(p.start) + ' - ' + hhmm(p.stop) + '   ' + p.title : 'Sem programação'));
    }
    line(this.now, 'AO VIVO', '', now);
    line(this.next, 'A SEGUIR', ' nx', nx);
  },

  zap: function (d) {
    if (!this.list.length) return;
    this.idx = (this.idx + d + this.list.length) % this.list.length;
    this.tune(this.list[this.idx]);
  },

  fav: function () {
    var ch = this.list[this.idx];
    if (!ch) return;
    var on = Favs.toggle(ch);
    this.favBtn.textContent = on ? 'DESFAVORITAR' : 'FAVORITAR';
    Ui.toast(on ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 2000);
    this.showOsd();
  },

  showOsd: function () {
    var self = this;
    this.osd.classList.add('on');
    clearTimeout(this.hideT);
    this.hideT = setTimeout(function () { self.osd.classList.remove('on'); }, 6000);
  },
  toggleOsd: function () { if (this.osd.classList.contains('on')) this.osd.classList.remove('on'); else this.showOsd(); },

  onPointer: function () { this.showOsd(); },

  onKey: function (a) {
    if (a === 'pgup') { this.zap(1); return true; }
    if (a === 'pgdn') { this.zap(-1); return true; }
    if (a === 'red') { this.fav(); return true; }
    this.showOsd();
    return false;
  }
};
