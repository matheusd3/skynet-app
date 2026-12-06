/* Skynet TV: cliente Xtream Codes (player_api.php). */
'use strict';

var Api = {
  creds: null,      // { server, user, pass }
  account: null,    // { status, exp, active, max }

  /*
   * Endereco usado para a API. Pagina https (GitHub Pages) nao pode chamar http (o navegador bloqueia),
   * entao a API vai por https. O video continua no endereco normal (o navegador deixa video http).
   */
  apiBase: function () {
    var s = Api.creds.server;
    if (location.protocol === 'https:') s = s.replace(/^http:/i, 'https:');
    return s;
  },

  url: function (action, extra) {
    var u = Api.apiBase() + '/player_api.php?username=' + enc(Api.creds.user) + '&password=' + enc(Api.creds.pass);
    if (action) u += '&action=' + action + (extra || '');
    return u;
  },

  /* GET com tempo limite. Devolve Promise do texto. Erros ja vem em portugues. */
  get: function (action, extra, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('GET', Api.url(action, extra), true);
      x.timeout = timeoutMs || 45000;
      x.onload = function () {
        if (x.status === 404 && !action) { reject(new Error('Usuário ou senha incorretos. Atenção às letras maiúsculas e minúsculas.')); return; }
        if (x.status !== 200) { reject(new Error('Erro do servidor (' + x.status + ')')); return; }
        resolve(x.responseText);
      };
      x.onerror = function () {
        var hint = location.protocol === 'https:' ? ' Confira o endereço do servidor (ele precisa aceitar https).' : ' Confira o endereço do servidor e a internet.';
        reject(new Error('Não consegui conectar ao servidor.' + hint));
      };
      x.ontimeout = function () { reject(new Error('O servidor demorou demais para responder.')); };
      x.send();
    });
  },

  json: function (action, extra, timeoutMs) {
    return Api.get(action, extra, timeoutMs).then(function (t) {
      try { return JSON.parse(t); } catch (e) { throw new Error('Resposta inválida do servidor'); }
    });
  },

  arr: function (action, extra, timeoutMs) {
    return Api.json(action, extra, timeoutMs).then(function (j) { return Array.isArray(j) ? j : []; });
  },

  login: function () {
    return Api.json(null, '', 30000).then(function (root) {
      var ui = root && root.user_info;
      if (!ui || str(ui.auth) !== '1') throw new Error('Usuário ou senha incorretos.');
      var status = str(ui.status), exp = parseInt(str(ui.exp_date), 10) || 0;
      if (/^expired$/i.test(status) && exp > 0) throw new Error('Sua conta venceu em ' + ddmm(exp) + '. Renove com o seu revendedor.');
      if (status && !/^active$/i.test(status)) throw new Error('Conta com status: ' + status + '. Fale com o seu revendedor.');
      Api.account = { status: status, exp: exp, active: str(ui.active_cons), max: str(ui.max_connections) };
      return Api.account;
    });
  },

  categories: function (kind) {
    var a = kind === 'live' ? 'get_live_categories' : kind === 'vod' ? 'get_vod_categories' : 'get_series_categories';
    return Api.arr(a).then(function (list) {
      return list.map(function (c) { return { id: str(c.category_id), name: str(c.category_name) }; });
    });
  },

  /* catId vazio = todas as categorias (busca). Guarda so os campos usados, para gastar pouca memoria. */
  items: function (kind, catId) {
    var a = kind === 'live' ? 'get_live_streams' : kind === 'vod' ? 'get_vod_streams' : 'get_series';
    var extra = catId ? '&category_id=' + enc(catId) : '';
    return Api.arr(a, extra, catId ? 45000 : 90000).then(function (list) {
      var out = new Array(list.length);
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        if (kind === 'live') out[i] = { kind: 'live', id: str(o.stream_id), name: str(o.name), icon: str(o.stream_icon), cat: str(o.category_id), num: str(o.num) };
        else if (kind === 'vod') out[i] = { kind: 'vod', id: str(o.stream_id), name: str(o.name), icon: str(o.stream_icon), ext: str(o.container_extension) || 'mp4', cat: str(o.category_id), year: yearOf(o.year, o.releasedate, o.name) };
        else out[i] = { kind: 'series', id: str(o.series_id), name: str(o.name), icon: str(o.cover), cat: str(o.category_id), plot: str(o.plot), genre: str(o.genre) };
        list[i] = null;
      }
      return out;
    });
  },

  vodInfo: function (movie) {
    return Api.json('get_vod_info', '&vod_id=' + enc(movie.id)).then(function (root) {
      var i = (root && root.info) || {};
      var rating = str(i.rating); if (rating === '0' || rating === '0.0') rating = '';
      var year = (str(i.releasedate) || str(i.release_date)).substring(0, 4) || str(i.year);
      return {
        cover: str(i.movie_image) || str(i.cover_big) || movie.icon,
        plot: str(i.plot) || str(i.description), year: year, duration: str(i.duration),
        genre: str(i.genre), rating: rating, director: str(i.director), cast: str(i.cast) || str(i.actors)
      };
    });
  },

  seriesInfo: function (series) {
    return Api.json('get_series_info', '&series_id=' + enc(series.id)).then(function (root) {
      var info = (root && root.info) || {};
      var seasons = (root && root.episodes) || {};
      var keys = Object.keys(seasons).sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); });
      var eps = [];
      keys.forEach(function (k) {
        var sn = parseInt(k, 10) || 0;
        (seasons[k] || []).forEach(function (e) {
          var ei = e.info || {};
          eps.push({
            kind: 'episode', id: str(e.id), season: sn, ep: str(e.episode_num),
            name: 'T' + sn + ' E' + str(e.episode_num) + '  ' + str(e.title),
            icon: str(ei.movie_image) || series.icon, ext: str(e.container_extension) || 'mp4',
            plot: (ei.duration ? 'Duração: ' + str(ei.duration) + '. ' : '') + str(ei.plot)
          });
        });
      });
      return { name: str(info.name) || series.name, cover: str(info.cover) || series.icon, plot: str(info.plot) || series.plot || '', episodes: eps };
    });
  },

  /* Programacao a partir de agora (o primeiro e o que esta passando). Erro = lista vazia. */
  epg: function (streamId, limit) {
    return Api.json('get_short_epg', '&stream_id=' + enc(streamId) + '&limit=' + (limit || 3), 20000).then(function (root) {
      var list = (root && root.epg_listings) || [], now = Date.now() / 1000, out = [];
      list.forEach(function (p) {
        var stop = parseInt(p.stop_timestamp, 10) || 0;
        if (stop && stop <= now) return;
        out.push({ start: parseInt(p.start_timestamp, 10) || 0, stop: stop, title: b64(p.title), desc: b64(p.description) });
      });
      out.sort(function (a, b) { return a.start - b.start; });
      return out;
    }).catch(function () { return []; });
  },

  /* URLs de video (tem a senha: nunca imprimir). Ao vivo: m3u8 primeiro, .ts se falhar. */
  streamUrl: function (item, fmt) {
    var b = Api.creds.server, u = enc(Api.creds.user), p = enc(Api.creds.pass);
    if (item.kind === 'live') return b + '/live/' + u + '/' + p + '/' + item.id + '.' + (fmt || 'm3u8');
    if (item.kind === 'vod') return b + '/movie/' + u + '/' + p + '/' + item.id + '.' + (item.ext || 'mp4');
    return b + '/series/' + u + '/' + p + '/' + item.id + '.' + (item.ext || 'mp4');
  }
};
