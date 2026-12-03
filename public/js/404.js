  (function () {
    'use strict';

    var yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    var symbols = ['404', 'STL', 'S', '02', '↺', '✦'];
    var deck = symbols.concat(symbols).sort(function () { return Math.random() - 0.5; });

    var board = document.getElementById('board');
    var movesEl = document.getElementById('moves');
    var pairsEl = document.getElementById('pairs');
    var bestEl = document.getElementById('best');
    var msgEl = document.getElementById('game-msg');
    var eggEl = document.getElementById('egg');

    var first = null;
    var second = null;
    var lock = false;
    var moves = 0;
    var pairs = 0;

    try {
      var saved = window.localStorage.getItem('stlaccess404best');
      if (saved) bestEl.textContent = saved + ' moves';
    } catch (e) { /* storage blocked */ }

    function updateStats() {
      movesEl.textContent = String(moves);
      pairsEl.textContent = pairs + '/' + symbols.length;
    }

    function finish() {
      msgEl.textContent = 'All pairs found. The missing files are safe again.';
      msgEl.classList.add('win');
      eggEl.classList.add('show');

      var shouldSave = false;
      try {
        var saved = window.localStorage.getItem('stlaccess404best');
        if (!saved || moves < parseInt(saved, 10)) {
          window.localStorage.setItem('stlaccess404best', String(moves));
          shouldSave = true;
        }
      } catch (e) { /* storage blocked */ }

      bestEl.textContent = moves + ' moves' + (shouldSave ? ' (new best)' : '');
    }

    function checkMatch() {
      if (!first || !second) return;
      lock = true;
      moves += 1;
      updateStats();

      if (first.dataset.symbol === second.dataset.symbol) {
        first.classList.add('matched');
        second.classList.add('matched');
        first.disabled = true;
        second.disabled = true;
        pairs += 1;
        updateStats();
        msgEl.textContent = pairs === symbols.length ? 'Final pair...' : 'Match found. Keep going.';
        first = null;
        second = null;
        lock = false;
        if (pairs === symbols.length) finish();
        return;
      }

      window.setTimeout(function () {
        first.classList.remove('flipped');
        second.classList.remove('flipped');
        first.textContent = '?';
        second.textContent = '?';
        first = null;
        second = null;
        lock = false;
        msgEl.textContent = 'Not a match. Try another.';
      }, 650);
    }

    deck.forEach(function (symbol, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile';
      btn.textContent = '?';
      btn.setAttribute('aria-label', 'Hidden tile ' + (index + 1));
      btn.dataset.symbol = symbol;

      btn.addEventListener('click', function () {
        if (lock || btn.classList.contains('flipped') || btn.classList.contains('matched')) return;
        if (!first) {
          first = btn;
        } else {
          second = btn;
        }
        btn.classList.add('flipped');
        btn.textContent = symbol;
        btn.setAttribute('aria-label', 'Revealed tile: ' + symbol);
        msgEl.textContent = 'Pick another tile.';
        checkMatch();
      });

      board.appendChild(btn);
    });

    updateStats();

    // Konami-style shortcut: type V2 anywhere to reveal the egg early.
    var typed = '';
    document.addEventListener('keydown', function (event) {
      typed = (typed + event.key).toLowerCase().slice(-2);
      if (typed === 'v2') eggEl.classList.add('show');
    });
  })();
