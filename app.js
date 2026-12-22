/**
 * Success Rewired — Brain Exercise eBook Reader
 * High-DPI rendering enabled so text & images stay sharp when zoomed.
 */

const CONFIG = {
  FREE_PDF_URL: './free-book.pdf',
  STORAGE_LAST_PAGE: 'brain_ebook_last_page',
  STORAGE_BOOKMARKS: 'brain_ebook_bookmarks',
  STORAGE_THEME: 'brain_ebook_theme',
  STORAGE_INSTALL_DISMISSED: 'brain_ebook_install_dismissed',
};

const state = {
  pdfDoc: null,
  currentPage: 1,
  totalPages: 0,
  isRendering: false,
  pendingPage: null,
  deferredInstallPrompt: null,
  bookmarks: [],
};

const el = {};

function cacheElements() {
  el.canvas = document.getElementById('pdf-canvas');
  el.canvasWrapper = document.getElementById('canvas-wrapper');
  el.loadingState = document.getElementById('loading-state');
  el.errorState = document.getElementById('error-state');
  el.errorMessage = document.getElementById('error-message');
  el.retryBtn = document.getElementById('retry-btn');
  el.upsellCard = document.getElementById('upsell-card');
  el.prevBtn = document.getElementById('prev-page-btn');
  el.nextBtn = document.getElementById('next-page-btn');
  el.pageIndicator = document.getElementById('page-indicator');
  el.bookmarkToggleBtn = document.getElementById('bookmark-toggle-btn');
  el.bookmarksDrawerBtn = document.getElementById('bookmarks-drawer-btn');
  el.bookmarksModal = document.getElementById('bookmarks-modal');
  el.bookmarksList = document.getElementById('bookmarks-list');
  el.themeToggleBtn = document.getElementById('theme-toggle-btn');
  el.sunIcon = document.getElementById('theme-icon-sun');
  el.moonIcon = document.getElementById('theme-icon-moon');
  el.themeColorMeta = document.getElementById('theme-color-meta');
  el.installBanner = document.getElementById('install-banner');
  el.installBtn = document.getElementById('install-btn');
  el.dismissInstallBtn = document.getElementById('dismiss-install-btn');
  el.iosInstallModal = document.getElementById('ios-install-modal');
}

document.addEventListener('DOMContentLoaded', () => {
  cacheElements();
  initTheme();
  loadBookmarks();
  initInstallBanner();
  initModals();
  initCanvasProtection();
  bindEvents();
  registerServiceWorker();
  initPdfJs();
});

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js')
        .catch((err) => console.warn('Service Worker registration failed:', err));
    });
  }
}

