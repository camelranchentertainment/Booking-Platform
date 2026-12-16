import { draftProblem, plainAddress } from '../../lib/domain/emailDraft';

describe('draftProblem', () => {
  const ready = { recipient: 'info@jacksdenton.com', subject: 'April 2027 Texas dates', body: 'Hello,' };

  it('is null for a draft with an address, subject and body', () => {
    expect(draftProblem(ready)).toBeNull();
    expect(draftProblem({ ...ready, recipient: 'Jack <info@jacksdenton.com>' })).toBeNull();
  });

  it('names what is missing, address first', () => {
    expect(draftProblem({ ...ready, recipient: null })).toMatch(/recipient/);
    expect(draftProblem({ ...ready, recipient: 'not an address' })).toMatch(/recipient/);
    expect(draftProblem({ ...ready, subject: '  ' })).toMatch(/subject/);
    expect(draftProblem({ ...ready, body: '' })).toMatch(/empty/);
  });

  it('plainAddress refuses more than one address', () => {
    expect(plainAddress('a@b.com; c@d.com')).toBeNull();
  });
});
