var test = require('node:test');
var assert = require('node:assert');

var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

test('CURRENT BEHAVIOUR: exact sellable quantity is accepted but excess and zero are rejected', function () {
  var oneLeft = { id: 6, name: 'Demo Ghee 500ml', stock: 1, reserved: 0 };
  var threeReserved = { id: 11, name: 'Demo Chilli Powder', stock: 4, reserved: 3 };

  assert.deepEqual(inventory.check([oneLeft], [{ id: 6, qty: 1 }]), { ok: true });
  assert.equal(inventory.check([oneLeft], [{ id: 6, qty: 2 }]).ok, false);
  assert.equal(inventory.check([oneLeft], [{ id: 6, qty: 0 }]).ok, false);

  assert.deepEqual(inventory.check([threeReserved], [{ id: 11, qty: 1 }]), { ok: true });
  assert.equal(inventory.check([threeReserved], [{ id: 11, qty: 2 }]).ok, false);
});

test('CURRENT BEHAVIOUR: cancelling a pending order restores stock once and leaves reserved unchanged', function () {
  var product = {
    id: 11,
    sku: 'DEMO-011',
    name: 'Demo Chilli Powder',
    hsn: '0904',
    price: 220,
    stock: 4,
    reserved: 3
  };
  var line = {
    id: 11,
    sku: 'DEMO-011',
    name: 'Demo Chilli Powder',
    hsn: '0904',
    price: 220,
    qty: 1
  };
  var db = {
    products: [product],
    customers: [],
    orders: [{
      id: 1007,
      date: '04/03/2022',
      customer: 'Walk-in',
      customerId: null,
      paymentMode: 'cash',
      status: 'pending',
      items: [line],
      total: 246.4
    }]
  };

  var before = { stock: product.stock, reserved: product.reserved };
  inventory.reserve(db.products, db.orders[0].items);
  var afterReserve = { stock: product.stock, reserved: product.reserved };
  var cancelled = orders.cancel(db, 1007, 'Test cancellation');
  var afterCancel = { stock: product.stock, reserved: product.reserved };
  var secondCancel = orders.cancel(db, 1007, 'Duplicate cancellation');

  assert.deepEqual(before, { stock: 4, reserved: 3 });
  assert.deepEqual(afterReserve, { stock: 3, reserved: 3 });
  assert.equal(cancelled.ok, true);
  assert.deepEqual(afterCancel, { stock: 4, reserved: 3 });
  assert.equal(secondCancel.ok, false);
  assert.deepEqual({ stock: product.stock, reserved: product.reserved }, afterCancel);
});