async function waitForPdfJs(maxRetries = 30, delay = 200) {
  for (let i = 0; i < maxRetries; i++) {
    if (typeof pdfjsLib !== 'undefined') return true;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return false;
}

async function initPdfJs() {
  el.loadingState.hidden = false;
  el.errorState.hidden = true;
  el.canvasWrapper.hidden = true;

  const isLoaded = await waitForPdfJs();
  if (!isLoaded) {
    showError('PDF viewer engine failed to load. Please check your internet connection.');
    return;
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  try {
    const loadingTask = pdfjsLib.getDocument({
      url: CONFIG.FREE_PDF_URL,
      disableAutoFetch: false,
      disableStream: false,
    });

    state.pdfDoc = await loadingTask.promise;
    state.totalPages = state.pdfDoc.numPages;

    sessionStorage.removeItem('pdf_retried');

    const savedPage = parseInt(localStorage.getItem(CONFIG.STORAGE_LAST_PAGE), 10);
    if (!Number.isNaN(savedPage) && savedPage >= 1 && savedPage <= state.totalPages) {
      state.currentPage = savedPage;
    } else {
      state.currentPage = 1;
    }

    el.loadingState.hidden = true;
    el.canvasWrapper.hidden = false;
    renderPage(state.currentPage);
  } catch (error) {
    console.error('Error loading PDF:', error);
    if (!sessionStorage.getItem('pdf_retried')) {
      sessionStorage.setItem('pdf_retried', 'true');
      setTimeout(() => initPdfJs(), 1000);
    } else {
      sessionStorage.removeItem('pdf_retried');
      showError('Unable to load ./free-book.pdf. Please try again.');
    }
  }
}

function showError(msg) {
  el.loadingState.hidden = true;
  el.canvasWrapper.hidden = true;
  el.errorState.hidden = false;
  if (el.errorMessage && msg) {
    el.errorMessage.textContent = msg;
  }
}

async function renderPage(pageNum) {
  if (!state.pdfDoc) return;

  state.isRendering = true;
  try {
    const page = await state.pdfDoc.getPage(pageNum);
    const containerWidth = Math.min(window.innerWidth - 12, 820);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const cssScale = containerWidth / unscaledViewport.width;

    // Render at high resolution (3x–4x) so text & images stay sharp when zoomed
    const dpr = window.devicePixelRatio || 1;
    const renderQuality = Math.min(Math.max(dpr * 2, 3), 4);

    const viewport = page.getViewport({ scale: cssScale * renderQuality });
    const ctx = el.canvas.getContext('2d');

    el.canvas.width = Math.floor(viewport.width);
    el.canvas.height = Math.floor(viewport.height);
    el.canvas.style.width = `${Math.floor(viewport.width / renderQuality)}px`;
    el.canvas.style.height = `${Math.floor(viewport.height / renderQuality)}px`;

    await page.render({ canvasContext: ctx, viewport }).promise;

    localStorage.setItem(CONFIG.STORAGE_LAST_PAGE, String(pageNum));
    updateUIControls();
  } catch (err) {
    console.error('Failed to render page:', err);
  } finally {
    state.isRendering = false;
    if (state.pendingPage !== null) {
      const next = state.pendingPage;
      state.pendingPage = null;
      renderPage(next);
    }
  }
}

function queueRenderPage(pageNum) {
  if (pageNum < 1 || pageNum > state.totalPages) return;
  state.currentPage = pageNum;
  if (state.isRendering) {
    state.pendingPage = pageNum;
  } else {
    renderPage(pageNum);
  }
}

function updateUIControls() {
  el.pageIndicator.textContent = `Page ${state.currentPage} of ${state.totalPages}`;
  el.prevBtn.disabled = state.currentPage <= 1;
  el.nextBtn.disabled = state.currentPage >= state.totalPages;

  const isSaved = state.bookmarks.includes(state.currentPage);
  el.bookmarkToggleBtn.classList.toggle('is-bookmarked', isSaved);
  el.bookmarkToggleBtn.setAttribute(
    'aria-label',
    isSaved ? 'Remove bookmark' : 'Bookmark this page'
  );

  el.upsellCard.hidden = state.currentPage !== state.totalPages;
}

function initCanvasProtection() {
  el.canvasWrapper.addEventListener('contextmenu', (e) => e.preventDefault());
  el.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

function bindEvents() {
  el.retryBtn.addEventListener('click', initPdfJs);

  el.prevBtn.addEventListener('click', () => {
    if (state.currentPage > 1) {
      queueRenderPage(state.currentPage - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  el.nextBtn.addEventListener('click', () => {
    if (state.currentPage < state.totalPages) {
      queueRenderPage(state.currentPage + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') el.prevBtn.click();
    if (e.key === 'ArrowRight') el.nextBtn.click();
  });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.pdfDoc) renderPage(state.currentPage);
    }, 200);
  });

  el.bookmarkToggleBtn.addEventListener('click', toggleCurrentBookmark);
  el.bookmarksDrawerBtn.addEventListener('click', () => {
    renderBookmarksList();
    el.bookmarksModal.hidden = false;
  });

  el.themeToggleBtn.addEventListener('click', toggleTheme);
}

function loadBookmarks() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_BOOKMARKS);
    const parsed = raw ? JSON.parse(raw) : [];
    state.bookmarks = Array.isArray(parsed) ? parsed : [];
  } catch {
    state.bookmarks = [];
  }
}

function saveBookmarks() {
  state.bookmarks.sort((a, b) => a - b);
  localStorage.setItem(CONFIG.STORAGE_BOOKMARKS, JSON.stringify(state.bookmarks));
}

function toggleCurrentBookmark() {
  if (!state.totalPages) return;
  const idx = state.bookmarks.indexOf(state.currentPage);
  if (idx === -1) {
    state.bookmarks.push(state.currentPage);
  } else {
    state.bookmarks.splice(idx, 1);
  }
  saveBookmarks();
  updateUIControls();
}

function renderBookmarksList() {
  el.bookmarksList.innerHTML = '';

  if (state.bookmarks.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'text-muted';
    empty.textContent = 'No bookmarks yet. Tap the bookmark icon in the top bar to save a page.';
    el.bookmarksList.appendChild(empty);
    return;
  }

  state.bookmarks.forEach((pageNum) => {
    const row = document.createElement('div');
    row.className = 'bookmark-item';

    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'bookmark-item__jump';
    jumpBtn.textContent = `Page ${pageNum}`;
    jumpBtn.addEventListener('click', () => {
      queueRenderPage(pageNum);
      el.bookmarksModal.hidden = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-icon btn-icon--subtle';
    removeBtn.setAttribute('aria-label', `Remove bookmark for page ${pageNum}`);
    removeBtn.textContent = '✕';
    removeBtn.addEventListener('click', () => {
      state.bookmarks = state.bookmarks.filter((p) => p !== pageNum);
      saveBookmarks();
      updateUIControls();
      renderBookmarksList();
    });

    row.appendChild(jumpBtn);
    row.appendChild(removeBtn);
    el.bookmarksList.appendChild(row);
  });
}

function initTheme() {
  const saved = localStorage.getItem(CONFIG.STORAGE_THEME) || 'light';
  applyTheme(saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  localStorage.setItem(CONFIG.STORAGE_THEME, next);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const isDark = theme === 'dark';
  el.sunIcon.hidden = isDark;
  el.moonIcon.hidden = !isDark;
  el.themeColorMeta.setAttribute('content', isDark ? '#181b21' : '#0f766e');
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function initInstallBanner() {
  if (isStandalone() || localStorage.getItem(CONFIG.STORAGE_INSTALL_DISMISSED) === 'true') {
    el.installBanner.hidden = true;
    return;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    el.installBanner.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    el.installBanner.hidden = true;
    state.deferredInstallPrompt = null;
  });

  el.installBtn.addEventListener('click', async () => {
    if (state.deferredInstallPrompt) {
      state.deferredInstallPrompt.prompt();
      const { outcome } = await state.deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        el.installBanner.hidden = true;
      }
      state.deferredInstallPrompt = null;
    } else if (isIos()) {
      el.iosInstallModal.hidden = false;
    } else {
      el.iosInstallModal.hidden = false;
    }
  });

  el.dismissInstallBtn.addEventListener('click', () => {
    el.installBanner.hidden = true;
    localStorage.setItem(CONFIG.STORAGE_INSTALL_DISMISSED, 'true');
  });
}

function initModals() {
  document.querySelectorAll('[data-close-modal]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const targetId = trigger.getAttribute('data-close-modal');
      const modal = document.getElementById(targetId);
      if (modal) modal.hidden = true;
    });
  });
}