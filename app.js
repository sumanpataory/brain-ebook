/**
 * Brain Exercise eBook Reader — Phase 1 (Free Preview)
 * Complete, self-healing app.js with wait/retry logic for mobile PWAs.
 * Ready for Phase 2 (Supabase Auth + Private Paid PDF + Gumroad unlock).
 */

const CONFIG = {
  // Phase 1: Public free preview PDF (relative path for GitHub Pages subpath safety)
  FREE_PDF_URL: './free-book.pdf',
  // Phase 2 placeholders (ready for Supabase + Gumroad integration)
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  GUMROAD_PRODUCT_URL: '',
  // localStorage keys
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

// DOM References (safe lookup)
const el = {
  canvas: null,
  canvasWrapper: null,
  loadingState: null,
  errorState: null,
  upsellCard: null,
  prevBtn: null,
  nextBtn: null,
  pageIndicator: null,
  bookmarkToggleBtn: null,
  bookmarksDrawerBtn: null,
  bookmarksModal: null,
  bookmarksList: null,
  themeToggleBtn: null,
  sunIcon: null,
  moonIcon: null,
  themeColorMeta: null,
  installBanner: null,
  installBtn: null,
  dismissInstallBtn: null,
  iosInstallModal: null,
};

function cacheDomElements() {
  el.canvas = document.getElementById('pdf-canvas');
  el.canvasWrapper = document.getElementById('canvas-wrapper');
  el.loadingState = document.getElementById('loading-state');
  el.errorState = document.getElementById('error-state');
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

/* ==========================================================================
   Initialization
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  cacheDomElements();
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

/* ==========================================================================
   PDF.js Loading & Rendering (With Wait & Auto-Retry)
   ========================================================================== */
async function resolveBookSource() {
  // Phase 2 hook:
  // If user is authenticated via Supabase and has purchased the full book,
  // return a short-lived signed URL for the private paid PDF here.
  return CONFIG.FREE_PDF_URL;
}

async function waitForPdfJs(maxRetries = 30, delay = 250) {
  for (let i = 0; i < maxRetries; i++) {
    if (typeof pdfjsLib !== 'undefined') {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return false;
}

async function initPdfJs() {
  if (el.loadingState) el.loadingState.hidden = false;
  if (el.errorState) el.errorState.hidden = true;

  // Wait for PDF.js CDN to finish loading before initializing
  const isLoaded = await waitForPdfJs();
  if (!isLoaded) {
    console.error('PDF.js failed to load in time.');
    showError();
    return;
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  try {
    const bookUrl = await resolveBookSource();
    const loadingTask = pdfjsLib.getDocument({
      url: bookUrl,
      disableAutoFetch: false,
      disableStream: false,
    });

    state.pdfDoc = await loadingTask.promise;
    state.totalPages = state.pdfDoc.numPages;

    // Clear retry flag on success
    sessionStorage.removeItem('pdf_retried');

    // Restore last read page if valid
    const savedPage = parseInt(localStorage.getItem(CONFIG.STORAGE_LAST_PAGE), 10);
    if (!Number.isNaN(savedPage) && savedPage >= 1 && savedPage <= state.totalPages) {
      state.currentPage = savedPage;
    } else {
      state.currentPage = 1;
    }

    if (el.loadingState) el.loadingState.hidden = true;
    if (el.canvasWrapper) el.canvasWrapper.hidden = false;
    renderPage(state.currentPage);
  } catch (error) {
    console.error('Error loading PDF:', error);
    // Auto-retry once after 1 second if the initial network request stalls
    if (!sessionStorage.getItem('pdf_retried')) {
      sessionStorage.setItem('pdf_retried', 'true');
      setTimeout(() => initPdfJs(), 1000);
    } else {
      sessionStorage.removeItem('pdf_retried');
      showError();
    }
  }
}

function showError() {
  if (el.loadingState) el.loadingState.hidden = true;
  if (el.canvasWrapper) el.canvasWrapper.hidden = true;
  if (el.errorState) el.errorState.hidden = false;
}

async function renderPage(pageNum) {
  if (!state.pdfDoc || !el.canvas) return;

  state.isRendering = true;
  try {
    const page = await state.pdfDoc.getPage(pageNum);

    // Responsive scaling for mobile & desktop with sharp HiDPI rendering
    const containerWidth = Math.min(window.innerWidth - 24, 800);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const cssScale = containerWidth / unscaledViewport.width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const viewport = page.getViewport({ scale: cssScale * dpr });
    const ctx = el.canvas.getContext('2d');

    el.canvas.width = Math.floor(viewport.width);
    el.canvas.height = Math.floor(viewport.height);
    el.canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
    el.canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    // Save progress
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
  if (el.pageIndicator) {
    el.pageIndicator.textContent = `Page ${state.currentPage} of ${state.totalPages}`;
  }
  if (el.prevBtn) el.prevBtn.disabled = state.currentPage <= 1;
  if (el.nextBtn) el.nextBtn.disabled = state.currentPage >= state.totalPages;

  // Bookmark button state
  if (el.bookmarkToggleBtn) {
    const isSaved = state.bookmarks.includes(state.currentPage);
    el.bookmarkToggleBtn.classList.toggle('is-bookmarked', isSaved);
    el.bookmarkToggleBtn.setAttribute(
      'aria-label',
      isSaved ? 'Remove bookmark' : 'Bookmark this page'
    );
  }

  // Show Paid Preview Upsell Card on the last page
  if (el.upsellCard) {
    el.upsellCard.hidden = state.currentPage !== state.totalPages;
  }
}

/* ==========================================================================
   Disable Right-Click / Context Menu on Canvas
   ========================================================================== */
function initCanvasProtection() {
  if (el.canvasWrapper) {
    el.canvasWrapper.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  if (el.canvas) {
    el.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

/* ==========================================================================
   Navigation & Resize Events
   ========================================================================== */
function bindEvents() {
  if (el.prevBtn) {
    el.prevBtn.addEventListener('click', () => {
      if (state.currentPage > 1) {
        queueRenderPage(state.currentPage - 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  if (el.nextBtn) {
    el.nextBtn.addEventListener('click', () => {
      if (state.currentPage < state.totalPages) {
        queueRenderPage(state.currentPage + 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  // Keyboard arrow navigation
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' && el.prevBtn) el.prevBtn.click();
    if (e.key === 'ArrowRight' && el.nextBtn) el.nextBtn.click();
  });

  // Responsive re-render on orientation change / resize
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.pdfDoc) renderPage(state.currentPage);
    }, 200);
  });

  // Bookmarks
  if (el.bookmarkToggleBtn) {
    el.bookmarkToggleBtn.addEventListener('click', toggleCurrentBookmark);
  }
  if (el.bookmarksDrawerBtn && el.bookmarksModal) {
    el.bookmarksDrawerBtn.addEventListener('click', () => {
      renderBookmarksList();
      el.bookmarksModal.hidden = false;
    });
  }

  // Theme toggle
  if (el.themeToggleBtn) {
    el.themeToggleBtn.addEventListener('click', toggleTheme);
  }
}

/* ==========================================================================
   Bookmarks (localStorage)
   ========================================================================== */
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
  if (!el.bookmarksList) return;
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
      if (el.bookmarksModal) el.bookmarksModal.hidden = true;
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

/* ==========================================================================
   Theme Toggle (Light / Dark)
   ========================================================================== */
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
  if (el.sunIcon) el.sunIcon.hidden = isDark;
  if (el.moonIcon) el.moonIcon.hidden = !isDark;
  if (el.themeColorMeta) {
    el.themeColorMeta.setAttribute('content', isDark ? '#181b21' : '#0f766e');
  }
}

/* ==========================================================================
   Add to Home Screen (Android Chrome + iOS Safari)
   ========================================================================== */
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
  if (!el.installBanner) return;

  if (isStandalone() || localStorage.getItem(CONFIG.STORAGE_INSTALL_DISMISSED) === 'true') {
    el.installBanner.hidden = true;
    return;
  }

  // Android / Chrome native prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    el.installBanner.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    el.installBanner.hidden = true;
    state.deferredInstallPrompt = null;
  });

  if (el.installBtn) {
    el.installBtn.addEventListener('click', async () => {
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        const { outcome } = await state.deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
          el.installBanner.hidden = true;
        }
        state.deferredInstallPrompt = null;
      } else if (isIos() && el.iosInstallModal) {
        el.iosInstallModal.hidden = false;
      } else if (el.iosInstallModal) {
        el.iosInstallModal.hidden = false;
      }
    });
  }

  if (el.dismissInstallBtn) {
    el.dismissInstallBtn.addEventListener('click', () => {
      el.installBanner.hidden = true;
      localStorage.setItem(CONFIG.STORAGE_INSTALL_DISMISSED, 'true');
    });
  }
}

/* ==========================================================================
   Modal Helpers
   ========================================================================== */
function initModals() {
  document.querySelectorAll('[data-close-modal]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const targetId = trigger.getAttribute('data-close-modal');
      const modal = document.getElementById(targetId);
      if (modal) modal.hidden = true;
    });
  });
}
