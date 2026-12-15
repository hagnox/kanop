// SPDX-License-Identifier: AGPL-3.0-only
import { Sprint } from '../../model/planning';
import { groupSprintsByRelease } from './sprint-groups';

describe('groupSprintsByRelease', () => {
  const sprint = (id: number, releaseId: number) => ({ id, releaseId }) as Sprint;

  it('groups the sprints under the name of their release, in their order', () => {
    expect(
      groupSprintsByRelease(
        [sprint(1, 10), sprint(2, 10), sprint(3, 20)],
        [
          { id: 20, name: 'R2' },
          { id: 10, name: 'R1' },
        ],
      ),
    ).toEqual([
      { label: 'R1', ids: [1, 2] },
      { label: 'R2', ids: [3] },
    ]);
  });

  it('keeps a group without label when its release is unknown', () => {
    expect(groupSprintsByRelease([sprint(1, 10)], [])).toEqual([{ label: '', ids: [1] }]);
  });
});
