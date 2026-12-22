async function waitForPdfJs(maxRetries = 20, delay = 250) {
  for (let i = 0; i < maxRetries; i++) {
    if (typeof pdfjsLib !== 'undefined') {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  return false;
}

async function initPdfJs() {
  el.loadingState.hidden = false;
  el.errorState.hidden = true;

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
