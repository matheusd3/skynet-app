/* Skynet TV: telas, teclas, listas paginadas, janela de pergunta e aviso. */
'use strict';

/*
 * Teclas que chegam do controle da TCL no T-Browser (testado em 06/12):
 *  setas/OK: o navegador usa para o ponteiro (nao chegam). OK vira clique.
 *  Voltar = 8 | P+ = 57350 | P- = 57351 | cores 403-406 | Play 415 | Pause 19 | Stop 413 | Rew 412 | FF 417
 * Teclado USB: setas 37-40 e Enter 13 navegam entre os botoes (.fx).
 */
var KEYMAP = {
  8: 'back', 27: 'back', 461: 'back', 10009: 'back',
  57350: 'pgup', 33: 'pgup', 57351: 'pgdn', 34: 'pgdn',
  403: 'red', 404: 'green', 405: 'yellow', 406: 'blue',
  415: 'play', 19: 'pause', 179: 'playpause', 413: 'stop', 412: 'rew', 417: 'ff',
  37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'enter'
};

var Ui = {
  focused: null,
  activeList: null,   // lista que recebe P+/P- (a ultima que o ponteiro passou)
  lastBack: 0,

  init: function () {
    document.addEventListener('keydown', Ui.onKeyDown, true);
    document.addEventListener('mouseover', function (e) {
      var t = e.target;
      while (t && t !== document && !(t.classList && t.classList.contains('fx'))) t = t.parentNode;
      if (t && t !== document) Ui.setFocus(t, true);
    }, true);
    document.addEventListener('mousemove', function () { App.onPointer(); }, true);
    Ui.tickClock();
    setInterval(Ui.tickClock, 15000);
  },

  tickClock: function () { $('clock').textContent = clockText(new Date()); },

  onKeyDown: function (e) {
    var a = KEYMAP[e.keyCode];
    if (!a) return;
    var ae = document.activeElement, inInput = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
    if (inInput) {
      // no campo de texto: apagar letra e mover cursor sao do campo. Voltar com o campo vazio sai do campo.
      if (a === 'left' || a === 'right') return;
      if (a === 'back' && ae.value) return;
      if (a === 'enter') { e.preventDefault(); ae.blur(); var nx = ae.getAttribute('data-next'); if (nx && $(nx)) { if ($(nx).tagName === 'INPUT') $(nx).focus(); else $(nx).click(); } return; }
      if (a === 'back') { e.preventDefault(); ae.blur(); return; }
    }
    e.preventDefault();
    if (a === 'back') {
      // protecao: nunca volta duas telas de uma vez
      var now = Date.now();
      if (now - Ui.lastBack < 400 || e.repeat) return;
      Ui.lastBack = now;
    }
    App.onPointer();
    if (Modal.open) { Modal.onKey(a); return; }
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') { Ui.moveFocus(a); return; }
    if (a === 'enter') { if (Ui.focused && document.body.contains(Ui.focused)) Ui.focused.click(); return; }
    App.onKey(a);
  },

  setFocus: function (elm, fromMouse) {
    if (Ui.focused === elm) return;
    if (Ui.focused) Ui.focused.classList.remove('focus');
    Ui.focused = elm;
    if (elm && !fromMouse) elm.classList.add('focus');
    var lst = elm && elm.__plist;
    if (lst) Ui.activeList = lst;
  },

  /* Area onde estao os botoes agora: janela, camada da tela cheia ou tela atual */
  scope: function () {
    if (Modal.open) return $('modal');
    if (document.body.classList.contains('full')) { var l = document.querySelector('.fullLayer.on'); if (l) return l; }
    return App.cur ? App.cur.el : document.body;
  },

  visibleFx: function () {
    var all = Ui.scope().querySelectorAll('.fx'), out = [];
    for (var i = 0; i < all.length; i++) {
      var r = all[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.right > 0 && r.left < 1280 && r.bottom > 0 && r.top < 720) out.push({ e: all[i], r: r });
    }
    return out;
  },

  /* Setas do teclado USB: vai para o botao mais proximo naquela direcao */
  moveFocus: function (dir) {
    var list = Ui.visibleFx();
    if (!list.length) return;
    var cur = Ui.focused && document.body.contains(Ui.focused) ? Ui.focused.getBoundingClientRect() : null;
    if (!cur) { Ui.setFocus(list[0].e); return; }
    var cx = (cur.left + cur.right) / 2, cy = (cur.top + cur.bottom) / 2, best = null, bestD = 1e9;
    list.forEach(function (c) {
      if (c.e === Ui.focused) return;
      var x = (c.r.left + c.r.right) / 2, y = (c.r.top + c.r.bottom) / 2, dx = x - cx, dy = y - cy;
      var ok = dir === 'left' ? dx < -5 : dir === 'right' ? dx > 5 : dir === 'up' ? dy < -5 : dy > 5;
      if (!ok) return;
      var main = (dir === 'left' || dir === 'right') ? Math.abs(dx) : Math.abs(dy);
      var side = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
      var d = main + side * 2.5;
      if (d < bestD) { bestD = d; best = c.e; }
    });
    if (best) Ui.setFocus(best);
    else if ((dir === 'down' || dir === 'up') && Ui.activeList) Ui.activeList.page(dir === 'down' ? 1 : -1);
  },

  btn: function (label, onClick, cls) {
    var b = el('div', 'fx btn' + (cls ? ' ' + cls : ''), label);
    b.addEventListener('click', function (e) { e.stopPropagation(); onClick(b); });
    return b;
  },

  toastTimer: 0,
  toast: function (msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(Ui.toastTimer);
    Ui.toastTimer = setTimeout(function () { t.style.display = 'none'; }, ms || 3000);
  },

  img: function (src, cls) {
    var i = el('img', cls);
    if (src) { i.src = src; i.onerror = function () { i.onerror = null; i.removeAttribute('src'); }; }
    return i;
  }
};

