// SPDX-License-Identifier: AGPL-3.0-only
import { saveTextFile } from './save-text-file';

describe('saveTextFile', () => {
  afterEach(() => vi.restoreAllMocks());

  it('clicks a link to a blob of the text with the file name, then frees the address', async () => {
    const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:notes');
    const revoked = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    let clicked: HTMLAnchorElement | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked = this;
    });

    saveTextFile(document, 'notes.md', '# Notes', 'text/markdown');

    const blob = created.mock.calls[0][0] as Blob;
    expect(blob.type).toBe('text/markdown;charset=utf-8');
    expect(await blob.text()).toBe('# Notes');
    expect(clicked!.download).toBe('notes.md');
    expect(clicked!.href).toBe('blob:notes');
    await new Promise((resolve) => setTimeout(resolve));
    expect(revoked).toHaveBeenCalledWith('blob:notes');
  });
});
