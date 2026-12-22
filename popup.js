chrome.storage.local.get({ mode: 'en' }).then(({ mode }) => {
  document.querySelector(`[value="${mode}"]`).checked = true;
});
document.addEventListener('change', (e) => chrome.storage.local.set({ mode: e.target.value }));
