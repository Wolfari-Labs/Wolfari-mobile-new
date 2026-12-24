import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTripsApi } from '../src/features/trips/api/trips.api.ts';
import { dressCodeForm, dressCodeInput, dressScopeLabel } from '../src/features/trips/model/dress-code.ts';
import { dressRegion, dressSuggestionText, dressSuggestions, dressWeather } from '../src/features/trips/model/dress-suggestions.ts';

const days = ['2026-11-12', '2026-11-13'];
const activities = [{ id: 'a1', title: 'Chùa Linh Ứng' }, { id: 'a2', title: 'Ăn tối' }];
const context = { planVersion: 7, days, activities };
const form = (extra = {}) => ({ garment: 'Áo sơ mi', mode: 'RECOMMENDED', label: ' Trắng bên biển ', scope: 'TRIP', date: days[0], activity: 'a1', description: '  ', ...extra });

test('a new form starts on the whole trip with valid choices for the other scopes', () => {
  assert.deepEqual(dressCodeForm(undefined, days, activities), form({ label: '', description: '', garment: '' }));
  const saved = { id: 'd1', scope_type: 'ACTIVITY', target_id: 'a2', title: 'Lịch sự', instruction: 'Áo có tay',
    selection_mode: 'ALL', status: 'DRAFT', version: 3, content_locked: false,
    questions: [{ attribute: 'GARMENT', options: [{ id: 'opt', label: 'Áo', value: { mode: 'REQUIRED', name: 'Áo' } }] }] };
  const draft = dressCodeForm(saved, days, activities);
  assert.equal(draft.activity, 'a2');
  const edited = dressCodeInput(draft, context).input;
  assert.equal(edited.expected_version, 3);
  assert.equal(edited.questions[0].options[0].id, 'opt');
  assert.equal(edited.questions[0].options[0].value.mode, 'REQUIRED');
  for (const change of [{ content_locked: true }, { status: 'CONFIRMED' }, { selection_mode: 'SELECTED' }, { questions: [] }])
    assert.throws(() => dressCodeForm({ ...saved, ...change }, days, activities));
});

test('typed proposals preserve the local date or activity and keep instructions separate', () => {
  const draft = dressCodeInput(form(), context).input;
  assert.deepEqual(draft, {
    schema_version: 2, scope_type: 'TRIP', selection_mode: 'ALL', activity_ids: [], title: 'Trắng bên biển',
    instruction: null, expected_plan_version: 7, required_attributes: ['GARMENT'],
    questions: [{ attribute: 'GARMENT', options: [{ label: 'Áo sơ mi', value: { name: 'Áo sơ mi', mode: 'RECOMMENDED', accepted_variants: [] } }] }],
  });
  assert.deepEqual(dressCodeInput(form({ scope: 'DAY', date: days[1], description: ' Áo trắng ' }), context).input,
    { ...draft, scope_type: 'DAY', plan_date: days[1], instruction: 'Áo trắng' });
  assert.deepEqual(dressCodeInput(form({ scope: 'ACTIVITY', activity: 'a2' }), context).input,
    { ...draft, scope_type: 'ACTIVITY', target_id: 'a2' });
  assert.match(dressCodeInput(form({ garment: ' ' }), context).error, /trang phục/);
});

test('validation names the field before anything is sent', () => {
  assert.match(dressCodeInput(form({ label: '  ' }), context).error, /Nhập tên/);
  assert.match(dressCodeInput(form({ label: 'x'.repeat(101) }), context).error, /tối đa 100/);
  assert.match(dressCodeInput(form({ scope: 'DAY', date: '2026-11-20' }), context).error, /ngày trong chuyến đi/);
  assert.match(dressCodeInput(form({ scope: 'ACTIVITY', activity: 'gone' }), context).error, /hoạt động hiện có/);
  assert.match(dressCodeInput(form({ scope: 'ACTIVITY' }), { ...context, activities: [] }).error, /hoạt động hiện có/);
  assert.match(dressCodeInput(form({ description: 'x'.repeat(10_001) }), context).error, /quá dài/);
});

