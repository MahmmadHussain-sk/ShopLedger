var test = require('node:test');
var assert = require('node:assert');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function item(id, sku, name, hsn, price, qty) {
  return {
    id: id,
    sku: sku,
    name: name,
    hsn: hsn,
    gstRate: null,
    price: price,
    qty: qty
  };
}

function assertOrderFigures(order, expected) {
  var checkout = pricing.computeTotals(order.items, order.coupon);
  var printed = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: printed.subtotal,
    discount: printed.discount,
    tax: printed.tax,
    cgst: printed.cgst,
    sgst: printed.sgst,
    total: printed.total
  }, expected);

  assert.deepEqual({
    subtotal: printed.subtotal,
    discount: printed.discount,
    tax: printed.tax,
    cgst: printed.cgst,
    sgst: printed.sgst,
    total: printed.total
  }, {
    subtotal: checkout.subtotal,
    discount: checkout.discount,
    tax: checkout.tax,
    cgst: checkout.cgst,
    sgst: checkout.sgst,
    total: checkout.total
  });
}

test('CURRENT BEHAVIOUR: #1001 mixed 5% and 12% HSN lines without a coupon', function () {
  assertOrderFigures({
    items: [
      item(1, 'GRN-001', 'Indrayani Basmati Rice 5kg', '1006', 640, 1),
      item(6, 'DEMO-006', 'Demo Ghee 500ml', '0405', 450, 1)
    ],
    coupon: ''
  }, {
    subtotal: 1090,
    discount: 0,
    tax: 86,
    cgst: 43,
    sgst: 43,
    total: 1176
  });
});

test('CURRENT BEHAVIOUR: #1002 applies SAVE10 before GST', function () {
  var order = {
    items: [
      item(1, 'GRN-001', 'Indrayani Basmati Rice 5kg', '1006', 640, 1),
      item(4, 'DEMO-004', 'Demo Sunflower Oil 1L', '1512', 190, 2)
    ],
    coupon: 'SAVE10'
  };
  assertOrderFigures(order, {
    subtotal: 1020,
    discount: 102,
    tax: 45.9,
    cgst: 22.95,
    sgst: 22.95,
    total: 963.9
  });

  var printed = invoice.computeInvoiceFigures(order);
  assert.deepEqual(printed.rows.map(function (line) {
    return { gstPercent: line.gstPercent, discount: line.discount, taxable: line.taxable, tax: line.lineTax };
  }), [
    { gstPercent: 5, discount: 64, taxable: 576, tax: 28.8 },
    { gstPercent: 5, discount: 38, taxable: 342, tax: 17.1 }
  ]);
});

test('CURRENT BEHAVIOUR: #1004 caps SAVE10 discount at ₹150 before GST', function () {
  var order = {
    items: [
      item(5, 'OIL-002', 'Cold-Pressed Groundnut Oil 5L', '1508', 1120, 2)
    ],
    coupon: 'SAVE10'
  };
  assertOrderFigures(order, {
    subtotal: 2240,
    discount: 150,
    tax: 104.5,
    cgst: 52.25,
    sgst: 52.25,
    total: 2194.5
  });
  assert.equal(invoice.computeInvoiceFigures(order).rows[0].discount, 150);
});

test('CURRENT BEHAVIOUR: #1008 uses 18% GST for both lines without a coupon', function () {
  assertOrderFigures({
    items: [
      item(8, 'BEV-001', 'Assam CTC Masala Chai 250g', '0902', 140, 1),
      item(12, 'BEV-003', 'Kokum Sherbet Concentrate 750ml', '2106', 180, 2)
    ],
    coupon: ''
  }, {
    subtotal: 500,
    discount: 0,
    tax: 90,
    cgst: 45,
    sgst: 45,
    total: 590
  });
});
