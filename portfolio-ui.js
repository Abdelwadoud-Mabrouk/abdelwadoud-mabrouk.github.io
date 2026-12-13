/* Kleine, gemeinsame Bedienlogik für die Angular-Seiten und die Offline-Datei.
   Das Markup enthält Inhalte und Standardwerte bereits vor der Initialisierung. */
(function initPortfolio() {
  'use strict';
  // Beim Entwicklungsserver kann Angular die Kopfzeile erst nach diesem Skript einfügen.
  if (!document.querySelector('[data-theme-button]')) {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[data-theme-button]')) return;
      observer.disconnect();
      initPortfolio();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return;
  }
  const root = document.documentElement;
  const singleFile = document.body.hasAttribute('data-single-file');
  const menuButton = document.querySelector('[data-menu-button]');
  const menu = document.getElementById('hauptnavigation');
  const themeButton = document.querySelector('[data-theme-button]');
  const en = root.lang === 'en';
  const langLink = document.querySelector('[data-language]');
  if (langLink && !singleFile) {
    const path = location.pathname.replace(/^\/en(?=\/|$)/, '') || '/';
    const updateLanguage = () => { langLink.href = (en ? '' : '/en') + path + location.hash; };
    updateLanguage();
    window.addEventListener('hashchange', updateLanguage);
  }
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  let pendingScroll = false;
  const homeTitle = document.title;

  function darkMode() {
    return root.dataset.theme ? root.dataset.theme === 'dark' : systemTheme.matches;
  }

  function syncTheme() {
    const dark = darkMode();
    themeButton.setAttribute('aria-pressed', String(dark));
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).backgroundColor;
  }

  function setMenu(open, restoreFocus = false) {
    menu.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', en ? (open ? 'Close menu' : 'Open menu') : (open ? 'Menü schließen' : 'Menü öffnen'));
    if (restoreFocus) menuButton.focus();
  }

  function visibleContent() {
    return singleFile ? document.querySelector('[data-view]:not([hidden])') : document.querySelector('main');
  }

  // Der aktuelle Abschnitt richtet sich nach der Unterkante der fixierten Kopfzeile.
  function syncNavigation() {
    const view = visibleContent();
    if (!view) return;
    let active = view.querySelector('[data-section]')?.dataset.section || 'start';
    const sections = [...view.querySelectorAll('[data-section]'), document.querySelector('footer')];
    const boundary = document.querySelector('header').getBoundingClientRect().bottom + 56;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= boundary) active = section.dataset.section;
    }
    if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 3) {
      active = 'kontakt';
    }
    for (const link of document.querySelectorAll('[data-nav]')) {
      if (link.dataset.nav === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function requestNavigationUpdate() {
    if (pendingScroll) return;
    pendingScroll = true;
    requestAnimationFrame(() => { pendingScroll = false; syncNavigation(); });
  }

  function openLinkedNote() {
    const note = document.querySelector('details.project-note:target');
    if (note) note.open = true;
  }

  function updateDemo(box) {
    const select = box.querySelector('[data-choice]');
    const option = select.selectedOptions[0];
    let answer = option.dataset.result;
    let detail = option.dataset.detail;
    // Dieselbe Bewertungsregel wie im Python-Projekt, hier an zwei kleinen Beispielanfragen.
    if (box.dataset.demo === 'rides') {
      const approach = Number(box.querySelector('[data-approach]').value);
      box.querySelector('[data-approach-value]').textContent = String(approach);
      const timeA = 8 + approach;
      const timeB = 5 + 2;
      const rateA = 8 / timeA;
      const rateB = 5 / timeB;
      const format = value => value.toLocaleString(en ? 'en-GB' : 'de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2});
      box.querySelector('[data-rates]').textContent = 'A = 8 / ' + timeA + ' ≈ ' + format(rateA) + ' · B = 5 / ' + timeB + ' ≈ ' + format(rateB);
      if (select.selectedIndex === 1) {
        const winner = rateA > rateB ? 'A' : 'B';
        answer = en ? 'Ride ' + winner + ' wins.' : 'Fahrt ' + winner + ' hat Vorrang.';
        detail = en ? 'A takes ' + timeA + ' time units, B takes 7. ' + winner + ' earns more points per time unit.'
          : 'A dauert ' + timeA + ' Zeiteinheiten, B dauert 7. ' + winner + ' bringt mehr Punkte pro Zeiteinheit.';
      }
    }
    box.querySelector('[data-answer]').textContent = answer;
    box.querySelector('[data-explanation]').textContent = detail;
  }

  // Die Offline-Datei nutzt für lokale Direktlinks den URL-Hash.
  function routeOffline(initial = false) {
    if (!singleFile) return;
    let hash;
    try { hash = decodeURIComponent(location.hash.slice(1)); } catch { hash = ''; }
    const target = document.getElementById(hash || 'start');
    const page = target?.closest('[data-view]') || document.querySelector(hash && !target ? '[data-view="404"]' : '[data-view="start"]');
    for (const panel of document.querySelectorAll('[data-view]')) panel.hidden = panel !== page;
    document.title = page.dataset.title || homeTitle;
    setMenu(false);
    if (!initial || hash) {
      const destination = target?.matches('[data-view]') ? target.querySelector('h1') : target;
      if (destination) {
        if (!destination.hasAttribute('tabindex')) destination.tabIndex = -1;
        destination.focus({ preventScroll: true });
        destination.scrollIntoView({ block: 'start', behavior: 'instant' });
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }
    requestNavigationUpdate();
  }

  function attachEmbeddedFiles() {
    const block = document.getElementById('embedded-files');
    if (!block) return;
    const files = JSON.parse(block.textContent);
    const images = new Map();
    for (const img of document.querySelectorAll('img[data-file]')) {
      const key = img.dataset.file;
      if (!images.has(key)) images.set(key, 'data:' + files[key].type + ';base64,' + files[key].data);
      img.src = images.get(key);
    }
    // Das PDF erst beim ersten Download dekodieren, Bild- und Textanzeige bleiben leicht.
    let resumeUrl;
    for (const link of document.querySelectorAll('a[data-file]')) {
      link.addEventListener('click', () => {
        if (!resumeUrl) {
          const file = files[link.dataset.file];
          const raw = atob(file.data);
          const bytes = Uint8Array.from(raw, char => char.charCodeAt(0));
          resumeUrl = URL.createObjectURL(new Blob([bytes], {type: file.type}));
        }
        link.href = resumeUrl;
      });
    }
  }

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('[data-theme-button]')) {
      root.dataset.theme = darkMode() ? 'light' : 'dark';
      try { localStorage.setItem('am-portfolio-theme', root.dataset.theme); } catch { /* Einstellung gilt in diesem Fenster. */ }
      syncTheme();
      return;
    }
    if (target.closest('[data-reset-theme]')) {
      try { localStorage.removeItem('am-portfolio-theme'); } catch { /* Speicher ist optional. */ }
      delete root.dataset.theme;
      syncTheme();
      target.closest('article').querySelector('[data-theme-status]').textContent = en ? 'Using your system theme.' : 'Die Anzeige folgt wieder der Systemeinstellung.';
      return;
    }
    if (target.closest('[data-menu-button]')) {
      const open = menuButton.getAttribute('aria-expanded') !== 'true';
      setMenu(open);
      if (open && event.detail === 0) menu.querySelector('a').focus();
      return;
    }
    if (!target.closest('.masthead') || target.closest('a')) setMenu(false);
    if (target.closest('[data-skip], [data-top]')) {
      event.preventDefault();
      const main = document.querySelector('main');
      main.focus({preventScroll:true});
      if (target.closest('[data-top]')) window.scrollTo({top: 0});
      else main.scrollIntoView();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') document.body.classList.add('hide-theme-tip');
    if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') setMenu(false, true);
  });
  themeButton.addEventListener('pointerenter', () => document.body.classList.remove('hide-theme-tip'));
  themeButton.addEventListener('focus', () => document.body.classList.remove('hide-theme-tip'));
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.masthead')) setMenu(false);
  });
  document.addEventListener('change', event => {
    if (event.target.matches('[data-choice]')) updateDemo(event.target.closest('[data-demo]'));
  });
  document.addEventListener('input', event => {
    if (event.target.matches('[data-approach]')) updateDemo(event.target.closest('[data-demo]'));
  });
  const desktop = matchMedia('(min-width: 1000px)');
  desktop.addEventListener('change', () => setMenu(false));
  systemTheme.addEventListener('change', syncTheme);
  window.addEventListener('scroll', requestNavigationUpdate, { passive: true });
  window.addEventListener('resize', requestNavigationUpdate);
  window.addEventListener('pageshow', () => { syncTheme(); requestNavigationUpdate(); });
  window.addEventListener('hashchange', openLinkedNote);
  if (singleFile) window.addEventListener('hashchange', () => routeOffline());

  root.classList.add('has-ui');
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('section-enter');
        observer.unobserve(entry.target);
      }
    });
    for (const section of document.querySelectorAll('main section[data-section]:not(.hero)')) observer.observe(section);
  }
  attachEmbeddedFiles();
  openLinkedNote();
  routeOffline(true);
  syncTheme();
  requestNavigationUpdate();
})();
