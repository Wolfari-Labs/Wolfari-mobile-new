import assert from 'node:assert/strict';
import test from 'node:test';
import { printedAccountName } from '../src/features/finance/printed-account-name.ts';
import { qrArea } from '../src/features/payments/model/qr-area.ts';

test('reads a labelled account name and preserves Vietnamese accents and case', () => {
  assert.equal(printedAccountName('Tên chủ tài khoản: Đỗ Minh Anh\n001234', '001234'), 'Đỗ Minh Anh');
  assert.equal(printedAccountName('Account holder\nNGUYEN ANH MAI', '001234'), 'NGUYEN ANH MAI');
});

test('an unlabelled name must be next to the matching account and unambiguous', () => {
  assert.equal(printedAccountName('MB BANK\nTRẦN THU HÀ\nSTK: 001 234', '001234'), 'TRẦN THU HÀ');
  assert.equal(printedAccountName('NGUYEN THU HA\n001234\nTRAN VAN AN', '001234'), undefined);
  assert.equal(printedAccountName('Nội dung\nTRAN VAN AN\n001234\nMB BANK', '001234'), undefined);
});

test('stray recognition fragments between the name and the number do not break the match', () => {
  const text = 'Nhận tiền\n\nsx;\n"ã\nuã\nTL\nH,\nNGUYEN MINH ANH\n\nẽ\nlí\n0012 345 678\n\nVietcombank\n\nLưuảnh Chia sẻ\n';
  assert.equal(printedAccountName(text, '0012345678'), 'NGUYEN MINH ANH');
  // OCR reads 0 as O and 1 as l in the number.
  assert.equal(printedAccountName('LE THAI BINH\n2O99l3O298\nTechcombank', '2099130298'), 'LE THAI BINH');
});

test('with the number unreadable, the only uppercase name on the picture is suggested', () => {
  assert.equal(printedAccountName('Vietcombank\nNGUYEN THU HA\nLưu ảnh\nChia sẻ', '009999'), 'NGUYEN THU HA');
  assert.equal(printedAccountName('NGUYEN THU HA\nTRAN VAN AN', '009999'), undefined);
  assert.equal(printedAccountName('QUET MA QR\nMB BANK\nCHIA SE', '009999'), undefined);
  // A visible number with no name beside it gives nothing rather than a far-away name.
  assert.equal(printedAccountName('NGUYEN THU HA\nSố tiền\n009999\nVietcombank', '009999'), undefined);
});

test('the QR box is passed in image pixels; iOS boxes start at the bottom', () => {
  const bounds = { origin: { x: 100, y: 300 }, size: { width: 600, height: 600 } };
  assert.deepEqual(qrArea(bounds, 1080, 2340, 'android'), [100, 300, 600, 600]);
  assert.deepEqual(qrArea(bounds, 1080, 2340, 'ios'), [100, 1440, 600, 600]);
  assert.equal(qrArea({ origin: { x: 0, y: 0 }, size: { width: 1080, height: 2340 } }, 1080, 2340, 'web'), undefined);
  assert.equal(qrArea(undefined, 1080, 2340, 'android'), undefined);
});
