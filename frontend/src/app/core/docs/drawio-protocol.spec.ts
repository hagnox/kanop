// SPDX-License-Identifier: AGPL-3.0-only
import {
  diagramSource,
  drawioEmbedUrl,
  drawioMessage,
  drawioOrigin,
  exportedSvg,
  postToDrawio,
} from './drawio-protocol';

const ORIGIN = 'https://draw.example';
const XML = '<mxfile host="embed"><diagram id="a">x</diagram></mxfile>';

function svgOf(content: string | null): string {
  const attribute =
    content === null ? '' : ` content="${content.replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg"${attribute}><rect width="10" height="10"/></svg>`;
}

function dataUri(text: string): string {
  return `data:image/svg+xml;base64,${btoa(text)}`;
}

describe('drawioOrigin', () => {
  it('keeps the origin of an http(s) address', () => {
    expect(drawioOrigin('https://embed.diagrams.net')).toBe('https://embed.diagrams.net');
    expect(drawioOrigin('http://localhost:8085/')).toBe('http://localhost:8085');
  });

  it('is null when draw.io is off or the address is not http(s)', () => {
    expect(drawioOrigin(null)).toBeNull();
    expect(drawioOrigin(undefined)).toBeNull();
    expect(drawioOrigin('')).toBeNull();
    expect(drawioOrigin('javascript:alert(1)')).toBeNull();
    expect(drawioOrigin('not a url')).toBeNull();
  });
});

describe('drawioEmbedUrl', () => {
  it('asks for embed mode with the JSON protocol, in the language and theme given', () => {
    const url = new URL(drawioEmbedUrl(ORIGIN, 'fr', true));
    expect(url.origin).toBe(ORIGIN);
    expect(url.pathname).toBe('/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      embed: '1',
      proto: 'json',
      spin: '1',
      libraries: '1',
      saveAndExit: '1',
      noExitBtn: '0',
      lang: 'fr',
      ui: 'kennedy',
      dark: '1',
    });
    expect(new URL(drawioEmbedUrl(ORIGIN, 'en', false)).searchParams.get('dark')).toBe('0');
  });
});

describe('drawioMessage', () => {
  const frame = { name: 'frame' } as unknown as Window;
  const event = (data: unknown, origin = ORIGIN, source: unknown = frame) =>
    ({ data, origin, source }) as unknown as MessageEvent;

  it('reads the events of the editor frame', () => {
    expect(drawioMessage(event('{"event":"init"}'), ORIGIN, frame)).toEqual({ event: 'init' });
    expect(drawioMessage(event('{"event":"save","xml":"x","exit":true}'), ORIGIN, frame)).toEqual({
      event: 'save',
      exit: true,
    });
    expect(drawioMessage(event('{"event":"save","xml":"x"}'), ORIGIN, frame)).toEqual({
      event: 'save',
      exit: false,
    });
    expect(
      drawioMessage(event('{"event":"export","data":"data:x","format":"xmlsvg"}'), ORIGIN, frame),
    ).toEqual({ event: 'export', data: 'data:x' });
    expect(drawioMessage(event('{"event":"exit","modified":true}'), ORIGIN, frame)).toEqual({
      event: 'exit',
      modified: true,
    });
    expect(drawioMessage(event('{"event":"autosave","xml":"x"}'), ORIGIN, frame)).toEqual({
      event: 'autosave',
    });
  });

  it('ignores a message from another origin, even from the frame', () => {
    expect(
      drawioMessage(event('{"event":"init"}', 'https://evil.example'), ORIGIN, frame),
    ).toBeNull();
    expect(
      drawioMessage(event('{"event":"init"}', 'http://draw.example'), ORIGIN, frame),
    ).toBeNull();
  });

  it('ignores a message of the right origin from another window', () => {
    const other = { name: 'other' } as unknown as Window;
    expect(drawioMessage(event('{"event":"init"}', ORIGIN, other), ORIGIN, frame)).toBeNull();
    expect(drawioMessage(event('{"event":"init"}', ORIGIN, null), ORIGIN, frame)).toBeNull();
    expect(drawioMessage(event('{"event":"init"}'), ORIGIN, null)).toBeNull();
  });

  it('ignores what is not a known JSON event', () => {
    for (const data of [
      { event: 'init' },
      '',
      'init',
      '{"event":',
      'null',
      '42',
      '{"event":"open"}',
      '{"event":"export"}',
      '{"event":"export","data":12}',
    ]) {
      expect(drawioMessage(event(data), ORIGIN, frame)).toBeNull();
    }
  });
});

describe('postToDrawio', () => {
  it('posts JSON to the configured origin only', () => {
    const postMessage = vi.fn();
    postToDrawio({ postMessage } as unknown as Window, ORIGIN, {
      action: 'export',
      format: 'xmlsvg',
      spinKey: 'saving',
    });
    expect(postMessage).toHaveBeenCalledWith(
      '{"action":"export","format":"xmlsvg","spinKey":"saving"}',
      ORIGIN,
    );
  });
});

describe('diagramSource', () => {
  it('gives the diagram XML of a .drawio.svg', () => {
    expect(diagramSource(svgOf(XML))).toBe(XML);
    expect(diagramSource(svgOf('<mxGraphModel><root/></mxGraphModel>'))).toBe(
      '<mxGraphModel><root/></mxGraphModel>',
    );
  });

  it('is null for an SVG without a drawing, another root or broken XML', () => {
    expect(diagramSource(svgOf(null))).toBeNull();
    expect(diagramSource(svgOf('hello'))).toBeNull();
    expect(diagramSource('<html><body/></html>')).toBeNull();
    expect(diagramSource('<svg')).toBeNull();
    expect(diagramSource('')).toBeNull();
  });
});

describe('exportedSvg', () => {
  it('decodes the SVG of an xmlsvg export', async () => {
    const svg = svgOf(XML);
    const file = exportedSvg(dataUri(svg), 4096)!;
    expect(file.type).toBe('image/svg+xml');
    expect(await file.text()).toBe(svg);
  });

  it('refuses another type, broken base64, an empty or too large file', () => {
    expect(exportedSvg('data:image/png;base64,iVBORw0KGgo=', 4096)).toBeNull();
    expect(exportedSvg('<svg/>', 4096)).toBeNull();
    expect(exportedSvg('data:image/svg+xml;base64,@@@', 4096)).toBeNull();
    expect(exportedSvg('data:image/svg+xml;base64,', 4096)).toBeNull();
    expect(exportedSvg(dataUri('x'.repeat(100)), 99)).toBeNull();
    expect(exportedSvg(dataUri('x'.repeat(10_000)), 99)).toBeNull();
    expect(exportedSvg(dataUri('x'.repeat(99)), 99)).not.toBeNull();
  });
});
