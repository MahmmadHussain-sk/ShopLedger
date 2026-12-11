var test = require('node:test');
var assert = require('node:assert');

var dates = require('../lib/dates');
var ledger = require('../lib/ledger');
var orders = require('../lib/orders');

function makeOrdersDb() {
  return {
    orders: [
      { id: 1001, date: '28/12/2021' },
      { id: 1004, date: '30/01/2022' },
      { id: 1008, date: '15/03/2022' }
    ]
  };
}

function makeLedgerDb() {
  return {
    nextSettlementId: 505,
    customers: [{
      id: 1,
      name: 'Test Customer',
      openingBalance: 450,
      totalBilled: 1982.01,
      totalSettled: 1200,
      balance: 1232.01
    }],
    settlements: []
  };
}

test('CURRENT BEHAVIOUR: order list sorts mixed DD/MM/YYYY dates newest first', function () {
  assert.deepEqual(orders.list(makeOrdersDb(), {}).map(function (order) {
    return order.id;
  }), [1008, 1004, 1001]);
});

test('CURRENT BEHAVIOUR: from and to filters accept date-picker YYYY-MM-DD values', function () {
  var db = makeOrdersDb();

  assert.deepEqual(orders.list(db, { from: '2022-01-30' }).map(function (order) {
    return order.id;
  }), [1008, 1004]);

  assert.deepEqual(orders.list(db, { to: '2022-01-30' }).map(function (order) {
    return order.id;
  }), [1004, 1001]);

  assert.deepEqual(orders.list(db, {
    from: '2022-01-30',
    to: '2022-03-15'
  }).map(function (order) {
    return order.id;
  }), [1008, 1004]);
});

test('CURRENT BEHAVIOUR: normalizeDateKey converts ISO dates to DD/MM/YYYY', function () {
  assert.equal(dates.normalizeDateKey('2022-03-15'), '15/03/2022');
  assert.equal(dates.normalizeDateKey('15/03/2022'), '15/03/2022');
});

test('CURRENT BEHAVIOUR: numeric settlement updates customer balance', function () {
  var db = makeLedgerDb();
  var result = ledger.recordSettlement(db, 1, 500, 'upi', 'Test payment');

  assert.equal(result.ok, true);
  assert.equal(db.customers[0].totalSettled, 1700);
  assert.equal(db.customers[0].balance, 732.01);
  assert.equal(db.settlements[0].amount, 500);
});

test('CURRENT BEHAVIOUR: string settlement amount is added numerically', function () {
  var db = makeLedgerDb();
  var result = ledger.recordSettlement(db, 1, '500', 'upi', 'Test payment');

  assert.equal(result.ok, true);
  assert.equal(db.customers[0].totalSettled, 1700);
  assert.equal(db.customers[0].balance, 732.01);
  assert.equal(db.settlements[0].amount, 500);
});

test('CURRENT BEHAVIOUR: zero, negative, and nonnumeric settlements are rejected unchanged', function () {
  [0, -500, 'not-a-number'].forEach(function (amount) {
    var db = makeLedgerDb();
    var result = ledger.recordSettlement(db, 1, amount, 'cash', '');

    assert.equal(result.ok, false);
    assert.equal(db.customers[0].totalSettled, 1200);
    assert.equal(db.customers[0].balance, 1232.01);
    assert.equal(db.settlements.length, 0);
    assert.equal(db.nextSettlementId, 505);
  });
});
