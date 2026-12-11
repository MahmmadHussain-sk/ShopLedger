var config = require('../config');

function roundNumber(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

function find(products, id) {
  for (var i = 0; i < products.length; i++) {
    if (products[i].id == id) return products[i];
  }
  return null;
}

exports.find = find;

// Vikram (2021-06): sellable stock excludes units held for wholesale quotes
function getSellableStock(product) {
  if (!product) return 0;
  var reserved = Number(product.reserved || 0);
  return Math.max(0, Number(product.stock || 0) - reserved);
}

exports.getSellableStock = getSellableStock;

// returns {ok: true} or {ok: false, msg: '...'}
exports.check = function (products, items) {
  var requested = {};
  for (var i = 0; i < items.length; i++) {
    var id = items[i].id != null ? items[i].id : items[i].productId;
    var p = find(products, id);
    if (!p) return { ok: false, msg: 'Unknown product ' + items[i].id };
    var qty = Number(items[i].qty);
    if (!isFinite(qty) || qty < 1 || Math.floor(qty) !== qty) {
      return { ok: false, msg: p.name + ' has an invalid quantity' };
    }
    requested[p.id] = (requested[p.id] || 0) + qty;
  }
  for (var key in requested) {
    var product = find(products, key);
    var sellable = getSellableStock(product);
    if (requested[key] > sellable) {
      return {
        ok: false,
        msg: product.name + ' is out of stock (' + sellable + ' sellable available)'
      };
    }
  }
  return { ok: true };
};

// Deducts committed order quantities from physical stock
exports.reserve = function (products, items) {
  var reserved = {};
  for (var i = 0; i < items.length; i++) {
    var id = items[i].id != null ? items[i].id : items[i].productId;
    reserved[id] = (reserved[id] || 0) + Number(items[i].qty);
  }
  for (var key in reserved) {
    var p = find(products, key);
    if (p) {
      p.stock = roundNumber((p.stock || 0) - reserved[key]);
    }
  }
};

// Returns committed units to physical stock when an order is cancelled.
exports.release = function (products, items) {
  var released = {};
  for (var i = 0; i < items.length; i++) {
    var id = items[i].id != null ? items[i].id : items[i].productId;
    released[id] = (released[id] || 0) + Number(items[i].qty);
  }
  for (var key in released) {
    var p = find(products, key);
    if (!p) continue;
    p.stock = roundNumber((p.stock || 0) + released[key]);
  }
};

exports.summarize = function (products) {
  var totalSkus = products.length;
  var outOfStockCount = 0;
  var lowStockCount = 0;
  var totalValuation = 0;

  for (var i = 0; i < products.length; i++) {
    var p = products[i];
    var sellable = getSellableStock(p);
    var reorder = p.reorderLevel || config.inventory.defaultReorderLevel;

    totalValuation += Number(p.stock || 0) * Number(p.price || 0);
    if (sellable === 0) {
      outOfStockCount++;
    } else if (sellable <= reorder) {
      lowStockCount++;
    }
  }

  return {
    totalSkus: totalSkus,
    outOfStockCount: outOfStockCount,
    lowStockCount: lowStockCount,
    totalValuation: Math.round(totalValuation * 100) / 100
  };
};
