(() => {
  'use strict';

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');
  let toastTimer;

  function showToast(msg) {
    if (!toast || !toastMsg) return;
    toastMsg.textContent = msg;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  function triggerBookmark() {
    const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.platform || '');
    const key = isMac ? '⌘+D' : 'Ctrl+D';

    try {
      const win = window;
      if (win.sidebar && typeof win.sidebar.addPanel === 'function') {
        win.sidebar.addPanel(document.title, window.location.href, '');
        showToast('Bookmark added');
        return;
      }
      if (win.external && 'AddFavorite' in win.external) {
        win.external.AddFavorite(window.location.href, document.title);
        showToast('Bookmark added');
        return;
      }
    } catch {
      /* ignore */
    }

    showToast(`Press ${key} to bookmark this page`);
  }

  document.querySelectorAll('[data-bookmark-btn]').forEach((btn) => {
    btn.addEventListener('click', triggerBookmark);
  });

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealEls = document.querySelectorAll('.reveal');

  // Progressive enhancement: if this script fails to load, CSS keeps content visible.
  if (reduce || !('IntersectionObserver' in window)) {
    return;
  }

  revealEls.forEach((el) => el.classList.add('pending'));

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('pending');
          entry.target.classList.add('visible');
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
  );

  revealEls.forEach((el) => io.observe(el));
})();
