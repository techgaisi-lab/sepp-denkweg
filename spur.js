// Schreibt mit, was der Originalcode tut: jeden Funktionsaufruf und jeden Mustervergleich, in echter Reihenfolge.
(function () {
  'use strict';
  var cur = null, copy = function (v) { return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; };
  window.SeppTrace = function (name, fn) {
    return function () {
      if (!cur) return fn.apply(this, arguments);
      var up = cur, node = { fn: name, args: Array.prototype.map.call(arguments, copy), kids: [] };
      up.kids.push(node); cur = node;
      try { var r = fn.apply(this, arguments); node.ret = copy(r); return r; } finally { cur = up; }
    };
  };
  window.seppSpur = function (fn) {
    var real = RegExp.prototype.exec, root = { fn: '', args: [], kids: [] };
    cur = root;
    RegExp.prototype.exec = function (s) {
      var m = real.call(this, s);
      if (cur) cur.kids.push({ re: this.source, input: String(s), hit: m ? m[0].trim() : null });
      return m;
    };
    try { root.ret = fn(); } finally { RegExp.prototype.exec = real; cur = null; }
    return root;
  };
})();
