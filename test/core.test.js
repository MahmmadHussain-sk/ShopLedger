var test = require('node:test');
var assert = require('node:assert/strict');

var inventory = require('../lib/inventory');
var ledger = require('../lib/ledger');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var orders = require('../lib/orders');
var dates = require('../lib/dates');
var reports = require('../lib/reports');

test('inventory accepts exact sellable stock and rejects combined overdraw', function () {
  var products = [{ id: 1, name: 'Rice', stock: 12, reserved: 2 }];
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 10 }]), { ok: true });
  assert.equal(inventory.check(products, [{ id: 1, qty: 6 }, { id: 1, qty: 5 }]).ok, false);
});

test('last sellable unit and reserved-buffer unit can be sold', function () {
  var ghee = { id: 6, name: 'Demo Ghee 500ml', stock: 1, reserved: 0 };
  var chilli = { id: 11, name: 'Demo Chilli Powder', stock: 4, reserved: 3 };
  var products = [ghee, chilli];

  assert.equal(inventory.getSellableStock(ghee), 1);
  assert.deepEqual(inventory.check(products, [{ id: 6, qty: 1 }]), { ok: true });
  assert.equal(inventory.getSellableStock(chilli), 1);
  assert.deepEqual(inventory.check(products, [{ id: 11, qty: 1 }]), { ok: true });
});

test('cancelling pending order 1007 returns both line items to stock', function () {
  var db = {
    nextOrderId: 1009,
    nextSettlementId: 505,
    products: [
      { id: 6, name: 'Demo Ghee 500ml', stock: 1, reserved: 0 },
      { id: 4, name: 'Demo Sunflower Oil 1L', stock: 22, reserved: 4 }
    ],
    customers: [{
      id: 4,
      name: 'Test Wholesale Customer',
      openingBalance: 1200,
      totalBilled: 1407,
      totalSettled: 1000,
      creditLimit: 15000
    }],
    orders: [{
      id: 1007,
      date: '04/03/2022',
      customer: 'Test Wholesale Customer',
      customerId: 4,
      paymentMode: 'khata',
      status: 'pending',
      items: [
        { id: 6, qty: 2 },
        { id: 4, qty: 2 }
      ],
      total: 1407
    }],
    settlements: [],
    auditLog: []
  };

  var result = orders.cancel(db, 1007, 'Pending order cancelled');
  assert.equal(result.ok, true);
  assert.equal(db.orders[0].status, 'cancelled');
  assert.equal(db.products[0].stock, 3);
  assert.equal(db.products[1].stock, 24);
  assert.equal(db.customers[0].totalBilled, 0);
  assert.equal(db.customers[0].balance, 200);
});

test('cancelling an order restores stock using line item id', function () {
  var db = {
    nextOrderId: 1010,
    nextSettlementId: 506,
    products: [{ id: 1, name: 'Rice', stock: 5, reserved: 0 }],
    customers: [{ id: 1, name: 'A', openingBalance: 0, totalBilled: 100, totalSettled: 0, creditLimit: 500 }],
    orders: [{ id: 1009, date: '09/12/2026', customer: 'A', customerId: 1, paymentMode: 'khata', status: 'completed', items: [{ id: 1, qty: 3 }], total: 100 }],
    settlements: [],
    auditLog: []
  };
  var result = orders.cancel(db, 1009, 'Test cancellation');
  assert.equal(result.ok, true);
  assert.equal(db.products[0].stock, 8);
  assert.equal(db.customers[0].totalBilled, 0);
  assert.equal(db.orders[0].status, 'cancelled');
  assert.equal(orders.cancel(db, 1009).ok, false);
});

test('pricing and invoice use the same HSN slabs and coupon rules', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 }];
  var totals = pricing.computeTotals(items, 'SAVE10');
  var calc = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });
  assert.equal(calc.subtotal, totals.subtotal);
  assert.equal(calc.discount, totals.discount);
  assert.equal(calc.tax, totals.tax);
  assert.equal(calc.total, totals.total);
  assert.equal(calc.rows[0].gstPercent, 5);
});

