(function () {
  'use strict';

  // Presentation shim: renders the platform under its public brand names.
  // Source files keep the wire names UnoAuth/UnoShield so that SDK identifiers,
  // storage keys, API paths and download filenames continue to resolve.
  function translateText(str) {
    if (!str) return str;
    let out = str;
    if (out.indexOf('UnoAuth') !== -1) out = out.split('UnoAuth').join('LarpAuth');
    if (out.indexOf('UnoShield') !== -1) out = out.split('UnoShield').join('LarpShield');
    return out;
  }

  function processNode(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      const orig = node.nodeValue;
      const next = translateText(orig);
      if (next !== orig) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE') return;

    const attrs = ['placeholder', 'title', 'aria-label', 'data-tooltip'];
    for (let i = 0; i < attrs.length; i++) {
      if (node.hasAttribute(attrs[i])) {
        const v = node.getAttribute(attrs[i]);
        const nv = translateText(v);
        if (nv !== v) node.setAttribute(attrs[i], nv);
      }
    }
    if (tag === 'INPUT' && (node.type === 'button' || node.type === 'submit')) {
      const nv = translateText(node.value);
      if (nv !== node.value) node.value = nv;
    }

    for (let c = node.firstChild; c; c = c.nextSibling) {
      processNode(c);
    }
  }

  const origAlert = window.alert;
  window.alert = function (msg) { return origAlert.call(window, translateText(String(msg))); };
  const origConfirm = window.confirm;
  window.confirm = function (msg) { return origConfirm.call(window, translateText(String(msg))); };

  function run() {
    document.documentElement.lang = 'en';
    document.title = translateText(document.title);
    processNode(document.body);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }

  const obs = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'characterData') {
        processNode(m.target);
      } else if (m.addedNodes) {
        for (let j = 0; j < m.addedNodes.length; j++) {
          processNode(m.addedNodes[j]);
        }
      }
    }
  });

  const startObs = () => {
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  };
  if (document.body) startObs();
  else document.addEventListener('DOMContentLoaded', startObs);
})();
