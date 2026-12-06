/* Skynet TV: filmes e series (listas, tela do filme, tela da serie) e o player de filme/episodio. */
'use strict';

function stateText(it) {
  var e = Progress.get(it);
  if (!e) return '';
  if (e.w) return 'Assistido';
  if (Progress.inProgress(e)) return 'Parou em ' + fmtTime(e.p) + (e.d ? ' de ' + fmtTime(e.d) : '');
  return '';
}

function coverCell(it, e, h) {
  var i = Ui.img(it.icon); i.style.height = h + 'px';
  e.appendChild(i);
  e.appendChild(el('div', 't', it.name));
  var pe = Progress.get(it);
  if (pe && (pe.w || Progress.inProgress(pe))) {
    var bg = el('div', 'barbg'); bg.style.bottom = (e.offsetHeight ? 0 : 0) + 'px';
    var b = el('div', 'bar'); b.style.width = (pe.w ? 100 : Math.round(Progress.ratio(pe) * 100)) + '%';
    bg.style.top = (h - 6) + 'px'; b.style.top = (h - 6) + 'px'; bg.style.bottom = 'auto'; b.style.bottom = 'auto';
    e.appendChild(bg); e.appendChild(b);
  }
}

/* ---------- Lista de filmes ou series ---------- */
Screens.browse = {
  init: function () {
    var self = this;
    this.el = makeScreen('browse');
    var tools = el('div', 'tools');
    this.title = el('div', 'title', '');
    tools.appendChild(this.title);
    this.srch = searchBar(tools, 'Nome', function (t) { self.search(t); });
    this.el.appendChild(tools);
    this.cats = new Paged({ parent: this.el, x: 40, y: 84, w: 300, h: 520, rowH: 50,
      keyOf: function (c) { return c.id; },
      render: function (c, e) { e.textContent = c.name; },
      onClick: function (c) { self.openCat(c); } });
    this.grid = new Paged({ parent: this.el, x: 360, y: 84, w: 880, h: 520, cols: 5, cellW: 164, cellH: 202,
      render: function (it, e) { coverCell(it, e, 150); },
      onClick: function (it) { self.open(it); } });
    this.msg = el('div', 'empty hidden'); this.msg.style.left = '380px'; this.msg.style.top = '160px'; this.msg.style.width = '840px';
    this.el.appendChild(this.msg);
  },
  enter: function (p, back) {
    var self = this;
    Player.stop();
    if (back) { this.grid.render(); header(this.kind === 'vod' ? 'Filmes' : 'Séries'); return; }
    this.kind = p.kind;
    var name = this.kind === 'vod' ? 'Filmes' : 'Séries';
    header(name); this.title.textContent = name;
    this.srch.value = '';
    this.cats.setItems([]); this.grid.setItems([]);
    this.setMsg('Carregando categorias...');
    loadCats(this.kind).then(function (cats) {
      self.cats.setItems(cats);
      self.setMsg(cats.length ? '' : 'Nenhuma categoria.');
      if (cats.length) self.openCat(cats[0]);
    }).catch(function (e) { self.setMsg(e.message); });
  },
  setMsg: function (t) { this.msg.textContent = t; this.msg.classList.toggle('hidden', !t); },
  openCat: function (c) {
    var self = this, kind = this.kind;
    this.cats.setSel(c.id);
    this.grid.setItems([]);
    this.setMsg('Carregando...');
    loadItems(kind, c.id).then(function (list) {
      if (self.kind !== kind) return;
      self.grid.setItems(list);
      self.setMsg(list.length ? '' : 'Nada nesta categoria.');
    }).catch(function (e) { self.setMsg(e.message); });
  },
  search: function (t) {
    var self = this, kind = this.kind;
    this.cats.setSel(null);
    this.grid.setItems([]);
    this.setMsg('Buscando "' + t + '" em todas as categorias...');
    searchAll(kind, t).then(function (list) {
      if (self.kind !== kind) return;
      self.grid.setItems(list);
      self.setMsg(list.length ? '' : 'Nada encontrado com "' + t + '".');
    }).catch(function (e) { self.setMsg(e.message); });
  },
  open: function (it) {
    if (it.kind === 'vod') App.go('movie', { movie: it }); else App.go('series', { series: it });
  },
  onKey: function (a) {
    if (a === 'pgup' || a === 'pgdn') { (Ui.activeList || this.grid).page(a === 'pgdn' ? 1 : -1); return true; }
    return false;
  }
};

