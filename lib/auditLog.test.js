// The audit helper imports the mongoose model; mock it so this suite needs no DB.
jest.mock('@/models/AuditLog', () => ({
  __esModule: true,
  default: { create: jest.fn() },
}));

import AuditLog from '@/models/AuditLog';
import { recordAudit } from '@/lib/auditLog';

const session = { user: { id: 'admin1', name: 'Asha Admin' } };

beforeEach(() => {
  AuditLog.create.mockReset();
  AuditLog.create.mockResolvedValue({});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe('recordAudit', () => {
  it('stamps the actor from the session and keeps a flat meta summary', async () => {
    await recordAudit(session, {
      action: 'payout.settle',
      entity: 'PayoutBatch',
      entityId: 'b1',
      meta: { amount: 1200, method: 'MANUAL' },
    });
    expect(AuditLog.create).toHaveBeenCalledWith({
      actor: 'admin1',
      actorName: 'Asha Admin',
      action: 'payout.settle',
      entity: 'PayoutBatch',
      entityId: 'b1',
      meta: { amount: 1200, method: 'MANUAL' },
    });
  });

  it('defaults entity/entityId/meta and stringifies the id', async () => {
    await recordAudit(session, { action: 'refund.execute', entityId: 42 });
    const arg = AuditLog.create.mock.calls[0][0];
    expect(arg.entity).toBe('');
    expect(arg.entityId).toBe('42');
    expect(arg.meta).toEqual({});
  });

  it('never throws when the write fails — auditing must not break the action', async () => {
    AuditLog.create.mockRejectedValueOnce(new Error('db down'));
    await expect(recordAudit(session, { action: 'user.delete' })).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