test('GST reconciliation computes figures from in-memory orders', function () {
  var db = {
    orders: [{
      id: 1,
      date: '15/03/2022',
      customer: 'Test Customer',
      paymentMode: 'cash',
      status: 'completed',
      items: [{ id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 }],
      coupon: 'SAVE10',
      subtotal: 640,
      discount: 64,
      tax: 28.8,
      total: 604.8
    }]
  };
  var recon = reports.getGstReconciliation(db);

  assert.equal(recon.mismatchCount, 0);
  assert.equal(recon.totalChecked, 1);
  assert.equal(recon.rows[0].invoiceDiscount, 64);
  assert.equal(recon.rows[0].invoiceTax, 28.8);
  assert.equal(recon.rows[0].invoiceTotal, 604.8);
});

test('invoice rows use HSN GST slabs instead of the default 18 percent', function () {
  var calc = invoice.computeInvoiceFigures({
    items: [
      { id: 8, name: 'Tea', hsn: '0902', price: 140, qty: 2 },
      { id: 2, name: 'Dal', hsn: '0713', price: 165, qty: 2 }
    ],
    coupon: ''
  });

  assert.equal(calc.rows[0].gstPercent, 18);
  assert.equal(calc.rows[1].gstPercent, 5);
  assert.equal(calc.tax, 66.9);
});

test('settlements convert string amounts to numeric totals', function () {
  var db = {
    nextSettlementId: 501,
    customers: [{ id: 1, name: 'A', openingBalance: 100, totalBilled: 200, totalSettled: 50, creditLimit: 500 }],
    settlements: []
  };
  var result = ledger.recordSettlement(db, 1, '25.50', 'upi', 'Test');
  assert.equal(result.ok, true);
  assert.equal(db.customers[0].totalSettled, 75.5);
  assert.equal(db.settlements[0].amount, 25.5);
});

test('date sorting is chronological across DD/MM/YYYY values', function () {
  var db = { orders: [
    { id: 1, date: '05/01/2022' },
    { id: 2, date: '14/01/2022' },
    { id: 3, date: '05/12/2021' }
  ] };
  var listed = orders.list(db, {});
  assert.deepEqual(listed.map(function (o) { return o.id; }), [2, 1, 3]);
  assert.equal(dates.normalizeDateKey('2022-01-05'), '05/01/2022');
});

test('order history is newest first and date filters use calendar keys', function () {
  var db = { orders: [
    { id: 1001, date: '28/12/2021' },
    { id: 1002, date: '05/01/2022' },
    { id: 1004, date: '30/01/2022' },
    { id: 1008, date: '15/03/2022' }
  ] };
  var listed = orders.list(db, {});
  assert.equal(listed[0].id, 1008);
  assert.equal(listed[listed.length - 1].id, 1001);

  var january = orders.list(db, {
    from: '2022-01-01',
    to: '2022-01-31'
  });
  assert.deepEqual(january.map(function (o) { return o.id; }), [1004, 1002]);

  var march = orders.list(db, {
    from: '01/03/2022',
    to: '31/03/2022'
  });
  assert.deepEqual(march.map(function (o) { return o.id; }), [1008]);
});

test('sample customer settlement keeps numeric totals and recalculates balance', function () {
  var db = {
    nextSettlementId: 505,
    customers: [{
      id: 1,
      name: 'Test Customer',
      openingBalance: 450,
      totalBilled: 1982.01,
      totalSettled: 1200,
      creditLimit: 5000
    }],
    settlements: []
  };

  var result = ledger.recordSettlement(db, 1, '500', 'upi', 'Test settlement');
  assert.equal(result.ok, true);
  assert.equal(result.settlement.amount, 500);
  assert.equal(db.customers[0].totalSettled, 1700);
  assert.equal(db.customers[0].balance, 732.01);
  assert.equal(result.customer.balance, 732.01);
});