/* ---------- Tela do filme ---------- */
Screens.movie = {
  init: function () {
    this.el = makeScreen('movie');
    this.cover = el('img'); this.cover.id = 'movCover';
    this.barBg = el('div'); this.barBg.id = 'movBarBg';
    this.bar = el('div'); this.bar.id = 'movBar';
    var info = el('div'); info.id = 'movInfo';
    this.title = el('div'); this.title.id = 'movTitle';
    this.facts = el('div'); this.facts.id = 'movFacts';
    this.state = el('div'); this.state.id = 'movState';
    this.btns = el('div'); this.btns.id = 'movBtns';
    this.plot = el('div'); this.plot.id = 'movPlot';
    this.credits = el('div'); this.credits.id = 'movCredits';
    [this.title, this.facts, this.state, this.btns, this.plot, this.credits].forEach(function (x) { info.appendChild(x); });
    [this.cover, this.barBg, this.bar, info].forEach(function (x) { this.el.appendChild(x); }, this);
  },
  enter: function (p, back) {
    var self = this;
    Player.stop();
    if (!back) {
      this.m = p.movie;
      this.cover.removeAttribute('src');
      if (this.m.icon) this.cover.src = this.m.icon;
      this.title.textContent = this.m.name;
      this.facts.textContent = ''; this.plot.textContent = 'Carregando detalhes...'; this.credits.textContent = '';
      var m = this.m;
      Api.vodInfo(m).then(function (i) {
        if (self.m !== m) return;
        if (i.cover && i.cover !== m.icon) self.cover.src = i.cover;
        var f = [];
        if (i.year) f.push(i.year);
        if (i.duration) f.push(i.duration);
        if (i.genre) f.push(i.genre);
        if (i.rating) f.push('Nota ' + i.rating);
        self.facts.textContent = f.join('   ·   ');
        self.plot.textContent = i.plot || 'Sem resumo.';
        var c = [];
        if (i.director) c.push('Direção: ' + i.director);
        if (i.cast) c.push('Elenco: ' + i.cast);
        self.credits.textContent = c.join('\n');
      }).catch(function () { if (self.m === m) self.plot.textContent = 'Sem detalhes deste filme.'; });
    }
    header('Filme');
    this.refresh();
  },
  refresh: function () {
    var self = this, m = this.m, e = Progress.get(m);
    this.state.textContent = stateText(m);
    var show = e && (e.w || Progress.inProgress(e));
    this.barBg.style.display = this.bar.style.display = show ? 'block' : 'none';
    if (show) this.bar.style.width = Math.round((e.w ? 1 : Progress.ratio(e)) * 300) + 'px';
    clear(this.btns);
    if (Progress.inProgress(e)) {
      this.btns.appendChild(Ui.btn('CONTINUAR DE ' + fmtTime(e.p), function () { App.go('player', { item: m, start: e.p }); }));
      this.btns.appendChild(Ui.btn('DO INÍCIO', function () { Progress.reset(m); App.go('player', { item: m, start: 0 }); }));
    } else {
      this.btns.appendChild(Ui.btn('ASSISTIR', function () { App.go('player', { item: m, start: 0 }); }));
    }
    this.btns.appendChild(Ui.btn(Favs.has(m) ? 'DESFAVORITAR' : 'FAVORITAR', function () { self.fav(); }));
    this.btns.appendChild(Ui.btn(Progress.isWatched(m) ? 'DESMARCAR ASSISTIDO' : 'MARCAR ASSISTIDO', function () {
      Progress.markWatched(m, !Progress.isWatched(m)); self.refresh();
    }));
  },
  fav: function () {
    var on = Favs.toggle(this.m);
    Ui.toast(on ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 2000);
    this.refresh();
  },
  onKey: function (a) {
    if (a === 'red') { this.fav(); return true; }
    if (a === 'play' || a === 'playpause') { var e = Progress.get(this.m); App.go('player', { item: this.m, start: Progress.inProgress(e) ? e.p : 0 }); return true; }
    return false;
  }
};

