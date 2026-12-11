// Date utilities for ShopLedger (Indian DD/MM/YYYY format)

function pad2(n) {
  return ('0' + n).slice(-2);
}

exports.today = function () {
  var d = new Date();
  return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
};

// Added for date-picker filtering (Vikram, Oct 2021)
// Accepts either DD/MM/YYYY or YYYY-MM-DD and normalizes for string comparison
exports.normalizeDateKey = function (str) {
  if (!str) return '';
  var s = String(str).trim();
  if (s.indexOf('-') !== -1) {
    // HTML5 input[type="date"] sends YYYY-MM-DD; convert to DD/MM/YYYY to match db.json
    var p = s.split('-');
    if (p.length === 3) {
      return p[2] + '/' + p[1] + '/' + p[0];
    }
  }
  return s;
};

exports.dateSortKey = function (str) {
  var s = exports.normalizeDateKey(str);
  var parts = s.split('/');
  if (parts.length !== 3) return '';
  var ddNum = parseInt(parts[0], 10);
  var mmNum = parseInt(parts[1], 10);
  var yyyyNum = parseInt(parts[2], 10);
  if (!isFinite(ddNum) || !isFinite(mmNum) || !isFinite(yyyyNum)) return '';
  if (ddNum < 1 || ddNum > 31 || mmNum < 1 || mmNum > 12 || yyyyNum < 1000) return '';
  var maxDay = new Date(yyyyNum, mmNum, 0).getDate();
  if (ddNum > maxDay) return '';
  var dd = pad2(ddNum);
  var mm = pad2(mmNum);
  var yyyy = String(yyyyNum);
  return yyyy + '-' + mm + '-' + dd;
};

exports.getFiscalYear = function (dateStr) {
  var s = exports.normalizeDateKey(dateStr);
  var parts = s.split('/');
  if (parts.length !== 3) return 'FY21-22';
  var month = parseInt(parts[1], 10);
  var year = parseInt(parts[2], 10);
  if (month >= 4) {
    return 'FY' + String(year).slice(-2) + '-' + String(year + 1).slice(-2);
  }
  return 'FY' + String(year - 1).slice(-2) + '-' + String(year).slice(-2);
};
