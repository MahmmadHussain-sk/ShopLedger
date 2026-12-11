var dates = require('./dates');

function round2(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

function findCustomer(db, id) {
  if (!id || !db.customers) return null;
  for (var i = 0; i < db.customers.length; i++) {
    if (db.customers[i].id == id) return db.customers[i];
  }
  return null;
}

exports.findCustomer = findCustomer;

exports.listCustomers = function (db) {
  return (db.customers || []).map(function (c) {
    var openingBalance = Number(c.openingBalance) || 0;
    var totalBilled = Number(c.totalBilled) || 0;
    var totalSettled = Number(c.totalSettled) || 0;
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      type: c.type || 'Retail',
      gstin: c.gstin || '',
      creditLimit: Number(c.creditLimit) || 5000,
      openingBalance: openingBalance,
      totalBilled: totalBilled,
      totalSettled: totalSettled,
      balance: round2(openingBalance + totalBilled - totalSettled)
    };
  });
};

// Called when an order is placed with paymentMode === 'khata'
exports.chargeOrderToKhata = function (db, customerId, orderTotal) {
  var c = findCustomer(db, customerId);
  if (!c) return { ok: false, error: 'Customer account not found for Khata billing' };
  var charge = Number(orderTotal);
  if (!isFinite(charge) || charge <= 0) {
    return { ok: false, error: 'Order total must be greater than zero' };
  }
  charge = round2(charge);

  var openingBalance = Number(c.openingBalance) || 0;
  var totalBilled = Number(c.totalBilled) || 0;
  var totalSettled = Number(c.totalSettled) || 0;
  var currentBalance = round2(openingBalance + totalBilled - totalSettled);
  var projected = round2(currentBalance + charge);

  if (c.creditLimit && projected > c.creditLimit) {
    return {
      ok: false,
      error: 'Khata credit limit exceeded for ' + c.name + ' (Limit: ₹' + c.creditLimit + ', Projected: ₹' + projected.toFixed(2) + ')'
    };
  }

  c.totalBilled = round2(totalBilled + charge);
  c.balance = round2(openingBalance + c.totalBilled - totalSettled);
  return { ok: true, customer: c };
};

exports.reverseOrderDebit = function (db, customerId, orderTotal) {
  var c = findCustomer(db, customerId);
  if (!c) return;
  var openingBalance = Number(c.openingBalance) || 0;
  var totalBilled = Number(c.totalBilled) || 0;
  var totalSettled = Number(c.totalSettled) || 0;
  c.totalBilled = Math.max(0, round2(totalBilled - Number(orderTotal)));
  c.balance = round2(openingBalance + c.totalBilled - totalSettled);
};

// Records a customer payment settling their outstanding Khata balance
exports.recordSettlement = function (db, customerId, amount, mode, note) {
  var c = findCustomer(db, customerId);
  if (!c) return { ok: false, error: 'Customer not found' };

  var settlementAmount = Number(amount);
  if (!isFinite(settlementAmount) || settlementAmount <= 0) {
    return { ok: false, error: 'Settlement amount must be greater than zero' };
  }
  settlementAmount = round2(settlementAmount);

  // Update customer ledger totals
  var openingBalance = Number(c.openingBalance) || 0;
  var totalBilled = Number(c.totalBilled) || 0;
  c.totalSettled = round2((Number(c.totalSettled) || 0) + settlementAmount);
  c.balance = round2(openingBalance + totalBilled - c.totalSettled);

  var entry = {
    id: db.nextSettlementId++,
    customerId: c.id,
    customerName: c.name,
    date: dates.today(),
    amount: settlementAmount,
    mode: mode || 'upi',
    note: note || 'Khata settlement'
  };

  if (!db.settlements) db.settlements = [];
  db.settlements.unshift(entry);

  return {
    ok: true,
    settlement: entry,
    customer: c
  };
};
