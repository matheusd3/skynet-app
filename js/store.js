/* Skynet TV: conta, favoritos e progresso. Tudo salvo so nesta TV (localStorage). */
'use strict';

var Account = {
  load: function () { return Local.get('acc', null); },
  save: function (c) { Local.set('acc', c); },
  clear: function () { Local.del('acc'); }
};

/* Item reduzido para guardar (sem plot etc.) */
function slim(it) {
  var o = { kind: it.kind, id: it.id, name: it.name, icon: it.icon || '' };
  if (it.ext) o.ext = it.ext;
  if (it.cat) o.cat = it.cat;
  return o;
}

var Favs = {
  list: Local.get('favs', []),
  key: function (it) { return it.kind + ':' + it.id; },
  has: function (it) {
    var k = Favs.key(it);
    for (var i = 0; i < Favs.list.length; i++) if (Favs.key(Favs.list[i]) === k) return true;
    return false;
  },
  toggle: function (it) {
    var k = Favs.key(it), was = Favs.has(it);
    if (was) Favs.list = Favs.list.filter(function (f) { return Favs.key(f) !== k; });
    else Favs.list.push(slim(it));
    Local.set('favs', Favs.list);
    return !was;
  },
  of: function (kind) { return Favs.list.filter(function (f) { return f.kind === kind; }); }
};

/*
 * Progresso (mesmas regras do Android/Roku):
 *  - menos de 1 min: nao guarda posicao
 *  - 95% ou fim: assistido (zera posicao)
 *  - trocar de episodio depois de 2+ min no anterior: o anterior vira assistido
 *  - salva a cada 10 s e ao sair
 */
var Progress = {
  MIN_SAVE: 60, SWITCH_WATCHED: 120, DONE: 0.95, MAX_ENTRIES: 400,
  data: Local.get('prog', { e: {}, s: {} }),

  key: function (it) { return it.kind + ':' + it.id; },
  get: function (it) { return Progress.data.e[Progress.key(it)] || null; },
  isWatched: function (it) { var e = Progress.get(it); return !!(e && e.w); },
  inProgress: function (e) { return !!(e && !e.w && e.p >= Progress.MIN_SAVE); },
  ratio: function (e) { return e && e.d > 0 ? Math.min(1, Math.max(0, e.p / e.d)) : 0; },

  save: function () {
    var e = Progress.data.e, keys = Object.keys(e);
    if (keys.length > Progress.MAX_ENTRIES) {
      keys.sort(function (a, b) { return e[a].t - e[b].t; });
      keys.slice(0, keys.length - Progress.MAX_ENTRIES).forEach(function (k) { delete e[k]; });
    }
    Local.set('prog', Progress.data);
  },

  onStartEpisode: function (series, ep, next) {
    var s = Progress.data.s[series.id], prev = s && s.last;
    if (prev && prev.id !== ep.id) {
      var pe = Progress.data.e[Progress.key(prev)];
      if (pe && !pe.w && pe.p >= Progress.SWITCH_WATCHED) { pe.w = true; pe.p = 0; pe.t = Date.now(); }
    }
    Progress.data.s[series.id] = { series: slim(series), last: slim(ep), next: next ? slim(next) : null, t: Date.now() };
    Progress.save();
  },

  update: function (it, pos, dur, seriesId) {
    if (it.kind !== 'vod' && it.kind !== 'episode') return;
    var k = Progress.key(it), old = Progress.data.e[k];
    if (dur > 0 && pos >= dur * Progress.DONE) {
      Progress.data.e[k] = { it: slim(it), p: 0, d: dur, w: true, t: Date.now(), sid: seriesId || '' };
    } else if (pos < Progress.MIN_SAVE) {
      if (old && !old.w) delete Progress.data.e[k]; else return;
    } else {
      Progress.data.e[k] = { it: slim(it), p: Math.floor(pos), d: Math.floor(dur || 0), w: false, t: Date.now(), sid: seriesId || '' };
    }
    if (seriesId && Progress.data.s[seriesId]) Progress.data.s[seriesId].t = Date.now();
    Progress.save();
  },

  markWatched: function (it, watched, seriesId) {
    var k = Progress.key(it), old = Progress.data.e[k];
    if (watched) Progress.data.e[k] = { it: slim(it), p: 0, d: old ? old.d : 0, w: true, t: Date.now(), sid: seriesId || (old ? old.sid : '') };
    else delete Progress.data.e[k];
    Progress.save();
  },

  reset: function (it) {
    var k = Progress.key(it), old = Progress.data.e[k];
    if (old && !old.w) { delete Progress.data.e[k]; Progress.save(); }
  },

  epLabel: function (ep) { return str(ep.name).split('  ')[0].trim(); },

  /* Faixa "Continuar assistindo": filmes no meio e series (episodio no meio ou proximo episodio) */
  continueList: function (max) {
    var rows = [], e = Progress.data.e, s = Progress.data.s;
    Object.keys(e).forEach(function (k) {
      var x = e[k];
      if (x.it.kind === 'vod' && Progress.inProgress(x)) rows.push({ t: x.t, item: x.it, sub: 'Parou em ' + fmtTime(x.p), ratio: Progress.ratio(x), series: false });
    });
    Object.keys(s).forEach(function (k) {
      var se = s[k], le = e[Progress.key(se.last)];
      if (le && Progress.inProgress(le)) rows.push({ t: se.t, item: se.series, sub: Progress.epLabel(se.last) + ' · ' + fmtTime(le.p), ratio: Progress.ratio(le), series: true });
      else if (le && le.w && se.next && !Progress.isWatched(se.next)) rows.push({ t: se.t, item: se.series, sub: 'Próximo: ' + Progress.epLabel(se.next), ratio: 0, series: true });
    });
    rows.sort(function (a, b) { return b.t - a.t; });
    return rows.slice(0, max || 10);
  },

  seriesEntry: function (seriesId) { return Progress.data.s[seriesId] || null; }
};
