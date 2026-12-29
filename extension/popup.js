const DEFAULTS = { enabled: true, showOriginal: false };
const inputs = Object.keys(DEFAULTS).map((key) => document.getElementById(key));
const sync = () => { document.getElementById('showOriginal').disabled = !document.getElementById('enabled').checked; };

chrome.storage.sync.get(DEFAULTS).then((settings) => {
  for (const input of inputs) {
    input.checked = settings[input.id];
    input.addEventListener('change', () => {
      sync();
      chrome.storage.sync.set({ [input.id]: input.checked });
    });
  }
  sync();
});
