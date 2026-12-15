// SPDX-License-Identifier: AGPL-3.0-only
import { projectList } from './project-list';

describe('projectList', () => {
  const projects = [
    { id: 1, pkey: 'WEB', name: 'Webshop' },
    { id: 2, pkey: 'MOB', name: 'Mobile app' },
  ];

  it('names each project with its key in the list form of the language', () => {
    expect(projectList(projects, 'en')).toBe('Webshop (WEB) and Mobile app (MOB)');
    expect(projectList(projects, 'fr')).toBe('Webshop (WEB) et Mobile app (MOB)');
  });

  it('gives an empty text for no project', () => {
    expect(projectList([], 'en')).toBe('');
  });
});
