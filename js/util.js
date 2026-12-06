/* Skynet TV: utilidades. Navegador da TV = Chrome 61: sem ?. / ?? / AbortController. */
'use strict';

var VERSION = '1.0.1';

function $(id) { return document.getElementById(id); }

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); }

function str(v) { return v == null ? '' : String(v); }

function pad2(n) { return (n < 10 ? '0' : '') + n; }

var WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/* "qua, 03/12  14:35" (mesmo formato da Roku e do Android) */
function clockText(d) {
  return WEEK[d.getDay()] + ', ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '  ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function hhmm(epoch) {
  if (!epoch) return '--:--';
  var d = new Date(epoch * 1000);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function ddmmyyyy(epoch) {
  if (!epoch) return 'sem vencimento';
  var d = new Date(epoch * 1000);
  return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
}

function ddmm(epoch) {
  var d = new Date(epoch * 1000);
  return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1);
}

/* segundos -> "m:ss" ou "h:mm:ss" */
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h > 0 ? h + ':' + pad2(m) + ':' + pad2(s) : m + ':' + pad2(s);
}

/* Titulos do EPG vem em base64 (UTF-8) */
function b64(s) {
  if (!s) return '';
  try { return decodeURIComponent(escape(atob(s))); } catch (e) { return s; }
}

function enc(s) { return encodeURIComponent(s); }

/* Mesmo jeito do Android: completa http://, tira barra final e /player_api.php */
function normalizeServer(input) {
  var s = str(input).trim();
  if (!s) return s;
  s = s.replace(/^(https?)\/\/+/i, '$1://').replace(/^(https?):\/*/i, '$1://');
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  s = s.replace(/\/+$/, '');
  var tails = ['/player_api.php', '/get.php'];
  for (var i = 0; i < tails.length; i++) {
    var p = s.toLowerCase().indexOf(tails[i]);
    if (p > 0) s = s.substring(0, p);
  }
  return s;
}

/* Armazenamento local (fica so nesta TV) */
var Local = {
  get: function (k, def) {
    try { var v = localStorage.getItem('skynet_' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  },
  set: function (k, v) {
    try { localStorage.setItem('skynet_' + k, JSON.stringify(v)); return true; } catch (e) { dbg('localStorage cheio: ' + k); return false; }
  },
  del: function (k) { try { localStorage.removeItem('skynet_' + k); } catch (e) {} }
};

/*
 * Log de depuracao: so quando a pagina vem do PC de casa (192.168.x.x), para o assistente ver erros.
 * NUNCA mandar URL de stream nem usuario/senha (as URLs tem a senha). As mensagens passam por scrub().
 */
function scrub(m) {
  m = str(m);
  m = m.replace(/https?:\/\/\S+/gi, '[url]');
  m = m.replace(/(username|password)=[^&\s]*/gi, '$1=***');
  m = m.replace(/\/(live|movie|series)\/[^\s]+/gi, '/$1/***');
  return m.substring(0, 400);
}
var DEV = /^192\.168\.|^localhost$|^127\./.test(location.hostname);
function dbg(m) {
  if (!DEV) return;
  try { var x = new XMLHttpRequest(); x.open('GET', '/log?m=' + enc(scrub(m)), true); x.send(); } catch (e) {}
}
window.onerror = function (msg, file, line) { dbg('ERRO JS: ' + msg + ' (' + str(file).split('/').pop().split('?')[0] + ':' + line + ')'); };

/* Qualidade pelo tamanho real do video (igual ao Android) */
function qualityLabel(h) {
  if (h >= 2000) return '4K';
  if (h >= 1000) return 'FULL HD';
  if (h >= 700) return 'HD';
  if (h > 0) return 'SD';
  return '';
}

function yearOf(year, release, name) {
  var m = /(19|20)\d{2}/.exec(str(year)) || /(19|20)\d{2}/.exec(str(release));
  if (m) return parseInt(m[0], 10);
  m = /\(((19|20)\d{2})\)/.exec(str(name));
  return m ? parseInt(m[1], 10) : 0;
}

function sortByName(a, b) { return a.name.localeCompare(b.name); }

/* Busca sem acento e sem maiusculas */
function fold(s) {
  s = str(s).toLowerCase();
  var from = 'áàâãäéèêëíìîïóòôõöúùûüçñ', to = 'aaaaaeeeeiiiiooooouuuucn', out = '';
  for (var i = 0; i < s.length; i++) { var p = from.indexOf(s[i]); out += p >= 0 ? to[p] : s[i]; }
  return out;
}
