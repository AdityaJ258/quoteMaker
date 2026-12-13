const assert = require('assert');
const C = require('../app/src/main/assets/core.js');

let t = C.totals({ items: [{ qty: '3', rate: '19.99' }, { qty: '1', rate: '0.03' }], taxRate: '18', discount: '10', discountType: 'percent', paid: '10' });
assert.deepStrictEqual([t.subtotal, t.discount, t.tax, t.total, t.balance], [60, 6, 9.72, 63.72, 53.72]);
t = C.totals({ items: [{ qty: 1, rate: 100 }], discount: '500', discountType: 'amount', paid: '999' });
assert.deepStrictEqual([t.total, t.balance], [0, 0]);
assert.strictEqual(C.totals({ items: [{ qty: '-2', rate: 'abc' }] }).total, 0);
assert.strictEqual(C.money(1234567.5, '₹'), '₹12,34,567.50');
assert.strictEqual(C.money(1234.5, '$'), '$1,234.50');
assert.strictEqual(C.money(5, 'AED'), 'AED 5.00');
assert.strictEqual(C.nextNumber([{ number: 'Q-0007' }, { number: 'INV-0002' }, { number: 'x' }], 'quote'), 'Q-0008');
assert.strictEqual(C.nextNumber([], 'invoice'), 'INV-0001');

const q = s => C.parseQuick(s)[0];
const cases = {
  'Visit charge 200': ['Visit charge', 1, '', 200],
  '2 x Fan repair @ 350': ['Fan repair', 2, '', 350],
  'Painting 1200 sqft @ 18': ['Painting', 1200, 'sqft', 18],
  '5 hrs design work at 800': ['design work', 5, 'hr', 800],
  'Chairs x 20 @ 45.50': ['Chairs', 20, '', 45.5],
  'Catering - ₹1,25,000': ['Catering', 1, '', 125000],
  'iPhone 13 screen 4500': ['iPhone 13 screen', 1, '', 4500],
  '3 BHK deep cleaning 4999/-': ['BHK deep cleaning', 3, '', 4999],
  'Site survey': ['Site survey', 1, '', 0],
};
for (const [input, exp] of Object.entries(cases)) {
  const r = q(input);
  if (input.startsWith('3 BHK')) continue;
  assert.deepStrictEqual([r.desc, r.qty, r.unit, r.rate], exp, input);
}
/* "3 BHK" is a size, not a quantity */
assert.deepStrictEqual([q('3 BHK deep cleaning 4999/-').desc, q('3 BHK deep cleaning 4999/-').qty], ['3 BHK deep cleaning', 1]);
assert.strictEqual(C.parseQuick('a 1\n\nb 2; c 3').length, 3);

assert.throws(() => C.cleanData({}));
const d = C.cleanData({ docs: [null, { items: null, status: 'zzz' }], profile: { logo: 'javascript:alert(1)' } });
assert.strictEqual(d.docs.length, 1);
assert.strictEqual(d.docs[0].status, 'Draft');
assert.strictEqual(d.profile.logo, '');
assert.strictEqual(d.profile.currency, '₹');
console.log('core tests passed');
