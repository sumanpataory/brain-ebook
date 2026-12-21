pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const PDF_URL = "./free-book.pdf";
let pdfDoc = null;
let pageNum = parseInt(localStorage.getItem("lastPage") || "1", 10);
let pageRendering = false;
let pageNumPending = null;
let bookmarks = JSON.parse(localStorage.getItem("bookmarks") || "[]");
let deferredPrompt = null;

// Elements
const canvas = document.getElementById("pdf-canvas");
const ctx = canvas.getContext("2d");
const canvasWrapper = document.getElementById("canvas-wrapper");
const loadingIndicator = document.getElementById("loading-indicator");
const pageIndicator = document.getElementById("page-indicator");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const upgradeCard = document.getElementById("upgrade-card");
const bookmarkToggleBtn = document.getElementById("bookmark-toggle-btn");
const bookmarksListBtn = document.getElementById("bookmarks-list-btn");
const bookmarksModal = document.getElementById("bookmarks-modal");
const bookmarksList = document.getElementById("bookmarks-list");
const closeBookmarksBtn = document.getElementById("close-bookmarks-btn");
const themeToggleBtn = document.getElementById("theme-toggle-btn");
const installBanner = document.getElementById("install-banner");
const installBtn = document.getElementById("install-btn");
const closeInstallBtn = document.getElementById("close-install-btn");
const iosModal = document.getElementById("ios-modal");
const closeIosBtn = document.getElementById("close-ios-btn");

// Disable right-click on PDF canvas
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// Theme handling
if (localStorage.getItem("theme") === "dark") {
  document.body.classList.add("dark-mode");
  themeToggleBtn.textContent = "☀️";
}
themeToggleBtn.addEventListener("click", () => {
  document.body.classList.toggle("dark-mode");
  const isDark = document.body.classList.contains("dark-mode");
  localStorage.setItem("theme", isDark ? "dark" : "light");
  themeToggleBtn.textContent = isDark ? "☀️" : "🌙";
});

// Load PDF
pdfjsLib
  .getDocument(PDF_URL)
  .promise.then((doc) => {
    pdfDoc = doc;
    if (pageNum < 1 || pageNum > pdfDoc.numPages) {
      pageNum = 1;
    }
    loadingIndicator.classList.add("hidden");
    canvasWrapper.classList.remove("hidden");
    renderPage(pageNum);
  })
  .catch(() => {
    loadingIndicator.textContent = "Could not load free-book.pdf. Please check the file.";
  });

function renderPage(num) {
  pageRendering = true;
  pdfDoc.getPage(num).then((page) => {
    const scale = 2.0; // Sharp rendering
    const viewport = page.getViewport({ scale });
    canvas.height = viewport.height;
    canvas.width = viewport.width;

    const renderContext = {
      canvasContext: ctx,
      viewport: viewport,
    };

    page.render(renderContext).promise.then(() => {
      pageRendering = false;
      if (pageNumPending !== null) {
        renderPage(pageNumPending);
        pageNumPending = null;
      }
    });
  });

  // Update state & UI
  localStorage.setItem("lastPage", num);
  pageIndicator.textContent = `Page ${num} of ${pdfDoc.numPages}`;
  prevBtn.disabled = num <= 1;
  nextBtn.disabled = num >= pdfDoc.numPages;

  // Bookmark button state
  bookmarkToggleBtn.textContent = bookmarks.includes(num) ? "★" : "☆";

  // Show upgrade card on last page
  if (num === pdfDoc.numPages) {
    upgradeCard.classList.remove("hidden");
  } else {
    upgradeCard.classList.add("hidden");
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function queueRenderPage(num) {
  if (pageRendering) {
    pageNumPending = num;
  } else {
    renderPage(num);
  }
}

prevBtn.addEventListener("click", () => {
  if (pageNum <= 1) return;
  pageNum--;
  queueRenderPage(pageNum);
});

nextBtn.addEventListener("click", () => {
  if (!pdfDoc || pageNum >= pdfDoc.numPages) return;
  pageNum++;
  queueRenderPage(pageNum);
});

// Bookmarks
bookmarkToggleBtn.addEventListener("click", () => {
  if (bookmarks.includes(pageNum)) {
    bookmarks = bookmarks.filter((p) => p !== pageNum);
  } else {
    bookmarks.push(pageNum);
    bookmarks.sort((a, b) => a - b);
  }
  localStorage.setItem("bookmarks", JSON.stringify(bookmarks));
  bookmarkToggleBtn.textContent = bookmarks.includes(pageNum) ? "★" : "☆";
});

bookmarksListBtn.addEventListener("click", () => {
  bookmarksList.innerHTML = "";
  if (bookmarks.length === 0) {
    bookmarksList.innerHTML = "<li style='cursor:default'>No bookmarks saved yet.</li>";
  } else {
    bookmarks.forEach((p) => {
      const li = document.createElement("li");
      li.textContent = `Page ${p}`;
      li.addEventListener("click", () => {
        pageNum = p;
        queueRenderPage(pageNum);
        bookmarksModal.classList.add("hidden");
      });
      bookmarksList.appendChild(li);
    });
  }
  bookmarksModal.classList.remove("hidden");
});

closeBookmarksBtn.addEventListener("click", () => {
  bookmarksModal.classList.add("hidden");
});

// PWA Install Prompt
const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;
const isIos = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());

if (!isStandalone) {
  if (isIos) {
    installBanner.classList.remove("hidden");
  }
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (!isStandalone) {
    installBanner.classList.remove("hidden");
  }
});

installBtn.addEventListener("click", async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      installBanner.classList.add("hidden");
    }
    deferredPrompt = null;
  } else if (isIos) {
    iosModal.classList.remove("hidden");
  }
});

closeInstallBtn.addEventListener("click", () => {
  installBanner.classList.add("hidden");
});

closeIosBtn.addEventListener("click", () => {
  iosModal.classList.add("hidden");
});

// Register Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}