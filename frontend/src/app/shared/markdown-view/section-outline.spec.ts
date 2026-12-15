// SPDX-License-Identifier: AGPL-3.0-only
import { INTRO_BLOCK_CLASS, SECTION_BLOCK_CLASS, wrapSections } from './section-outline';

describe('wrapSections', () => {
  const render = (html: string) => {
    const root = document.createElement('div');
    root.innerHTML = html;
    return root;
  };
  const h = (level: number, id: string) =>
    `<h${level} id="${id}" class="kn-md-section">${id}</h${level}>`;
  const shape = (element: Element): string =>
    [...element.children]
      .map((child) =>
        child.classList.contains(SECTION_BLOCK_CLASS)
          ? `[${shape(child)}]`
          : child.id || child.tagName,
      )
      .join(' ');

  it('nests sub-sections in their section, as the server cuts them, the intro in its own', () => {
    const root = render(
      `<p>intro</p>${h(1, 'a')}<p>a</p>${h(2, 'b')}<p>b</p>${h(3, 'c')}${h(2, 'd')}<p>d</p>${h(1, 'e')}`,
    );
    wrapSections(root);
    expect(shape(root)).toBe('[P] [a P [b P [c]] [d P]] [e]');
    expect(root.firstElementChild!.classList).toContain(INTRO_BLOCK_CLASS);
  });

  it('wraps a page without headings as one intro, and no intro before a first heading', () => {
    const plain = render('<p>one</p><p>two</p>');
    wrapSections(plain);
    expect(shape(plain)).toBe('[P P]');
    expect(plain.querySelector(`.${INTRO_BLOCK_CLASS}`)).not.toBeNull();

    const headed = render(`\n${h(2, 'a')}<p>a</p>`);
    wrapSections(headed);
    expect(shape(headed)).toBe('[a P]');
    expect(headed.querySelector(`.${INTRO_BLOCK_CLASS}`)).toBeNull();
  });

  it('skips headings that are no section boundary', () => {
    const root = render(`${h(2, 'a')}<h3 id="quoted">quoted</h3><p>a</p>`);
    wrapSections(root);
    expect(shape(root)).toBe('[a quoted P]');
  });

  it('puts the nodes back as they were, the same nodes', () => {
    const root = render(`<p>intro</p>${h(2, 'a')}<p>a</p>${h(3, 'b')}text`);
    const before = [...root.childNodes];
    const unwrap = wrapSections(root);
    unwrap();
    expect([...root.childNodes]).toEqual(before);
  });

  it('keeps the focus of a moved node', () => {
    const root = render(`${h(2, 'a')}<p>a</p>`);
    document.body.append(root);
    const heading = root.querySelector<HTMLElement>('#a')!;
    heading.tabIndex = -1;
    heading.focus();
    const unwrap = wrapSections(root);
    expect(document.activeElement).toBe(heading);
    unwrap();
    expect(document.activeElement).toBe(heading);
    root.remove();
  });
});
