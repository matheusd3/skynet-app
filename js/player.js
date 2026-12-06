/*
 * Skynet TV: um unico <video> para tudo. Ele muda de lugar (previa / tela cheia) sem recarregar.
 * Ao vivo: m3u8 (HLS nativo da TV); se falhar antes de tocar, tenta .ts.
 * Reconexao (igual Android/Roku): carregando > 15 s, erro ou fim -> "Reconectando... (n/3)", ate 3 vezes;
 * as tentativas zeram depois de 30 s tocando bem.
 */
'use strict';

var Player = {
  v: null,
  item: null,         // o que esta tocando
  live: false,
  fmt: 'm3u8',
  tries: 0,
  playedOk: false,
  box: null,          // elemento onde a previa fica (null = escondido)
  onStatus: null,     // callback(texto) para a tela atual
  onEnded: null,      // VOD: fim do video
  onTime: null,       // VOD: a cada atualizacao de tempo
  timers: {},

  init: function () {
    var v = Player.v = $('vid');
    v.addEventListener('waiting', function () { Player.status('Carregando...'); Player.armStuck(); });
    v.addEventListener('playing', function () {
      if (!Player.playedOk) dbg('video: TOCANDO [' + (Player.live ? 'ao vivo ' + Player.fmt : 'filme/ep ' + (Player.item ? Player.item.ext : '')) + '] ' + v.videoWidth + 'x' + v.videoHeight);
      Player.playedOk = true;
      Player.clear('stuck'); Player.clear('slow');
      Player.status('');
      Player.badge();
      if (Player.live) { Player.clear('okReset'); Player.timers.okReset = setTimeout(function () { Player.tries = 0; }, 30000); }
    });
    v.addEventListener('error', function () { Player.onError(); });
    v.addEventListener('ended', function () {
      if (Player.live) { Player.retry(); return; }
      if (Player.onEnded) Player.onEnded();
    });
    v.addEventListener('timeupdate', function () { if (!Player.live && Player.onTime) Player.onTime(v.currentTime, v.duration); });
    v.addEventListener('loadedmetadata', function () { Player.badge(); });
  },

  clear: function (k) { if (Player.timers[k]) { clearTimeout(Player.timers[k]); Player.timers[k] = 0; } },
  clearAll: function () { Object.keys(Player.timers).forEach(Player.clear); },

  status: function (t) {
    var s = $('vidStatus');
    if (t && t !== s.textContent) dbg('video: ' + t + ' [' + (Player.live ? 'ao vivo ' + Player.fmt : 'filme/ep ' + (Player.item ? Player.item.ext : '')) + ']');
    s.textContent = t || '';
    s.style.display = t ? 'block' : 'none';
    Player.placeOverlays();
    if (Player.onStatus) Player.onStatus(t || '');
  },

  badge: function () {
    var b = $('vidBadge'), q = Player.live ? qualityLabel(Player.v.videoHeight) : '';
    b.textContent = q;
    b.className = q === '4K' ? 'k4' : '';
    b.style.display = q && Player.playedOk ? 'block' : 'none';
    Player.placeOverlays();
  },

  /* Coloca o video em cima de um elemento (previa) ou fora da tela */
  place: function (box) {
    Player.box = box;
    var v = Player.v;
    if (!box) { v.style.left = '-2000px'; Player.placeOverlays(); return; }
    var r = box.getBoundingClientRect(), a = $('app').getBoundingClientRect();
    v.style.left = (r.left - a.left) + 'px'; v.style.top = (r.top - a.top) + 'px';
    v.style.width = r.width + 'px'; v.style.height = r.height + 'px';
    Player.placeOverlays();
  },

  placeOverlays: function () {
    var s = $('vidStatus'), b = $('vidBadge'), full = document.body.classList.contains('full');
    var L, T, W, H;
    if (full) { L = 0; T = 0; W = 1280; H = 720; }
    else if (Player.box) { L = parseFloat(Player.v.style.left); T = parseFloat(Player.v.style.top); W = parseFloat(Player.v.style.width); H = parseFloat(Player.v.style.height); }
    else { s.style.display = 'none'; b.style.display = 'none'; return; }
    s.style.left = (L + 10) + 'px'; s.style.width = (W - 20) + 'px'; s.style.top = (T + H / 2 - 22) + 'px';
    b.style.left = (L + W - 90) + 'px'; b.style.top = (T + 10) + 'px';
  },

  setFull: function (on) {
    document.body.classList.toggle('full', !!on);
    if (!on && Player.box) Player.place(Player.box);
    Player.placeOverlays();
  },

  armStuck: function () {
    Player.clear('stuck'); Player.clear('slow');
    if (!Player.live) return;
    Player.timers.slow = setTimeout(function () { Player.status('Internet lenta... carregando'); }, 8000);
    Player.timers.stuck = setTimeout(function () { Player.retry(); }, 15000);
  },

  onError: function () {
    if (!Player.item) return;
    if (Player.live) {
      // m3u8 nao abriu nem uma vez: tenta .ts direto (como a Roku)
      if (Player.fmt === 'm3u8' && !Player.playedOk) { Player.fmt = 'ts'; Player.load(); return; }
      Player.retry();
      return;
    }
    var code = Player.v.error ? Player.v.error.code : 0;
    dbg('erro de video VOD codigo ' + code + ' ext ' + (Player.item.ext || ''));
    Player.status(code === 4 ? 'A TV não consegue tocar este formato (' + (Player.item.ext || '?') + ').' : 'Não foi possível abrir o vídeo.');
  },

  retry: function () {
    Player.clear('stuck'); Player.clear('slow');
    if (Player.tries >= 3) { Player.status('Canal fora do ar ou sem sinal.'); return; }
    Player.tries++;
    Player.status('Reconectando... (' + Player.tries + '/3)');
    Player.clear('reopen');
    Player.timers.reopen = setTimeout(Player.load, 1500);
  },

  load: function () {
    var v = Player.v;
    v.src = Api.streamUrl(Player.item, Player.fmt);
    v.load();
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    Player.armStuck();
  },

  /* Ao vivo (previa ou tela cheia) */
  playLive: function (ch) {
    if (Player.item && Player.live && Player.item.id === ch.id && !Player.v.paused) return;
    Player.stop(true);
    Player.item = ch; Player.live = true; Player.fmt = 'm3u8'; Player.tries = 0; Player.playedOk = false;
    Player.status('Carregando...');
    Player.load();
  },

  /* Filme / episodio a partir de startSec */
  playVod: function (item, startSec) {
    Player.stop(true);
    Player.item = item; Player.live = false; Player.playedOk = false;
    Player.status('Carregando...');
    var v = Player.v, seeked = false;
    var onMeta = function () {
      v.removeEventListener('loadedmetadata', onMeta);
      if (startSec > 0 && !seeked) { seeked = true; try { v.currentTime = startSec; } catch (e) {} }
    };
    v.addEventListener('loadedmetadata', onMeta);
    v.src = Api.streamUrl(item);
    v.load();
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  },

  togglePause: function () {
    var v = Player.v;
    if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
  },

  seekBy: function (s) {
    var v = Player.v;
    if (Player.live || !isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration - 2, v.currentTime + s));
  },

  stop: function (keepPlace) {
    Player.clearAll();
    var v = Player.v;
    try { v.pause(); } catch (e) {}
    v.removeAttribute('src');
    try { v.load(); } catch (e) {}
    Player.item = null; Player.playedOk = false;
    $('vidBadge').style.display = 'none';
    Player.status('');
    if (!keepPlace) Player.place(null);
  }
};