/* ---------- Tela da serie ---------- */
Screens.series = {
  init: function () {
    var self = this;
    this.el = makeScreen('series');
    this.cover = el('img'); this.cover.id = 'serCover';
    this.plot = el('div'); this.plot.id = 'serPlot';
    this.title = el('div'); this.title.id = 'serTitle';
    this.seasons = el('div'); this.seasons.id = 'serSeasons';
    this.epPlot = el('div'); this.epPlot.id = 'serEpPlot';
    [this.cover, this.plot, this.title, this.seasons, this.epPlot].forEach(function (x) { this.el.appendChild(x); }, this);
    this.list = new Paged({ parent: this.el, x: 290, y: 124, w: 950, h: 450, rowH: 50,
      render: function (ep, e) {
        var st = stateText(ep);
        if (st) e.appendChild(el('span', 'tag', st === 'Assistido' ? '\u2713 assistido' : st.toLowerCase()));
        e.appendChild(document.createTextNode(ep.name));
        e.addEventListener('mouseover', function () { self.epPlot.textContent = ep.plot || ''; });
      },
      onClick: function (ep) { self.play(ep); } });
    this.msg = el('div', 'empty hidden'); this.msg.style.left = '300px'; this.msg.style.top = '200px';
    this.el.appendChild(this.msg);
  },
  enter: function (p, back) {
    var self = this;
    Player.stop();
    header('Série');
    if (back) { this.renderSeasons(); this.list.render(); return; }
    this.s = p.series; this.info = null; this.season = null;
    this.title.textContent = this.s.name;
    this.cover.removeAttribute('src'); if (this.s.icon) this.cover.src = this.s.icon;
    this.plot.textContent = this.s.plot || '';
    this.epPlot.textContent = '';
    clear(this.seasons); this.list.setItems([]);
    this.setMsg('Carregando episódios...');
    var s = this.s;
    Api.seriesInfo(s).then(function (info) {
      if (self.s !== s) return;
      self.info = info;
      if (info.cover && info.cover !== s.icon) self.cover.src = info.cover;
      self.plot.textContent = info.plot;
      if (!info.episodes.length) { self.setMsg('Nenhum episódio.'); return; }
      self.setMsg('');
      // abre na temporada do episodio que estava assistindo
      var se = Progress.seriesEntry(s.id), want = info.episodes[0].season;
      if (se) info.episodes.forEach(function (ep) { if (ep.id === se.last.id) want = ep.season; });
      self.showSeason(want, se ? se.last.id : null);
    }).catch(function (e) { if (self.s === s) self.setMsg(e.message); });
  },
  setMsg: function (t) { this.msg.textContent = t; this.msg.classList.toggle('hidden', !t); },
  seasonList: function () {
    var out = [];
    (this.info ? this.info.episodes : []).forEach(function (e) { if (out.indexOf(e.season) < 0) out.push(e.season); });
    return out;
  },
  renderSeasons: function () {
    var self = this;
    clear(this.seasons);
    if (!this.info) return;
    this.seasonList().forEach(function (n) {
      var b = Ui.btn('T' + n, function () { self.showSeason(n); }, 'small');
      if (n === self.season) b.classList.add('sel');
      self.seasons.appendChild(b);
    });
    this.seasons.appendChild(Ui.btn(Favs.has(this.s) ? 'DESFAVORITAR' : 'FAVORITAR', function () { self.fav(); }, 'small'));
  },
  showSeason: function (n, focusEpId) {
    this.season = n;
    var eps = this.info.episodes.filter(function (e) { return e.season === n; });
    this.list.setItems(eps);
    if (focusEpId) for (var i = 0; i < eps.length; i++) if (eps[i].id === focusEpId) { this.list.showIndex(i); break; }
    this.renderSeasons();
  },
  play: function (ep) {
    var eps = this.info.episodes, idx = eps.indexOf(ep);
    playEpisode(this.s, eps, idx);
  },
  fav: function () {
    var on = Favs.toggle(this.s);
    Ui.toast(on ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 2000);
    this.renderSeasons();
  },
  onKey: function (a) {
    if (a === 'pgup' || a === 'pgdn') { this.list.page(a === 'pgdn' ? 1 : -1); return true; }
    if (a === 'red') { this.fav(); return true; }
    return false;
  }
};

