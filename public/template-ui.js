(() => {
  'use strict';

  document.querySelectorAll('#year').forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });

  const toggle = document.querySelector('[data-nav-toggle]');
  const nav = document.getElementById('primary-nav');
  if (toggle && nav) {
    const setNavOpen = (open) => {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    };

    toggle.addEventListener('click', () => {
      setNavOpen(!nav.classList.contains('is-open'));
    });

    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setNavOpen(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setNavOpen(false);
        toggle.focus();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 760) setNavOpen(false);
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
