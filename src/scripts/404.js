(function () {
  'use strict';

  var yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  var board = document.getElementById('board');
  if (!board) return;

  var symbols = ['404', 'STL', 'S', '02', '↺', '✦'];
  var deck = symbols.concat(symbols);

  // Fisher-Yates shuffle for a fair distribution
  for (var i = deck.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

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
  var bestMoves = null;

  try {
    var saved = window.localStorage.getItem('stlaccess404best');
    if (saved) {
      bestMoves = parseInt(saved, 10);
      if (!isNaN(bestMoves) && bestEl) {
        bestEl.textContent = bestMoves + ' moves';
      }
    }
  } catch (e) { /* storage blocked */ }

  function updateStats() {
    if (movesEl) movesEl.textContent = String(moves);
    if (pairsEl) pairsEl.textContent = pairs + '/' + symbols.length;
  }

  function finish() {
    if (msgEl) {
      msgEl.textContent = 'All pairs found. Ready for v2.';
      msgEl.classList.add('win');
    }
    if (eggEl) eggEl.classList.add('show');

    var isNewBest = bestMoves === null || moves < bestMoves;
    if (isNewBest) {
      bestMoves = moves;
      try {
        window.localStorage.setItem('stlaccess404best', String(moves));
      } catch (e) { /* storage blocked */ }
    }

    if (bestEl) {
      bestEl.textContent = bestMoves + ' moves' + (isNewBest ? ' (new best)' : '');
    }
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
      if (msgEl) {
        msgEl.textContent = pairs === symbols.length ? 'Final pair...' : 'Match found. Keep going.';
      }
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
      first.setAttribute('aria-label', 'Hidden tile ' + first.dataset.index);
      second.setAttribute('aria-label', 'Hidden tile ' + second.dataset.index);
      first = null;
      second = null;
      lock = false;
      if (msgEl) msgEl.textContent = 'Not a match. Try another.';
    }, 650);
  }

  deck.forEach(function (symbol, index) {
    var tileNum = index + 1;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile';
    btn.textContent = '?';
    btn.setAttribute('aria-label', 'Hidden tile ' + tileNum);
    btn.dataset.symbol = symbol;
    btn.dataset.index = String(tileNum);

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
      if (msgEl) msgEl.textContent = 'Pick another tile.';
      checkMatch();
    });

    board.appendChild(btn);
  });

  updateStats();

  // Type "v2" anywhere to reveal the easter egg early.
  var typed = '';
  document.addEventListener('keydown', function (event) {
    if (!event.key || event.key.length !== 1) return;
    typed = (typed + event.key).toLowerCase().slice(-2);
    if (typed === 'v2' && eggEl) eggEl.classList.add('show');
  });
})();