/*
 * Lista paginada (linhas) ou grade (capas). Mostra uma pagina por vez: TV fraca nao aguenta lista enorme.
 * opts: parent, x, y, w, h, rowH (linhas) ou cols/cellW/cellH (grade), render(item, el), onClick(item, idx)
 */
function Paged(opts) {
  var self = this;
  this.o = opts;
  this.items = [];
  this.pg = 0;
  this.selKey = null;
  this.root = el('div', 'plist' + (opts.cols ? ' grid' : ''));
  this.root.style.left = opts.x + 'px'; this.root.style.top = opts.y + 'px';
  this.root.style.width = opts.w + 'px'; this.root.style.height = opts.h + 'px';
  this.up = el('div', 'fx pgBtn', '▲'); this.up.__plist = this;
  this.down = el('div', 'fx pgBtn', '▼'); this.down.__plist = this;
  this.rows = el('div', 'rows');
  this.info = el('div', 'pgInfo');
  this.up.addEventListener('click', function () { self.page(-1); });
  this.down.addEventListener('click', function () { self.page(1); });
  this.root.appendChild(this.up); this.root.appendChild(this.rows); this.root.appendChild(this.down);
  this.root.appendChild(this.info);
  this.root.addEventListener('mouseover', function () { Ui.activeList = self; });
  var inner = opts.h - 2 * 50;
  this.rows.style.height = inner + 'px';
  this.rows.style.margin = '3px 0';
  if (opts.cols) {
    this.per = opts.cols * Math.max(1, Math.floor((inner + 12) / (opts.cellH + 12)));
  } else {
    this.per = Math.max(1, Math.floor(inner / (opts.rowH + 8)));
  }
  this.info.style.right = '0px'; this.info.style.top = (opts.h + 2) + 'px';
  opts.parent.appendChild(this.root);
}

Paged.prototype.setItems = function (items, keepPage) {
  this.items = items || [];
  if (!keepPage) this.pg = 0;
  this.render();
};

Paged.prototype.pages = function () { return Math.max(1, Math.ceil(this.items.length / this.per)); };

Paged.prototype.page = function (d) {
  var n = Math.min(this.pages() - 1, Math.max(0, this.pg + d));
  if (n === this.pg) return;
  this.pg = n;
  this.render();
};

/* Vai para a pagina onde esta o item idx */
Paged.prototype.showIndex = function (idx) {
  var n = Math.floor(idx / this.per);
  if (n !== this.pg) { this.pg = n; this.render(); }
};

Paged.prototype.setSel = function (key) { this.selKey = key; this.render(); };

Paged.prototype.render = function () {
  var self = this, o = this.o;
  clear(this.rows);
  var start = this.pg * this.per, end = Math.min(this.items.length, start + this.per);
  for (var i = start; i < end; i++) {
    (function (idx) {
      var it = self.items[idx], e;
      if (o.cols) {
        var k = idx - start, c = k % o.cols, r = Math.floor(k / o.cols);
        e = el('div', 'fx cell');
        e.style.left = (c * (o.cellW + 12)) + 'px'; e.style.top = (r * (o.cellH + 12)) + 'px';
        e.style.width = o.cellW + 'px'; e.style.height = o.cellH + 'px';
      } else {
        e = el('div', 'fx row');
        e.style.height = o.rowH + 'px'; e.style.lineHeight = (o.rowH - 6) + 'px';
      }
      e.__plist = self;
      if (self.selKey != null && o.keyOf && o.keyOf(it) === self.selKey) e.classList.add('sel');
      o.render(it, e, idx);
      e.addEventListener('click', function () { o.onClick(it, idx, e); });
      self.rows.appendChild(e);
    })(i);
  }
  var many = this.pages() > 1;
  this.up.classList.toggle('off', !many || this.pg === 0);
  this.down.classList.toggle('off', !many || this.pg >= this.pages() - 1);
  this.info.textContent = many ? 'página ' + (this.pg + 1) + ' de ' + this.pages() + '  (P∧ / P∨)' : '';
  if (Ui.focused && !document.body.contains(Ui.focused)) Ui.focused = null;
};

/* Janela de pergunta. Modal.ask('texto', [{label, value}]) -> Promise(value ou null no Voltar) */
var Modal = {
  open: false, resolve: null,
  ask: function (msg, options) {
    return new Promise(function (resolve) {
      var m = $('modal');
      clear(m);
      var box = el('div', 'box');
      box.appendChild(el('div', 'msg', msg));
      var first = null;
      options.forEach(function (op) {
        var b = Ui.btn(op.label, function () { Modal.close(op.value); });
        if (!first) first = b;
        box.appendChild(b);
      });
      m.appendChild(box);
      m.classList.add('on');
      Modal.open = true;
      Modal.resolve = resolve;
      if (first) Ui.setFocus(first);
    });
  },
  close: function (v) {
    $('modal').classList.remove('on');
    Modal.open = false;
    var r = Modal.resolve; Modal.resolve = null;
    if (r) r(v == null ? null : v);
  },
  onKey: function (a) {
    if (a === 'back') Modal.close(null);
  }
};