test('scope labels read as trip, day or activity title', () => {
  assert.equal(dressScopeLabel({ scope_type: 'TRIP', plan_date: null, activity_id: null }, activities), 'Cả hành trình');
  assert.equal(dressScopeLabel({ scope_type: 'DAY', plan_date: '2026-11-13', activity_id: null }, activities), 'Ngày 13/11');
  assert.equal(dressScopeLabel({ scope_type: 'ACTIVITY', plan_date: null, activity_id: 'a2' }, activities), 'Ăn tối');
  assert.equal(dressScopeLabel({ scope_type: 'ACTIVITY', plan_date: null, activity_id: 'gone' }, activities), 'Hoạt động không còn trong kế hoạch');
});

test('v2 dress reads and writes use the proposal routes, command keys and plan revisions', async () => {
  const calls = [];
  const api = createTripsApi({ request: async (path, options) => { calls.push({ path, ...options }); return {}; } });
  const input = dressCodeInput(form(), context).input;
  await api.dressWorkspace('trip 1');
  assert.equal(calls.shift().path, '/trips/trip%201/dresscode?schema_version=2');
  await api.saveDressCode('trip 1', undefined, input, 'k1');
  await api.saveDressCode('trip 1', 'd/1', input, 'k2');
  await api.cancelDressCode('trip 1', 'd/1', 7, 'k3');
  await api.removeDressCode('trip 1', 'd/1', 8, 'k4');
  await api.confirmDressCode('trip 1', 'draft', 'option', 2, 9, 'k5');
  assert.deepEqual(calls.map(call => [call.method, call.path, call.headers['Idempotency-Key']]), [
    ['POST', '/trips/trip%201/dresscode/proposals', 'k1'],
    ['PATCH', '/trips/trip%201/dresscode/proposals/d%2F1', 'k2'],
    ['POST', '/trips/trip%201/dresscode/proposals/d%2F1/cancel', 'k3'],
    ['DELETE', '/trips/trip%201/dresscode/proposals/d%2F1', 'k4'],
    ['POST', '/trips/trip%201/dresscode/decisions', 'k5'],
  ]);
  assert.deepEqual(calls[0].body, input);
  assert.deepEqual(calls[2].body, { schema_version: 2, expected_plan_version: 7 });
  assert.deepEqual(calls[3].body, { schema_version: 2, expected_plan_version: 8 });
  assert.deepEqual(calls[4].body, { schema_version: 2, expected_plan_version: 9, expected_scope_version: 2, proposal_id: 'draft', selections: { GARMENT: 'option' }, direct: true });
});

test('suggestions follow the usual weather of the place and month, then matching places', () => {
  assert.equal(dressRegion(['Wolfari Demo — Đà Nẵng']), 'CENTRAL');
  assert.equal(dressRegion(['Chuyến đi mùa hè'], 21.03), 'NORTH');
  assert.equal(dressRegion(['Chuyến đi mùa hè']), null);
  assert.equal(dressWeather('CENTRAL', 11), 'RAINY');
  assert.equal(dressWeather('NORTH', 1), 'COLD');
  assert.equal(dressWeather('SOUTH', 2), 'HOT');
  assert.equal(dressWeather('HIGHLAND', 6), 'COOL');
  assert.deepEqual(dressSuggestions('RAINY', ['Đà Nẵng', 'Chùa Linh Ứng', 'Đến sân bay']).map(item => item.id), ['weather-rainy', 'place-beach', 'place-sacred']);
  assert.deepEqual(dressSuggestions('HOT', ['Dạo phố', 'Nộp thuế']).map(item => item.id), ['weather-hot', 'place-city']);
  assert.match(dressSuggestionText(dressSuggestions('HOT', [])[0]), /^Tông màu: trắng, be, xanh nhạt. /);
});

test('palette written by a suggestion is read back as swatches; other text stays as-is', async () => {
  const { dressPalette } = await import('../src/features/trips/model/dress-suggestions.ts');
  const parsed = dressPalette('Tông màu: trắng, be, xanh nhạt. Vải mỏng, thoáng.');
  assert.deepEqual(parsed.colors.map(item => item.name), ['trắng', 'be', 'xanh nhạt']);
  assert.equal(parsed.rest, 'Vải mỏng, thoáng.');
  assert.deepEqual(dressPalette('Áo trắng, quần be'), { colors: [], rest: 'Áo trắng, quần be' });
  assert.deepEqual(dressPalette('Tông màu: cầu vồng. Vui vẻ'), { colors: [], rest: 'Tông màu: cầu vồng. Vui vẻ' });
  assert.deepEqual(dressPalette(null), { colors: [], rest: '' });
});
