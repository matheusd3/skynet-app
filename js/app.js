/* Skynet TV: troca de telas e inicio do app. */
'use strict';

var App = {
  stack: [],      // telas anteriores (para o Voltar)
  cur: null,
  curName: '',

  show: function (name, params, isBack) {
    var prev = App.cur, prevName = App.curName;
    if (prev) { if (prev.leave) prev.leave(name); prev.el.classList.remove('on'); }
    var s = Screens[name];
    if (!s.el) s.init();
    App.cur = s; App.curName = name;
    s.el.classList.add('on');
    Ui.focused = null;
    dbg('tela: ' + name + (isBack ? ' (voltou)' : ''));
    s.enter(params || {}, !!isBack, prevName);
  },

  go: function (name, params) {
    if (App.cur) App.stack.push(App.curName);
    App.show(name, params, false);
  },

  /* Troca a tela sem guardar a anterior (login, inicio) */
  reset: function (name, params) {
    App.stack = [];
    App.show(name, params, false);
  },

  back: function () {
    if (App.cur && App.cur.onBack && App.cur.onBack()) return;
    var prev = App.stack.pop();
    if (!prev) return;
    App.show(prev, null, true);
  },

  onKey: function (a) {
    if (App.cur && App.cur.onKey && App.cur.onKey(a)) return;
    if (a === 'back' || a === 'stop') App.back();
  },

  onPointer: function () { if (App.cur && App.cur.onPointer) App.cur.onPointer(); },

  start: function () {
    Ui.init();
    Player.init();
    // init das telas que criam camadas proprias
    var c = Account.load();
    if (c && c.server && c.user && c.pass) {
      App.reset('splash');
      Api.creds = c;
      Api.login().then(function () { App.reset('home'); })
        .catch(function (e) { App.reset('login', { msg: e.message }); });
    } else {
      App.reset('login');
    }
    dbg('Skynet TV ' + VERSION + ' aberto. Tela ' + window.innerWidth + 'x' + window.innerHeight);
  }
};

App.start();
