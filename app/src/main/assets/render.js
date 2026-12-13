/* Draws a document onto A4 canvases. The same canvases are used for preview and PDF,
   so what the user sees is exactly what the client receives. Any language and currency works. */
(function (root) {
  'use strict';
  var W = 1240, H = 1754, M = 80, BOTTOM = H - 110;
  var INK = '#1d2430', MUTED = '#667085', LINE = '#d9dee7', ACCENT = '#1557c0';

  function font(size, bold) { return (bold ? '700 ' : '400 ') + size + 'px Roboto, "Noto Sans", Arial, sans-serif'; }

  function wrap(ctx, text, width) {
    var out = [];
    String(text || '').split('\n').forEach(function (para) {
      var line = '';
      para.split(/\s+/).filter(Boolean).forEach(function (word) {
        var test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width <= width) { line = test; return; }
        if (line) out.push(line);
        line = '';
        Array.from(word).forEach(function (ch) {   /* break very long words */
          if (ctx.measureText(line + ch).width > width && line) { out.push(line); line = ''; }
          line += ch;
        });
      });
      out.push(line);
    });
    return out;
  }

  function prettyDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return '';
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + m[1];
  }

  function draw(doc, profile, logo) {
    var pages = [], ctx, y;
    var currency = doc.currency || profile.currency;
    var t = root.Core.totals(doc);
    function cash(v) { return root.Core.money(v, currency); }

    function newPage() {
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = 'top';
      pages.push(c);
      y = M;
    }
    function need(h) { if (y + h > BOTTOM) { newPage(); return true; } return false; }
    function text(str, x, yy, size, opts) {
      opts = opts || {};
      ctx.font = font(size, opts.bold);
      ctx.fillStyle = opts.color || INK;
      ctx.textAlign = opts.align || 'left';
      if (opts.max) ctx.fillText(str, x, yy, opts.max); else ctx.fillText(str, x, yy);
    }
    function block(str, x, width, size, opts) {
      opts = opts || {};
      ctx.font = font(size, opts.bold);
      wrap(ctx, str, width).forEach(function (line) {
        need(size * 1.45);
        text(line, x, y, size, opts);
        y += size * 1.45;
      });
    }
    function rule(color, weight) {
      ctx.fillStyle = color || LINE;
      ctx.fillRect(M, y, W - 2 * M, weight || 2);
    }

    newPage();
    /* Header: business on the left, document details on the right */
    var top = y;
    if (logo && logo.width) {
      var k = Math.min(260 / logo.width, 140 / logo.height, 1);
      ctx.drawImage(logo, M, y, logo.width * k, logo.height * k);
      y += logo.height * k + 16;
    }
    block(profile.name || 'Your business name', M, 620, 40, { bold: true });
    [profile.address, profile.phone, profile.email, profile.taxId].forEach(function (v) {
      if (v) block(v, M, 620, 24, { color: MUTED });
    });
    var leftEnd = y, ry = top, right = W - M;
    text(doc.type === 'invoice' ? 'INVOICE' : 'QUOTATION', right, ry, 52, { bold: true, color: ACCENT, align: 'right' });
    ry += 74;
    var meta = [['No.', doc.number], ['Date', prettyDate(doc.date)],
      [doc.type === 'invoice' ? 'Due' : 'Valid until', prettyDate(doc.due)]];
    meta.forEach(function (row) {
      if (!row[1]) return;
      text(row[0] + ':  ' + row[1], right, ry, 25, { align: 'right', max: 400 });
      ry += 38;
    });
    y = Math.max(leftEnd, ry) + 30;
    rule(ACCENT, 4); y += 30;

    text(doc.type === 'invoice' ? 'BILL TO' : 'PREPARED FOR', M, y, 21, { bold: true, color: MUTED }); y += 34;
    block(doc.client || 'Client', M, W - 2 * M, 32, { bold: true });
    if (doc.clientAddress) block(doc.clientAddress, M, 700, 24, { color: MUTED });
    if (doc.clientPhone) block(doc.clientPhone, M, 700, 24, { color: MUTED });
    if (doc.title) { y += 14; block(doc.title, M, W - 2 * M, 28, { bold: true }); }
    y += 26;

    /* Item table */
    var cDesc = M + 16, cQty = 760, cRate = 940, cAmt = W - M - 16;
    function tableHead() {
      ctx.fillStyle = ACCENT; ctx.fillRect(M, y, W - 2 * M, 52);
      var o = { bold: true, color: '#fff' }, or = { bold: true, color: '#fff', align: 'right' };
      text('Description', cDesc, y + 13, 24, o);
      text('Qty', cQty, y + 13, 24, or);
      text('Rate', cRate, y + 13, 24, or);
      text('Amount', cAmt, y + 13, 24, or);
      y += 52;
    }
    need(150); tableHead();
    doc.items.forEach(function (it, i) {
      ctx.font = font(25);
      var lines = wrap(ctx, it.desc || 'Item', 540);
      var first = true;
      while (lines.length) {   /* a very long description may continue on the next page */
        if (y + 70 > BOTTOM) { newPage(); tableHead(); }
        var fit = Math.max(1, Math.floor((BOTTOM - y - 30) / 36));
        var part = lines.splice(0, fit);
        part.forEach(function (l, n) { text(l, cDesc, y + 15 + n * 36, 25); });
        if (first) {
          var qty = String(root.Core.num(it.qty)) + (it.unit ? ' ' + it.unit : '');
          text(qty, cQty, y + 15, 25, { align: 'right', max: 140 });
          text(cash(root.Core.num(it.rate)), cRate, y + 15, 25, { align: 'right', max: 170 });
          text(cash(t.lines[i]), cAmt, y + 15, 25, { align: 'right', max: 204 });
          first = false;
        }
        y += part.length * 36 + 26;
        rule();
      }
    });
    y += 24;

    /* Totals are kept together on one page */
    var rows = [['Subtotal', cash(t.subtotal)]];
    if (t.discount) rows.push(['Discount', '- ' + cash(t.discount)]);
    if (t.tax) rows.push([(doc.taxLabel || profile.taxLabel) + ' (' + root.Core.num(doc.taxRate) + '%)', cash(t.tax)]);
    need(rows.length * 44 + 90 + (t.paid ? 100 : 0));
    function totalRow(label, value) {
      text(label, 690, y, 26, { color: MUTED, max: 250 });
      text(value, cAmt, y, 26, { align: 'right', max: 260 });
      y += 44;
    }
    rows.forEach(function (r) { totalRow(r[0], r[1]); });
    ctx.fillStyle = '#eaf1fd'; ctx.fillRect(670, y, W - M - 670, 66);
    text('Total', 690, y + 16, 32, { bold: true });
    text(cash(t.total), cAmt, y + 16, 32, { bold: true, align: 'right', max: 330 });
    y += 84;
    if (t.paid) { totalRow('Paid / advance', cash(t.paid)); totalRow('Balance due', cash(t.balance)); }

    [['Payment details', profile.payment], ['Notes and terms', doc.notes]].forEach(function (s) {
      if (!s[1]) return;
      y += 30; need(90);
      text(s[0], M, y, 25, { bold: true }); y += 40;
      block(s[1], M, W - 2 * M, 23, { color: MUTED });
    });

    if (pages.length > 1) {
      pages.forEach(function (c, i) {
        var x = c.getContext('2d');
        x.font = font(20); x.fillStyle = MUTED; x.textAlign = 'right'; x.textBaseline = 'top';
        x.fillText((doc.number || '') + '  ·  Page ' + (i + 1) + ' of ' + pages.length, W - M, H - 70);
      });
    }
    return pages;
  }

  root.Render = { draw: draw, wrap: wrap };
})(this);
