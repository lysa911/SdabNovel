import test from 'node:test';
import assert from 'node:assert/strict';
import { validKhqr, renderKhqr, crc16 } from '../khqr.mjs';

const tlv = (tag, value) => tag + String(Buffer.byteLength(value)).padStart(2, '0') + value;
function qr(cents, ref, mode = '12', currency = '840') {
  // Synthetic EMV payload; not a real or payable QR.
  const raw =
    tlv('00', '01') +
    tlv('01', mode) +
    tlv('30', 'test-merchant') +
    tlv('53', currency) +
    tlv('54', (cents / 100).toFixed(2)) +
    tlv('58', 'KH') +
    tlv('59', 'TEST') +
    tlv('62', ref) +
    '6304';
  return raw + crc16(Buffer.from(raw));
}

test('KHQR integrity checks reject static, wrong USD amount/currency, corrupt CRC, and locally renders exact QR payload', () => {
  assert.equal(crc16(Buffer.from('123456789')), '29B1');
  const raw = qr(250, 'order-1');
  assert(validKhqr(raw, 250));
  assert(!validKhqr(raw, 251));
  assert(!validKhqr(qr(250, 'order-1', '11'), 250));
  assert(!validKhqr(qr(250, 'order-1', '12', '116'), 250));
  assert(!validKhqr(raw.slice(0, -4) + '0000', 250));
  const image = renderKhqr(raw);
  assert.match(image, /^data:image\/gif;base64,/);
  assert.equal(Buffer.from(image.split(',')[1], 'base64').subarray(0, 6).toString(), 'GIF87a');
  assert.notEqual(image, renderKhqr(qr(250, 'order-2')));
});