/* ---------- Player de filme / episodio (tela cheia) ---------- */
Screens.player = {
  init: function () {
    var self = this;
    this.el = makeScreen('player');
    var layer = this.layer = el('div', 'fullLayer');
    layer.addEventListener('click', function (e) { if (e.target === layer) self.toggleOsd(); });
    var osd = this.osd = el('div', 'osd');
    this.l1 = el('div', 'l1');
    this.seek = el('div', 'seek'); this.fill = el('div', 'fill'); this.seek.appendChild(this.fill);
    this.seek.addEventListener('click', function (e) {
      var r = self.seek.getBoundingClientRect(), v = Player.v;
      if (!isFinite(v.duration) || !v.duration) return;
      v.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * v.duration;
      self.showOsd();
    });
    this.time = el('div', 'time');
    var btns = el('div', 'btns');
    btns.appendChild(Ui.btn('\u00AB 30s', function () { Player.seekBy(-30); self.showOsd(); }, 'small'));
    this.ppBtn = Ui.btn('PAUSAR', function () { Player.togglePause(); self.syncPP(); self.showOsd(); }, 'small');
    btns.appendChild(this.ppBtn);
    btns.appendChild(Ui.btn('30s \u00BB', function () { Player.seekBy(30); self.showOsd(); }, 'small'));
    this.nextBtn = Ui.btn('PRÓXIMO EPISÓDIO', function () { self.next(); }, 'small');
    btns.appendChild(this.nextBtn);
    btns.appendChild(Ui.btn('VOLTAR', function () { App.back(); }, 'small'));
    [this.l1, this.seek, this.time, btns].forEach(function (x) { osd.appendChild(x); });
    layer.appendChild(osd);
    $('app').appendChild(layer);
  },

  enter: function (p) {
    var self = this;
    this.p = p; this.item = p.item; this.ended = false; this.lastSave = 0;
    this.l1.textContent = p.series ? p.series.name + '   ·   ' + p.item.name : p.item.name;
    this.nextBtn.style.display = p.eps && p.eps[p.idx + 1] ? 'inline-block' : 'none';
    this.layer.classList.add('on');
    Player.setFull(true);
    Player.onTime = function (t, d) { self.onTime(t, d); };
    Player.onEnded = function () { self.onEnd(); };
    Player.playVod(p.item, p.start || 0);
    this.syncPP();
    this.showOsd();
  },

  leave: function () {
    this.saveNow();
    Player.onTime = null; Player.onEnded = null;
    clearInterval(this.countT);
    this.layer.classList.remove('on');
    this.osd.classList.remove('on');
    Player.stop();
    Player.setFull(false);
  },

  sid: function () { return this.p.series ? this.p.series.id : ''; },

  onTime: function (t, d) {
    if (this.osd.classList.contains('on')) this.drawTime(t, d);
    var now = Date.now();
    if (now - this.lastSave >= 10000 && t > 0) { this.lastSave = now; Progress.update(this.item, t, isFinite(d) ? d : 0, this.sid()); }
  },

  saveNow: function () {
    var v = Player.v;
    if (this.ended || !Player.playedOk) return;
    var t = v.currentTime, d = isFinite(v.duration) ? v.duration : 0;
    if (t > 0) Progress.update(this.item, t, d, this.sid());
  },

  drawTime: function (t, d) {
    var v = Player.v;
    t = t == null ? v.currentTime : t; d = d == null ? v.duration : d;
    var ok = isFinite(d) && d > 0;
    this.fill.style.width = ok ? Math.round(t / d * 100) + '%' : '0';
    this.time.textContent = fmtTime(t) + (ok ? '  /  ' + fmtTime(d) : '');
  },

  syncPP: function () { this.ppBtn.textContent = Player.v.paused ? 'CONTINUAR' : 'PAUSAR'; },

  onEnd: function () {
    var self = this, p = this.p, v = Player.v;
    this.ended = true;
    Progress.update(this.item, v.duration || 1, v.duration || 1, this.sid());
    var nx = p.eps && p.eps[p.idx + 1];
    if (!nx) { App.back(); return; }
    // proximo episodio automatico: 10 s, com opcao de assistir ja ou sair
    var left = 10;
    var label = function () { return 'Próximo episódio em ' + left + ' s:\n' + nx.name; };
    Modal.ask(label(), [{ label: 'ASSISTIR AGORA', value: 'go' }, { label: 'SAIR', value: 'out' }]).then(function (v2) {
      clearInterval(self.countT);
      if (v2 === 'go') self.next(); else App.back();
    });
    this.countT = setInterval(function () {
      left--;
      var m = document.querySelector('#modal .msg');
      if (m) m.textContent = label();
      if (left <= 0) { clearInterval(self.countT); Modal.close('go'); }
    }, 1000);
  },

  next: function () {
    var p = this.p, idx = p.idx + 1, nx = p.eps && p.eps[idx];
    if (!nx) return;
    this.saveNow();
    this.ended = true; // nao salva de novo ao sair
    var series = p.series, eps = p.eps;
    App.back();
    playEpisode(series, eps, idx);
  },

  showOsd: function () {
    var self = this;
    this.osd.classList.add('on');
    this.drawTime(); this.syncPP();
    clearTimeout(this.hideT);
    this.hideT = setTimeout(function () { if (!Player.v.paused) self.osd.classList.remove('on'); }, 6000);
  },
  toggleOsd: function () { if (this.osd.classList.contains('on')) this.osd.classList.remove('on'); else this.showOsd(); },
  onPointer: function () { this.showOsd(); },

  onKey: function (a) {
    if (a === 'play' || a === 'pause' || a === 'playpause') {
      if (a === 'play' && !Player.v.paused) return true;
      if (a === 'pause' && Player.v.paused) return true;
      Player.togglePause(); this.syncPP(); this.showOsd(); return true;
    }
    if (a === 'rew') { Player.seekBy(-30); this.showOsd(); return true; }
    if (a === 'ff') { Player.seekBy(30); this.showOsd(); return true; }
    if (a === 'pgup') { Player.seekBy(300); this.showOsd(); return true; }
    if (a === 'pgdn') { Player.seekBy(-300); this.showOsd(); return true; }
    if (a === 'stop') { App.back(); return true; }
    this.showOsd();
    return false;
  }
};
