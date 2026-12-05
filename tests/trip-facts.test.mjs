import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tripFacts } from '../src/features/trips/model/trip-facts.ts';

test('splits the create-trip description into destination, style and message', () => {
  assert.deepEqual(tripFacts('Điểm đến: Phú Quốc\nPhong cách: Ẩm thực, Biển\nNhớ mang kem chống nắng'),
    { destination: 'Phú Quốc', style: 'Ẩm thực, Biển', note: 'Nhớ mang kem chống nắng' });
  assert.deepEqual(tripFacts('Điểm đến: Đà Lạt\r\nPhong cách: Khám phá'), { destination: 'Đà Lạt', style: 'Khám phá', note: undefined });
});

test('keeps a free-form description as the message', () => {
  assert.deepEqual(tripFacts('Đi cùng cả nhà'), { destination: undefined, style: undefined, note: 'Đi cùng cả nhà' });
  assert.deepEqual(tripFacts(null), { destination: undefined, style: undefined, note: undefined });
});
