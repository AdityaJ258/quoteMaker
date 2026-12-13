/* Pure logic: money, totals, numbering, quick-add parsing, PDF container, backup checks.
   No DOM access, so it can be unit tested with Node. */
(function (root) {
  'use strict';

  var UNITS = ['', 'pcs', 'hr', 'day', 'job', 'sqft', 'sqm', 'm', 'ft', 'kg', 'ltr', 'set', 'month'];
  var STATUSES = ['Draft', 'Sent', 'Accepted', 'Paid', 'Declined'];

  function num(v) {
    var n = parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
    return isFinite(n) && n > 0 ? Math.min(n, 1e11) : 0;
  }
  /* All money is computed in whole cents/paise to avoid floating point drift. */
  function toMinor(v) { return Math.round(v * 100 + 1e-6); }

  function totals(doc) {
    var lines = (doc.items || []).map(function (it) {
      return toMinor(num(it.qty) * num(it.rate));
    });
    var sub = lines.reduce(function (a, b) { return a + b; }, 0);
    var disc = doc.discountType === 'percent'
      ? Math.round(sub * Math.min(num(doc.discount), 100) / 100)
      : Math.min(toMinor(num(doc.discount)), sub);
    var taxable = sub - disc;
    var tax = Math.round(taxable * num(doc.taxRate) / 100);
    var total = taxable + tax;
    var paid = Math.min(toMinor(num(doc.paid)), total);
    return {
      lines: lines.map(function (l) { return l / 100; }),
      subtotal: sub / 100, discount: disc / 100, tax: tax / 100,
      total: total / 100, paid: paid / 100, balance: (total - paid) / 100
    };
  }

  function money(value, currency) {
    var locale = currency === '₹' || currency === 'Rs.' ? 'en-IN' : 'en-US';
    var s = Math.abs(value).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    var sep = /[A-Za-z.]$/.test(currency) ? ' ' : '';
    return (value < 0 ? '-' : '') + currency + sep + s;
  }

  function nextNumber(docs, type) {
    var prefix = type === 'invoice' ? 'INV-' : 'Q-';
    var max = 0;
    docs.forEach(function (d) {
      var m = String(d.number || '').match(new RegExp('^' + prefix + '(\\d+)$'));
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    var n = String(max + 1);
    while (n.length < 4) n = '0' + n;
    return prefix + n;
  }

  /* Understands one item per line, for example:
       Fan repair 350
       2 x Fan repair @ 350
       Wall painting 1200 sqft @ 18
       Design work 5 hr x 800                                    */
  function parseLine(line) {
    var s = String(line).trim().replace(/[₹$€£]|\bRs\.?(?=\s*\d)/gi, '').trim();
    if (!s) return null;
    var unitAlt = 'pcs|pc|nos|hrs|hr|hours|hour|days|day|job|sqft|sq ft|sqm|meters|meter|m|ft|kg|ltr|litres|litre|sets|set|months|month';
    var unitMap = { pc: 'pcs', nos: 'pcs', hrs: 'hr', hours: 'hr', hour: 'hr', days: 'day', 'sq ft': 'sqft',
      meters: 'm', meter: 'm', litres: 'ltr', litre: 'ltr', sets: 'set', months: 'month' };
    var rateMatch = s.match(/^(.*?)(?:\s*@\s*|\s+(?:at|x)\s+|\s*[:=]\s*|\s+-\s+|\s+)(\d[\d,]*(?:\.\d+)?)(?:\s*\/-)?$/i);
    if (!rateMatch) return { desc: s, qty: 1, unit: '', rate: 0 };
    var head = rateMatch[1].trim(), rate = num(rateMatch[2]), qty = 1, unit = '', m;
    var lead = head.match(new RegExp('^(\\d+(?:\\.\\d+)?)\\s*(?:(' + unitAlt + ')\\b|[x×*](?=\\s))\\s*(?:of\\s+)?(.+)$', 'i'));
    var trail = head.match(new RegExp('^(.+?)\\s+(\\d[\\d,]*(?:\\.\\d+)?)\\s*(' + unitAlt + ')$', 'i'));
    var trailX = head.match(/^(.+?)\s+[x×*]\s*(\d+(?:\.\d+)?)$/i);
    if (lead) { qty = num(lead[1]); unit = lead[2] || ''; head = lead[3]; }
    else if (trail) { head = trail[1]; qty = num(trail[2]); unit = trail[3]; }
    else if (trailX) { head = trailX[1]; qty = num(trailX[2]); }
    else if ((m = head.match(/^(\d+)\s+(?!(?:bhk|rk|inch|seater|ton|core|star|gb|tb|mm|cm|kw|hp|watt)\b)(.+)$/i))) { qty = num(m[1]); head = m[2]; }
    unit = unit.toLowerCase();
    unit = unitMap[unit] || unit;
    return { desc: head.trim(), qty: qty || 1, unit: unit, rate: rate };
  }
  function parseQuick(text) {
    return String(text || '').split(/[\n;]+/).map(parseLine).filter(Boolean);
  }

  /* Wraps JPEG page images into an A4 PDF. pages: [{jpeg: Uint8Array, width, height}] */
  function buildPdf(pages) {
    var chunks = [], offsets = [], length = 0;
    function push(data) {
      if (typeof data === 'string') {
        var bytes = new Uint8Array(data.length);
        for (var i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i) & 255;
        data = bytes;
      }
      chunks.push(data); length += data.length;
    }
    function obj(id, body, stream) {
      offsets[id] = length;
      push(id + ' 0 obj\n' + body + '\n');
      if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
      push('endobj\n');
    }
    push('%PDF-1.4\n');
    var kids = pages.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids + '] >>');
    pages.forEach(function (p, i) {
      var page = 3 + i * 3, content = page + 1, image = page + 2;
      var draw = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
      obj(page, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ' + content +
        ' 0 R /Resources << /XObject << /Im0 ' + image + ' 0 R >> >> >>');
      obj(content, '<< /Length ' + draw.length + ' >>', draw);
      obj(image, '<< /Type /XObject /Subtype /Image /Width ' + p.width + ' /Height ' + p.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>', p.jpeg);
    });
    var count = 3 + pages.length * 3, xref = length;
    push('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (var id = 1; id < count; id++) push(('000000000' + offsets[id]).slice(-10) + ' 00000 n \n');
    push('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var out = new Uint8Array(length), at = 0;
    chunks.forEach(function (c) { out.set(c, at); at += c.length; });
    return out;
  }

  /* Accepts only well formed data so a bad backup file can never break the app. */
  function cleanData(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.docs)) throw new Error('Not a Quote Maker backup');
    function str(v) { return typeof v === 'string' || typeof v === 'number' ? String(v) : ''; }
    function pick(src, keys) {
      var o = {};
      keys.forEach(function (k) { o[k] = str(src && src[k]); });
      return o;
    }
    var profile = pick(raw.profile, ['name', 'phone', 'email', 'address', 'taxId', 'currency', 'taxLabel', 'taxRate', 'payment', 'terms', 'logo']);
    profile.currency = profile.currency || '₹';
    profile.taxLabel = profile.taxLabel || 'Tax';
    if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(profile.logo)) profile.logo = '';
    var docs = raw.docs.filter(function (d) { return d && typeof d === 'object'; }).map(function (d, i) {
      var o = pick(d, ['id', 'number', 'date', 'due', 'client', 'clientPhone', 'clientAddress', 'title',
        'discount', 'taxRate', 'paid', 'notes', 'currency', 'taxLabel']);
      o.id = o.id || 'r' + Date.now() + '-' + i;
      o.type = d.type === 'invoice' ? 'invoice' : 'quote';
      o.status = STATUSES.indexOf(d.status) >= 0 ? d.status : 'Draft';
      o.discountType = d.discountType === 'percent' ? 'percent' : 'amount';
      o.updated = Number(d.updated) || 0;
      o.items = (Array.isArray(d.items) ? d.items : []).map(function (it) {
        return pick(it, ['desc', 'qty', 'unit', 'rate']);
      });
      return o;
    });
    return { profile: profile, docs: docs };
  }

  var api = { UNITS: UNITS, STATUSES: STATUSES, num: num, totals: totals, money: money,
    nextNumber: nextNumber, parseQuick: parseQuick, buildPdf: buildPdf, cleanData: cleanData };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(this);
