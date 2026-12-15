// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';

/**
 * A stand-in for the draw.io embed page (`KANOP_E2E_DRAWIO_FAKE=1`), served by Playwright at the
 * configured draw.io origin: it speaks the same JSON protocol (init, load, autosave, save, export,
 * exit, status), so the Kanop side runs for real (CSP frame-src, origin checks, upload, server
 * cleaning, insertion) without the jgraph/drawio image. Each "Add a shape" adds one rectangle.
 */
const PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Fake draw.io</title></head>
<body>
<p data-testid="fake-state">starting</p>
<p data-testid="fake-status"></p>
<button type="button" data-testid="fake-add">Add a shape</button>
<button type="button" data-testid="fake-save">Save</button>
<button type="button" data-testid="fake-save-exit">Save &amp; Exit</button>
<button type="button" data-testid="fake-exit">Exit</button>
<script>
  const parent = window.parent;
  const send = (message) => parent.postMessage(JSON.stringify(message), '*');
  const byId = (id) => document.querySelector('[data-testid="' + id + '"]');
  let shapes = 0;
  let modified = false;
  const xml = () => {
    let cells = '';
    for (let i = 1; i <= shapes; i++) {
      cells += '<mxCell id="s' + i + '" vertex="1" parent="1"/>';
    }
    return '<mxfile host="fake"><diagram id="d" name="Page-1"><mxGraphModel><root>'
      + '<mxCell id="0"/><mxCell id="1" parent="0"/>' + cells + '</root></mxGraphModel></diagram></mxfile>';
  };
  const escape = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const svg = () => {
    let rects = '';
    for (let i = 0; i < Math.max(shapes, 1); i++) {
      rects += '<rect x="' + (10 + i * 70) + '" y="10" width="60" height="40" fill="#dae8fc" stroke="#6c8ebf"/>';
    }
    const width = 20 + Math.max(shapes, 1) * 70;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="60" viewBox="0 0 '
      + width + ' 60" content="' + escape(xml()) + '">' + rects + '</svg>';
  };
  window.addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const message = JSON.parse(event.data);
    if (message.action === 'load') {
      shapes = (message.xml.match(/<mxCell id="s/g) || []).length;
      byId('fake-state').textContent = 'loaded ' + (message.xml ? 'diagram' : 'new') + ' ' + shapes;
      send({ event: 'load' });
    } else if (message.action === 'export') {
      send({ event: 'export', format: message.format, xml: xml(), data: 'data:image/svg+xml;base64,' + btoa(svg()) });
    } else if (message.action === 'status') {
      byId('fake-status').textContent = message.message;
      modified = message.modified;
    }
  });
  byId('fake-add').onclick = () => {
    shapes++;
    modified = true;
    byId('fake-state').textContent = 'shapes ' + shapes;
    send({ event: 'autosave', xml: xml() });
  };
  byId('fake-save').onclick = () => send({ event: 'save', xml: xml() });
  byId('fake-save-exit').onclick = () => send({ event: 'save', xml: xml(), exit: true });
  byId('fake-exit').onclick = () => send({ event: 'exit', modified });
  send({ event: 'init' });
</script>
</body>
</html>`;

export async function fakeDrawio(page: Page, origin: string): Promise<void> {
  await page
    .context()
    .route(`${origin}/**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }),
    );
}
