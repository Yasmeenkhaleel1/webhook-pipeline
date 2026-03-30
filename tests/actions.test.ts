import { runTransform } from '../src/actions/transform';
import { runTemplate } from '../src/actions/template';
import { processAction } from '../src/actions';

// ─── Transform Action ─────────────────────────────────────────────────────────

describe('transform action', () => {
  const payload = { name: 'Alice', email: 'alice@example.com', password: 'secret', age: 30 };

  it('picks only specified fields', () => {
    const result = runTransform(payload, { fields: ['name', 'email'] });
    expect(result).toEqual({ name: 'Alice', email: 'alice@example.com' });
  });

  it('ignores fields that do not exist in payload', () => {
    const result = runTransform(payload, { fields: ['name', 'phone'] });
    expect(result).toEqual({ name: 'Alice' });
  });

  it('returns original payload when fields array is empty', () => {
    const result = runTransform(payload, { fields: [] });
    expect(result).toEqual(payload);
  });
});

// ─── Template Action ──────────────────────────────────────────────────────────

describe('template action', () => {
  const payload = { name: 'Bob', orderId: 'ORD-123' };

  it('interpolates payload values into template', () => {
    const result = runTemplate(payload, {
      template: 'Hello {{name}}, your order {{orderId}} is confirmed.',
    });
    expect(result).toEqual({
      output: 'Hello Bob, your order ORD-123 is confirmed.',
      original: payload,
    });
  });

  it('leaves unknown placeholders unchanged', () => {
    const result = runTemplate(payload, { template: 'Hello {{name}}, phone: {{phone}}' });
    expect((result as any).output).toBe('Hello Bob, phone: {{phone}}');
  });

  it('throws when template is missing', () => {
    expect(() => runTemplate(payload, { template: '' })).toThrow();
  });
});

// ─── processAction dispatcher ─────────────────────────────────────────────────

describe('processAction', () => {
  it('dispatches to transform', async () => {
    const result = await processAction('transform', { fields: ['id'] }, { id: 1, secret: 'x' });
    expect(result).toEqual({ id: 1 });
  });

  it('dispatches to template', async () => {
    const result = await processAction('template', { template: 'Hi {{name}}' }, { name: 'Eve' });
    expect((result as any).output).toBe('Hi Eve');
  });

  it('throws on unknown action type', async () => {
    await expect(
      processAction('unknown' as any, {}, {})
    ).rejects.toThrow('Unknown action type');
  });
});
