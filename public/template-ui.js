(() => {
  'use strict';

  document.querySelectorAll('#year').forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });

  const toggle = document.querySelector('[data-nav-toggle]');
  const nav = document.getElementById('pillar-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const targetId = button.getAttribute('data-copy');
      const target = targetId ? document.getElementById(targetId) : null;
      if (!target || !navigator.clipboard) return;
      const original = button.textContent;
      try {
        await navigator.clipboard.writeText(target.textContent ?? '');
        button.textContent = 'Copied';
        window.setTimeout(() => {
          button.textContent = original;
        }, 1800);
      } catch {
        button.textContent = 'Copy failed';
        window.setTimeout(() => {
          button.textContent = original;
        }, 1800);
      }
    });
  });
})();
