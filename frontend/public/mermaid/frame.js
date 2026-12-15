// SPDX-License-Identifier: AGPL-3.0-only
'use strict';

// Draws mermaid diagrams for the application (core/docs/mermaid-frame.ts). This page runs in a
// sandboxed frame with an opaque origin: a parser flaw reaches neither the application's document
// nor its cookies and storage, and a diagram that never ends is stopped by removing the frame.
(function () {
  if (typeof mermaid === 'undefined') {
    parent.postMessage({ ready: false }, '*');
    return;
  }
  addEventListener('message', async function (event) {
    const request = event.source === parent ? event.data : null;
    if (!request || typeof request.id !== 'number' || typeof request.source !== 'string') {
      return;
    }
    let svg = null;
    try {
      mermaid.initialize(request.config);
      svg = (await mermaid.render('kn-mermaid-' + request.id, request.source)).svg;
    } catch {
      svg = null;
    }
    // Any origin: the answer only draws the source the parent sent.
    parent.postMessage({ id: request.id, svg: svg }, '*');
  });
  parent.postMessage({ ready: true }, '*');
})();
