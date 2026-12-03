  (function () {
    'use strict';

    // Year
    var yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    // Toast
    var toast = document.getElementById('toast');
    var toastMsg = document.getElementById('toastMsg');
    var toastTimer = null;
    function showToast(msg) {
      if (!toast || !toastMsg) return;
      toastMsg.textContent = msg;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toast.classList.remove('show');
      }, 2800);
    }

    // Bookmark helper
    function triggerBookmark() {
      var isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform || '');
      var key = isMac ? '⌘+D' : 'Ctrl+D';
      // Try native bookmark dialog where supported
      try {
        if (window.sidebar && window.sidebar.addPanel) {
          window.sidebar.addPanel(document.title, location.href, '');
          showToast('Bookmark added');
          return;
        }
        if (window.external && ('AddFavorite' in window.external)) {
          window.external.AddFavorite(location.href, document.title);
          showToast('Bookmark added');
          return;
        }
      } catch (e) { /* ignore */ }

      showToast('Press ' + key + ' to bookmark this page');
    }

    var b1 = document.getElementById('bookmarkBtn');
    var b2 = document.getElementById('bookmarkBtn2');
    if (b1) b1.addEventListener('click', triggerBookmark);
    if (b2) b2.addEventListener('click', triggerBookmark);

    // Reveal on scroll (respects reduced motion)
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var items = document.querySelectorAll('.reveal');
    if (reduce || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in'); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      items.forEach(function (el) { io.observe(el); });
    }
  })();
