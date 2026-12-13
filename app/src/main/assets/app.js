(function () {
  'use strict';
  var C = window.Core, KEY = 'quotemaker.v1';
  var $ = function (id) { return document.getElementById(id); };
  var FIELDS = ['client', 'clientPhone', 'clientAddress', 'title', 'number', 'status', 'date', 'due',
    'discount', 'discountType', 'taxRate', 'paid', 'notes'];
  var PROFILE = ['name', 'phone', 'email', 'address', 'taxId', 'currency', 'taxLabel', 'taxRate', 'payment', 'terms'];

  var data = load();
  var current = null;      /* document open in the editor */
  var isNew = false;       /* not stored until the user types something */
  var view = 'home';
  var pages = [];

  function load() {
    var raw = null;
    try {
      raw = localStorage.getItem(KEY);
      if (raw) return C.cleanData(JSON.parse(raw));
    } catch (e) {
      /* keep the unreadable copy instead of silently overwriting it */
      try { if (raw) localStorage.setItem(KEY + '.damaged', raw); } catch (ignore) {}
    }
    return C.cleanData({ docs: [], profile: {} });
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { toast('Could not save. Free some phone storage.'); }
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 3500);
  }
  var modalAction = null;
  function ask(msg, action) { $('modalText').textContent = msg; modalAction = action; $('modal').hidden = false; }
  $('modalNo').onclick = function () { $('modal').hidden = true; };
  $('modalYes').onclick = function () { $('modal').hidden = true; if (modalAction) modalAction(); };

  function show(name) {
    view = name;
    $('toast').hidden = true;
    ['home', 'editor', 'viewer', 'settings'].forEach(function (id) { $(id).hidden = id !== name; });
    $('back').hidden = name === 'home';
    $('openSettings').hidden = name !== 'home';
    $('heading').textContent = name === 'home' ? 'Quote Maker'
      : name === 'settings' ? 'My business'
      : (current.type === 'invoice' ? 'Invoice ' : 'Quotation ') + current.number;
    window.scrollTo(0, 0);
  }

  /* Returns false when already at home, so Android can close the app. */
  window.appBack = function () {
    if (!$('modal').hidden) { $('modal').hidden = true; return true; }
    if (view === 'viewer') { show('editor'); return true; }
    if (view === 'editor' || view === 'settings') { renderList(); show('home'); return true; }
    return false;
  };
  $('back').onclick = function () { window.appBack(); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function renderList() {
    var q = $('search').value.trim().toLowerCase(), list = $('list');
    list.textContent = '';
    var docs = data.docs.filter(function (d) {
      return !q || (d.client + ' ' + d.number + ' ' + d.title).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return b.updated - a.updated; });
    if (!docs.length) {
      list.appendChild(el('div', 'empty', data.docs.length ? 'No matches.'
        : 'No documents yet. Add your business details with "My business", then tap + Quotation.'));
    }
    docs.forEach(function (d) {
      var card = el('button', 'card'); card.type = 'button';
      var a = el('div', 'line'), b = el('div', 'line');
      a.appendChild(el('strong', '', d.client || 'No client name'));
      a.appendChild(el('strong', '', C.money(C.totals(d).total, d.currency || data.profile.currency)));
      b.appendChild(el('small', '', d.number + (d.date ? ' · ' + d.date : '')));
      b.appendChild(el('small', '', d.status));
      card.appendChild(a); card.appendChild(b);
      card.onclick = function () { open(d, false); };
      list.appendChild(card);
    });
  }
  $('search').oninput = renderList;

  function today(plus) {
    var d = new Date();
    d.setDate(d.getDate() + (plus || 0));
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function newId() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function create(type) {
    var p = data.profile;
    open({ id: newId(), type: type, number: C.nextNumber(data.docs, type), status: 'Draft', date: today(),
      due: today(15), client: '', clientPhone: '', clientAddress: '', title: '', discount: '',
      discountType: 'amount', taxRate: p.taxRate, taxLabel: p.taxLabel, currency: p.currency, paid: '',
      notes: p.terms, items: [blankItem()], updated: 0 }, true);
  }
  $('newQuote').onclick = function () { create('quote'); };
  $('newInvoice').onclick = function () { create('invoice'); };

  function blankItem() { return { desc: '', qty: '1', unit: '', rate: '' }; }
  function isBlank(it) { return !it.desc.trim() && !C.num(it.rate); }

  function open(doc, fresh) {
    current = doc; isNew = !!fresh;
    FIELDS.forEach(function (f) { $(f).value = current[f]; });
    $('quick').value = '';
    $('dueLabel').textContent = current.type === 'invoice' ? 'Payment due' : 'Valid until';
    $('taxName').textContent = current.taxLabel || data.profile.taxLabel;
    $('convert').hidden = current.type === 'invoice';
    fillSuggestions();
    renderItems();
    updateTotals();
    show('editor');
  }

  function changed() {
    if (!current) return;
    if (isNew) { data.docs.push(current); isNew = false; }
    current.updated = Date.now();
    persist();
    updateTotals();
  }
  FIELDS.forEach(function (f) {
    $(f).addEventListener('input', function () {
      current[f] = $(f).value;
      changed();
      if (f === 'number') $('heading').textContent = (current.type === 'invoice' ? 'Invoice ' : 'Quotation ') + current.number;
    });
  });
  /* picking a known client fills in their phone and address */
  $('client').addEventListener('change', function () {
    var match = data.docs.filter(function (d) { return d !== current && d.client === current.client; }).pop();
    if (!match) return;
    ['clientPhone', 'clientAddress'].forEach(function (f) {
      if (!current[f] && match[f]) { current[f] = match[f]; $(f).value = match[f]; }
    });
    changed();
  });

  function savedItems() {
    var map = new Map();
    data.docs.slice().sort(function (a, b) { return a.updated - b.updated; }).forEach(function (d) {
      d.items.forEach(function (it) { if (it.desc.trim() && C.num(it.rate)) map.set(it.desc.trim(), it); });
    });
    return map;
  }
  function fillList(id, values) {
    $(id).textContent = '';
    values.forEach(function (v) { var o = el('option'); o.value = v; $(id).appendChild(o); });
  }
  function fillSuggestions() {
    fillList('saved', Array.from(savedItems().keys()));
    fillList('clients', Array.from(new Set(data.docs.map(function (d) { return d.client; }).filter(Boolean))));
  }

  function renderItems() {
    var box = $('items');
    box.textContent = '';
    current.items.forEach(function (it, i) {
      var card = el('div', 'item'), grid = el('div', 'three'), foot = el('div', 'foot');
      function field(label, key, attrs) {
        var l = el('label', '', label), input = el(key === 'unit' ? 'select' : 'input');
        if (key === 'unit') {
          var units = C.UNITS.indexOf(it.unit) >= 0 ? C.UNITS : C.UNITS.concat(it.unit);
          units.forEach(function (u) { var o = el('option', '', u || '-'); o.value = u; input.appendChild(o); });
        }
        for (var a in attrs) input.setAttribute(a, attrs[a]);
        input.dataset.key = key;
        input.value = it[key];
        input.addEventListener('input', function () { it[key] = input.value; changed(); });
        l.appendChild(input);
        return l;
      }
      var desc = field('Description', 'desc', { list: 'saved', autocomplete: 'off' });
      desc.lastChild.addEventListener('change', function () {
        var known = savedItems().get(it.desc.trim());
        if (known && !C.num(it.rate)) { it.rate = known.rate; it.unit = known.unit; renderItems(); changed(); }
      });
      card.appendChild(desc);
      var number = { type: 'number', inputmode: 'decimal', min: '0', step: 'any' };
      grid.appendChild(field('Qty', 'qty', number));
      grid.appendChild(field('Unit', 'unit', {}));
      grid.appendChild(field('Rate', 'rate', number));
      card.appendChild(grid);
      foot.appendChild(el('strong', 'amount'));
      var remove = el('button', '', 'Remove'); remove.type = 'button';
      remove.onclick = function () {
        current.items.splice(i, 1);
        if (!current.items.length) current.items.push(blankItem());
        renderItems(); changed();
      };
      foot.appendChild(remove);
      card.appendChild(foot);
      box.appendChild(card);
    });
  }

  function updateTotals() {
    var t = C.totals(current), cur = current.currency || data.profile.currency, box = $('totals');
    Array.prototype.forEach.call(document.querySelectorAll('.amount'), function (n, i) {
      n.textContent = C.money(t.lines[i] || 0, cur);
    });
    box.textContent = '';
    function row(label, value, cls) {
      var d = el('div', cls); d.appendChild(el('span', '', label)); d.appendChild(el('span', '', value)); box.appendChild(d);
    }
    row('Subtotal', C.money(t.subtotal, cur));
    if (t.discount) row('Discount', '- ' + C.money(t.discount, cur));
    if (t.tax) row(current.taxLabel || data.profile.taxLabel, C.money(t.tax, cur));
    row('Total', C.money(t.total, cur), 'grand');
    if (t.paid) row('Balance due', C.money(t.balance, cur));
  }

  $('addItem').onclick = function () {
    current.items.push(blankItem()); renderItems(); changed();
    var inputs = document.querySelectorAll('[data-key="desc"]');
    inputs[inputs.length - 1].focus();
  };
  function addQuick() {
    var found = C.parseQuick($('quick').value);
    if (!found.length) return 0;
    var known = savedItems();
    current.items = current.items.filter(function (it) { return !isBlank(it); }).concat(found.map(function (f) {
      var k = !f.rate && known.get(f.desc);
      return { desc: f.desc, qty: String(f.qty), unit: f.unit || (k ? k.unit : ''), rate: k ? k.rate : (f.rate ? String(f.rate) : '') };
    }));
    $('quick').value = '';
    renderItems(); changed();
    return found.length;
  }
  $('quickAdd').onclick = function () {
    var n = addQuick();
    toast(n ? n + ' item(s) added. Please check them.' : 'Type an item first.');
  };

  $('duplicate').onclick = function () { copyDoc(current.type); toast('Copy created.'); };
  $('convert').onclick = function () {
    if (current.status === 'Draft' || current.status === 'Sent') current.status = 'Accepted';
    changed();
    copyDoc('invoice'); toast('Invoice created from this quotation.');
  };
  function copyDoc(type) {
    var copy = JSON.parse(JSON.stringify(current));
    copy.id = newId(); copy.type = type; copy.number = C.nextNumber(data.docs, type);
    copy.status = 'Draft'; copy.date = today(); copy.due = today(15); copy.paid = '';
    open(copy, true); changed();
  }
  $('delete').onclick = function () {
    ask('Delete ' + current.number + '? This cannot be undone.', function () {
      data.docs = data.docs.filter(function (d) { return d.id !== current.id; });
      persist(); renderList(); show('home');
    });
  };

  function loadImage(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }
  $('preview').onclick = function () {
    addQuick();   /* never lose text left in the quick add box */
    var items = current.items.filter(function (it) { return !isBlank(it); });
    if (!current.client.trim()) { toast('Enter the client name.'); $('client').focus(); return; }
    if (!items.length) { toast('Add at least one item.'); return; }
    if (items.some(function (it) { return !it.desc.trim() || !C.num(it.qty) || !C.num(it.rate); })) {
      toast('Every item needs a description, quantity and rate.'); return;
    }
    var doc = Object.assign({}, current, { items: items }), opened = current;
    loadImage(data.profile.logo).then(function (logo) {
      if (current !== opened || view !== 'editor') return;
      try { pages = window.Render.draw(doc, data.profile, logo); }
      catch (e) { toast('Could not create the preview.'); return; }
      $('pages').textContent = '';
      pages.forEach(function (c) { $('pages').appendChild(c); });
      show('viewer');
      if (!data.profile.name) toast('Tip: add your business name in "My business".');
    });
  };

  function base64ToBytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToBase64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(s);
  }
  function makePdf() {
    return C.buildPdf(pages.map(function (c) {
      return { jpeg: base64ToBytes(c.toDataURL('image/jpeg', 0.9).split(',')[1]), width: c.width, height: c.height };
    }));
  }
  function fileName() {
    return (current.number + '-' + current.client).replace(/[^\p{L}\p{M}\p{N}-]+/gu, '_').slice(0, 60) + '.pdf';
  }

  /* Inside the Android app window.Android handles files. In a normal browser we fall back. */
  function download(bytes, name, mime) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: mime }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function deliver(action, bytes, name, mime) {
    try {
      if (window.Android) window.Android[action](bytesToBase64(bytes), name, mime);
      else if (action === 'shareFile' && navigator.canShare &&
               navigator.canShare({ files: [new File([bytes], name, { type: mime })] })) {
        navigator.share({ files: [new File([bytes], name, { type: mime })] }).catch(function () {});
      } else download(bytes, name, mime);
      return true;
    } catch (e) { toast('Could not export the file.'); return false; }
  }
  $('share').onclick = function () {
    if (deliver('shareFile', makePdf(), fileName(), 'application/pdf') && current.status === 'Draft') {
      current.status = 'Sent'; $('status').value = 'Sent'; changed();
    }
  };
  $('save').onclick = function () { deliver('saveFile', makePdf(), fileName(), 'application/pdf'); };

  window.onNativeMessage = toast;

  /* Business settings */
  $('openSettings').onclick = function () {
    PROFILE.forEach(function (f) { $('p_' + f).value = data.profile[f]; });
    showLogo(); show('settings');
  };
  PROFILE.forEach(function (f) {
    $('p_' + f).addEventListener('input', function () {
      data.profile[f] = $('p_' + f).value.trim() ? $('p_' + f).value : (f === 'currency' ? '₹' : f === 'taxLabel' ? 'Tax' : '');
      persist();
    });
  });
  function showLogo() {
    $('logoBox').hidden = !data.profile.logo;
    if (data.profile.logo) $('logoImg').src = data.profile.logo;
  }
  $('logoFile').onchange = function () {
    var file = this.files[0];
    this.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      loadImage(reader.result).then(function (img) {
        if (!img) return toast('That image could not be read.');
        var k = Math.min(400 / img.width, 400 / img.height, 1), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        data.profile.logo = c.toDataURL('image/png');
        persist(); showLogo();
      });
    };
    reader.readAsDataURL(file);
  };
  $('removeLogo').onclick = function () { data.profile.logo = ''; persist(); showLogo(); };

  $('backup').onclick = function () {
    deliver('saveFile', new TextEncoder().encode(JSON.stringify(data)), 'quotemaker-backup-' + today() + '.json', 'application/json');
  };
  $('restore').onchange = function () {
    var file = this.files[0];
    this.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var next;
      try { next = C.cleanData(JSON.parse(reader.result)); }
      catch (e) { return toast('That is not a valid backup file.'); }
      ask('Replace everything on this phone with this backup (' + next.docs.length + ' documents)?', function () {
        data = next; persist(); renderList(); show('home'); toast('Backup restored.');
      });
    };
    reader.readAsText(file);
  };

  C.STATUSES.forEach(function (s) { var o = el('option', '', s); o.value = s; $('status').appendChild(o); });
  renderList();
  show('home');
})();
