/*
 * app.js — Datenmodell, Rotationslogik, Plan-Verwaltung und Oberfläche.
 */
(function () {
  'use strict';

  var GROUP_COUNT = 8;
  // Bei jeder Aktualisierung erhoehen und in index.html die ?v=-Nummer
  // der <script>-Zeilen mitziehen.
  var APP_VERSION = '6';
  var STORAGE_KEY = 'miniplan.v1';
  var HILFE_KEY = 'miniplan.hilfe';
  var KAL_HILFE_KEY = 'miniplan.hilfe.kalender';

  var MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  var WEEKDAYS_FULL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch',
    'Donnerstag', 'Freitag', 'Samstag'];

  // Voreinstellung für die Gottesdienst-Liste des Generators.
  var DEFAULT_SERVICES = [
    { weekday: 0, time: '09:00', location: 'St. Johann', count: 2, on: true },
    { weekday: 0, time: '18:30', location: 'Gorheim', count: 1, on: true }
  ];

  var MODE_LABEL = { rotation: 'Reihum', all: 'Alle ministrieren', leiter: 'Leiterrunde' };

  /* ------------------------------------------------------------- Hilfsmittel */

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== false) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /** "2026-09-07" -> Date (lokal, ohne Zeitzonenverschiebung) */
  function parseDate(iso) {
    var p = String(iso || '').split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function toISO(d) {
    return d.getFullYear() + '-' +
      ('0' + (d.getMonth() + 1)).slice(-2) + '-' +
      ('0' + d.getDate()).slice(-2);
  }

  /** "So, 07.09." */
  function formatDate(iso) {
    var d = parseDate(iso);
    if (isNaN(d)) return iso || '';
    return WEEKDAYS[d.getDay()] + ', ' +
      ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.';
  }

  function monthKey(iso) {
    var d = parseDate(iso);
    return isNaN(d) ? '' : d.getFullYear() + '-' + d.getMonth();
  }

  function monthLabel(iso) {
    var d = parseDate(iso);
    return isNaN(d) ? '' : MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function today() { return toISO(new Date()); }

  /* ------------------------------------------------------------ Datenmodell */

  function newEvent(overrides) {
    return Object.assign({
      id: uid(),
      date: today(),
      time: '09:00',
      location: 'St. Johann',
      note: '',
      mode: 'rotation',
      count: 2,
      manualGroups: null
    }, overrides || {});
  }

  function newPlan(overrides) {
    var now = new Date();
    return Object.assign({
      id: uid(),
      monthFrom: MONTHS[now.getMonth()],
      monthTo: MONTHS[(now.getMonth() + 2) % 12],
      year: now.getFullYear(),
      lastGroup: GROUP_COUNT,
      orientation: 'portrait',
      events: []
    }, overrides || {});
  }

  function planTitle(plan) {
    var from = (plan.monthFrom || '').trim();
    var to = (plan.monthTo || '').trim();
    if (from && to && from !== to) return 'Ministrierplan für die Monate ' + from + ' bis ' + to;
    return 'Ministrierplan für den Monat ' + (from || to);
  }

  /** Kurzform für die Plan-Auswahl oben — der volle Titel wäre dort zu lang. */
  function planShortLabel(plan) {
    var from = (plan.monthFrom || '').trim();
    var to = (plan.monthTo || '').trim();
    var span = from && to && from !== to ? from + '–' + to : (from || to);
    return span + ' · ' + plan.events.length + (plan.events.length === 1 ? ' Termin' : ' Termine');
  }

  /* --------------------------------------------------------------- Rotation */

  function sortedEvents(plan) {
    return plan.events.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.time !== b.time) return a.time < b.time ? -1 : 1;
      return 0;
    });
  }

  /**
   * Berechnet die Einteilung. Sondertermine ("Alle" / "Leiterrunde") lassen den
   * Zeiger unberührt — die Reihenfolge läuft danach nahtlos weiter.
   * Eine manuelle Übersteuerung ersetzt die Gruppen, rückt den Zeiger aber
   * regulär vor, damit ein Tausch nicht den restlichen Plan verschiebt.
   */
  function computeAssignments(plan) {
    var pointer = ((plan.lastGroup || 0) % GROUP_COUNT + GROUP_COUNT) % GROUP_COUNT;
    var events = sortedEvents(plan);
    var result = [];

    events.forEach(function (ev) {
      var entry = { event: ev, mode: ev.mode, groups: [], manual: false };

      if (ev.mode === 'rotation') {
        var n = Math.max(1, Math.min(GROUP_COUNT, ev.count || 1));
        var auto = [];
        for (var i = 0; i < n; i++) {
          auto.push(pointer + 1);
          pointer = (pointer + 1) % GROUP_COUNT;
        }
        if (ev.manualGroups && ev.manualGroups.length) {
          entry.groups = ev.manualGroups.slice().sort(function (a, b) { return a - b; });
          entry.manual = true;
        } else {
          entry.groups = auto;
        }
      } else if (ev.mode === 'all') {
        for (var g = 1; g <= GROUP_COUNT; g++) entry.groups.push(g);
      }
      // "leiter": keine Gruppen, Zeiger bleibt stehen.

      result.push(entry);
    });

    return result;
  }

  /** Zählt Einsätze je Gruppe — für den Ausgewogenheits-Hinweis. */
  function groupTally(assignments) {
    var tally = {};
    for (var g = 1; g <= GROUP_COUNT; g++) tally[g] = 0;
    assignments.forEach(function (a) {
      if (a.mode === 'rotation') a.groups.forEach(function (g) { tally[g]++; });
    });
    return tally;
  }

  /* --------------------------------------------------------------- Speicher */

  var storageOK = true;

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.plans) && parsed.plans.length) return parsed;
    } catch (e) {
      storageOK = false;
    }
    return null;
  }

  function saveState() {
    if (!storageOK) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        plans: state.plans,
        activeId: state.activeId,
        services: state.services
      }));
    } catch (e) {
      storageOK = false;
      showStorageWarning();
    }
  }

  function showStorageWarning() {
    var banner = $('#storage-warning');
    banner.hidden = false;
  }

  var state = loadState() || (function () {
    var p = newPlan();
    return { plans: [p], activeId: p.id };
  })();

  // Ältere Sicherungen kennen die Gottesdienst-Liste noch nicht.
  if (!Array.isArray(state.services) || !state.services.length) {
    state.services = JSON.parse(JSON.stringify(DEFAULT_SERVICES));
  }

  function activePlan() {
    var found = state.plans.filter(function (p) { return p.id === state.activeId; })[0];
    if (!found) {
      found = state.plans[0];
      state.activeId = found.id;
    }
    return found;
  }

  /* --------------------------------------------------------------- Generator */

  /**
   * Läuft den Zeitraum Tag für Tag ab und legt jeden Gottesdienst an, dessen
   * Wochentag passt. Dadurch lassen sich z.B. Samstag-Vorabendmesse und die
   * beiden Sonntagsgottesdienste in einem Durchgang erzeugen.
   */
  function generateEvents(fromISO, toISO_, services) {
    var start = parseDate(fromISO);
    var end = parseDate(toISO_);
    if (isNaN(start) || isNaN(end) || start > end) return [];

    var created = [];
    var cursor = new Date(start.getTime());
    var guard = 0;
    while (cursor <= end && guard++ < 1500) {
      var day = cursor.getDay();
      var iso = toISO(cursor);
      services.forEach(function (svc) {
        if (svc.weekday !== day) return;
        created.push(newEvent({
          date: iso, time: svc.time, location: svc.location,
          mode: 'rotation', count: svc.count
        }));
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return created;
  }

  function renderServices() {
    var list = $('#svc-list');
    list.innerHTML = '';

    if (!state.services.length) {
      list.appendChild(el('div', { id: 'svc-empty',
        text: 'Keine Gottesdienste hinterlegt. Füge unten einen hinzu.' }));
      return;
    }

    state.services.forEach(function (svc, idx) {
      var row = el('div', { class: 'svc' + (svc.on ? '' : ' off') });

      row.appendChild(el('div', { class: 'check' }, [
        el('input', {
          type: 'checkbox', checked: svc.on ? 'checked' : null,
          title: 'Beim Anlegen berücksichtigen',
          onchange: function (e) { svc.on = e.target.checked; saveState(); renderServices(); }
        })
      ]));

      var wdSel = el('select', {
        onchange: function (e) { svc.weekday = parseInt(e.target.value, 10); saveState(); }
      });
      WEEKDAYS_FULL.forEach(function (name, i) {
        wdSel.appendChild(el('option', {
          value: String(i), selected: svc.weekday === i ? 'selected' : null, text: name
        }));
      });
      // Beschriftungen nur über der ersten Zeile — darunter erklärt sich die
      // Spalte von selbst. "align-items: end" hält die Zeilen bündig.
      var lbl = function (text) { return idx === 0 ? el('label', { text: text }) : null; };

      row.appendChild(el('div', { class: 'field' }, [lbl('Wochentag'), wdSel]));

      row.appendChild(el('div', { class: 'field' }, [
        lbl('Uhrzeit'),
        el('input', {
          type: 'time', value: svc.time,
          onchange: function (e) { svc.time = e.target.value; saveState(); }
        })
      ]));

      row.appendChild(el('div', { class: 'field' }, [
        lbl('Ort'),
        el('input', {
          type: 'text', value: svc.location, placeholder: 'Ort',
          oninput: function (e) { svc.location = e.target.value; saveState(); }
        })
      ]));

      row.appendChild(el('div', { class: 'field' }, [
        lbl('Gruppen'),
        el('input', {
          type: 'number', min: '1', max: String(GROUP_COUNT), value: String(svc.count),
          onchange: function (e) {
            svc.count = Math.max(1, Math.min(GROUP_COUNT, parseInt(e.target.value, 10) || 1));
            e.target.value = String(svc.count);
            saveState();
          }
        })
      ]));

      row.appendChild(el('div', { class: 'del' }, [
        el('button', {
          class: 'icon-btn danger', title: 'Gottesdienst entfernen', text: '×',
          onclick: function () { state.services.splice(idx, 1); saveState(); renderServices(); }
        })
      ]));

      list.appendChild(row);
    });
  }

  /* ---------------------------------------------------------- UI: Plan-Kopf */

  function renderPlanBar() {
    var plan = activePlan();
    var select = $('#plan-select');
    select.innerHTML = '';
    state.plans.forEach(function (p) {
      select.appendChild(el('option', {
        value: p.id,
        selected: p.id === plan.id ? 'selected' : null,
        text: planShortLabel(p)
      }));
    });
  }

  function renderSettings() {
    var plan = activePlan();
    $('#month-from').value = plan.monthFrom;
    $('#month-to').value = plan.monthTo;
    $('#last-group').value = String(plan.lastGroup);
    $('#orientation').value = plan.orientation;
    $('#plan-title-preview').textContent = planTitle(plan);
  }

  /* -------------------------------------------------------- UI: Terminliste */

  var editingId = null;   // Termin, dessen Gruppen gerade manuell gesetzt werden
  var flashId = null;     // zuletzt angelegter Termin, kurz hervorgehoben
  var flashTimer = null;

  /** Hebt einen neu angelegten Termin für ein paar Sekunden hervor. */
  function flashEvent(id) {
    flashId = id;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () {
      flashId = null;
      renderEvents();
    }, 6000);
  }

  function renderEvents() {
    var plan = activePlan();
    var assignments = computeAssignments(plan);
    var body = $('#event-rows');
    body.innerHTML = '';

    $('#event-count').textContent = plan.events.length === 1
      ? '1 Termin' : plan.events.length + ' Termine';
    $('#event-empty').hidden = plan.events.length > 0;

    var lastMonth = null;

    assignments.forEach(function (entry) {
      var ev = entry.event;
      var mk = monthKey(ev.date);
      if (mk && mk !== lastMonth) {
        lastMonth = mk;
        var band = el('tr', { class: 'month-band' }, [
          el('td', { colspan: '8', text: monthLabel(ev.date) })
        ]);
        body.appendChild(band);
      }

      var cls = [];
      if (ev.mode !== 'rotation') cls.push('special');
      if (ev.id === flashId) cls.push('just-added');
      var row = el('tr', { class: cls.join(' ') });

      var wd = parseDate(ev.date);
      row.appendChild(el('td', { class: 'date-cell' }, [
        el('span', {
          class: 'wd' + (!isNaN(wd) && wd.getDay() === 0 ? ' wd-sun' : ''),
          text: isNaN(wd) ? '–' : WEEKDAYS[wd.getDay()]
        }),
        el('input', {
          type: 'date', value: ev.date, class: 'i-date',
          onchange: function (e) { ev.date = e.target.value; commit(true); }
        })
      ]));

      row.appendChild(el('td', {}, [
        el('input', {
          type: 'time', value: ev.time, class: 'i-time',
          onchange: function (e) { ev.time = e.target.value; commit(true); }
        })
      ]));

      row.appendChild(el('td', {}, [
        el('input', {
          type: 'text', value: ev.location, placeholder: 'Ort', class: 'i-text',
          oninput: function (e) { ev.location = e.target.value; commit(false); }
        })
      ]));

      var modeSel = el('select', {
        class: 'i-mode',
        onchange: function (e) {
          ev.mode = e.target.value;
          if (ev.mode !== 'rotation') ev.manualGroups = null;
          commit(true);
        }
      });
      Object.keys(MODE_LABEL).forEach(function (m) {
        modeSel.appendChild(el('option', {
          value: m, selected: ev.mode === m ? 'selected' : null, text: MODE_LABEL[m]
        }));
      });
      row.appendChild(el('td', {}, [modeSel]));

      var countCell = el('td', {});
      if (ev.mode === 'rotation') {
        countCell.appendChild(el('input', {
          type: 'number', min: '1', max: String(GROUP_COUNT), value: String(ev.count),
          class: 'i-count',
          onchange: function (e) {
            ev.count = Math.max(1, Math.min(GROUP_COUNT, parseInt(e.target.value, 10) || 1));
            ev.manualGroups = null;
            commit(true);
          }
        }));
      } else {
        countCell.appendChild(el('span', { class: 'muted', text: '–' }));
      }
      row.appendChild(countCell);

      row.appendChild(el('td', {}, [
        el('input', {
          type: 'text', value: ev.note, placeholder: 'Besonderheiten', class: 'i-text',
          oninput: function (e) { ev.note = e.target.value; commit(false); }
        })
      ]));

      row.appendChild(renderAssignmentCell(entry));

      row.appendChild(el('td', {}, [
        el('button', {
          class: 'icon-btn danger', title: 'Termin löschen', text: '×',
          onclick: function () {
            plan.events = plan.events.filter(function (x) { return x.id !== ev.id; });
            commit(true);
          }
        })
      ]));

      body.appendChild(row);
    });
  }

  function renderAssignmentCell(entry) {
    var ev = entry.event;
    var cell = el('td', { class: 'assign-cell' });

    if (ev.mode === 'all') {
      cell.appendChild(el('span', { class: 'badge badge-all', text: 'Alle Gruppen' }));
      return cell;
    }
    if (ev.mode === 'leiter') {
      cell.appendChild(el('span', { class: 'badge badge-leiter', text: 'Leiterrunde' }));
      return cell;
    }

    if (editingId === ev.id) {
      var picker = el('div', { class: 'group-picker' });
      var current = entry.groups.slice();
      for (var g = 1; g <= GROUP_COUNT; g++) {
        (function (num) {
          picker.appendChild(el('button', {
            class: 'chip' + (current.indexOf(num) >= 0 ? ' chip-on' : ''),
            text: String(num),
            onclick: function () {
              var base = (ev.manualGroups || entry.groups).slice();
              var idx = base.indexOf(num);
              if (idx >= 0) base.splice(idx, 1); else base.push(num);
              ev.manualGroups = base.length ? base : null;
              commit(true);
            }
          }));
        })(g);
      }
      picker.appendChild(el('button', {
        class: 'link-btn', text: 'automatisch',
        onclick: function () { ev.manualGroups = null; editingId = null; commit(true); }
      }));
      picker.appendChild(el('button', {
        class: 'link-btn', text: 'fertig',
        onclick: function () { editingId = null; commit(true); }
      }));
      cell.appendChild(picker);
      return cell;
    }

    var wrap = el('span', { class: 'assign-view' });
    entry.groups.forEach(function (g) {
      wrap.appendChild(el('span', { class: 'chip chip-on', text: String(g) }));
    });
    if (entry.manual) {
      wrap.appendChild(el('span', { class: 'manual-tag', title: 'Manuell festgelegt', text: 'manuell' }));
    }
    wrap.appendChild(el('button', {
      class: 'icon-btn', title: 'Gruppen manuell festlegen', text: '✎',
      onclick: function () { editingId = ev.id; commit(false); renderEvents(); }
    }));
    cell.appendChild(wrap);
    return cell;
  }

  /* ------------------------------------------------------------ UI: Vorschau */

  function renderPreview() {
    var plan = activePlan();
    var assignments = computeAssignments(plan);

    $('#preview-title').textContent = planTitle(plan);

    var head = $('#preview-head');
    head.innerHTML = '';
    var hr = el('tr', {}, [
      el('th', { class: 'c-date', text: 'Datum' }),
      el('th', { class: 'c-time', text: 'Zeit' }),
      el('th', { class: 'c-loc', text: 'Ort' })
    ]);
    for (var g = 1; g <= GROUP_COUNT; g++) {
      hr.appendChild(el('th', { class: 'c-grp', text: String(g) }));
    }
    hr.appendChild(el('th', { class: 'c-note', text: 'Besonderheiten' }));
    head.appendChild(hr);

    var body = $('#preview-body');
    body.innerHTML = '';
    $('#preview-empty').hidden = assignments.length > 0;

    var lastMonth = null;
    assignments.forEach(function (entry) {
      var ev = entry.event;
      var mk = monthKey(ev.date);
      if (mk && mk !== lastMonth) {
        lastMonth = mk;
        body.appendChild(el('tr', { class: 'pv-month' }, [
          el('td', { colspan: String(4 + GROUP_COUNT), text: monthLabel(ev.date) })
        ]));
      }

      var cls = entry.mode === 'all' ? 'pv-special'
        : entry.mode === 'leiter' ? 'pv-special' : '';
      var row = el('tr', { class: cls }, [
        el('td', { class: 'c-date', text: formatDate(ev.date) }),
        el('td', { class: 'c-time', text: ev.time }),
        el('td', { class: 'c-loc', text: ev.location || '' })
      ]);

      if (entry.mode === 'leiter') {
        row.appendChild(el('td', {
          class: 'c-span', colspan: String(GROUP_COUNT), text: 'Leiterrunde'
        }));
      } else {
        for (var i = 1; i <= GROUP_COUNT; i++) {
          var on = entry.groups.indexOf(i) >= 0;
          row.appendChild(el('td', {
            class: 'c-grp' + (on ? ' on' : ''), text: on ? '✓' : ''
          }));
        }
      }

      row.appendChild(el('td', { class: 'c-note', text: ev.note || '' }));
      body.appendChild(row);
    });

    renderTally(assignments);
  }

  function renderTally(assignments) {
    var tally = groupTally(assignments);
    var box = $('#tally');
    box.innerHTML = '';
    var counts = [];
    for (var g = 1; g <= GROUP_COUNT; g++) counts.push(tally[g]);
    var min = Math.min.apply(null, counts);
    var max = Math.max.apply(null, counts);

    for (var i = 1; i <= GROUP_COUNT; i++) {
      box.appendChild(el('span', { class: 'tally-item' }, [
        el('strong', { text: 'Gruppe ' + i }),
        el('span', { text: ' · ' + tally[i] + '×' })
      ]));
    }
    $('#tally-hint').textContent = max - min > 1
      ? 'Hinweis: Die Einsätze sind ungleich verteilt (' + min + '–' + max + '×). '
        + 'Das passiert, wenn die Terminzahl kein Vielfaches von 8 ist oder Gruppen manuell gesetzt wurden.'
      : '';
  }

  /* -------------------------------------------------------------- PDF-Ausgabe */

  var C = {
    ink: [38, 32, 32],
    soft: [124, 110, 110],
    headBg: [140, 47, 47],
    headText: [255, 255, 255],
    zebra: [250, 246, 246],
    monthBg: [242, 226, 226],
    specialBg: [253, 244, 232],
    border: [216, 202, 202],
    rule: [234, 226, 226]
  };

  var LOGO_NOTE = 'Treffpunkt immer 15 Minuten vor Gottesdienstbeginn!';

  // Das Logo wird einmal geladen und danach wiederverwendet.
  var logoPromise = null;
  function getLogo() {
    if (!logoPromise) {
      logoPromise = (typeof window.MINI_LOGO === 'string')
        ? MiniPDF.loadImage(window.MINI_LOGO).catch(function () { return null; })
        : Promise.resolve(null);
    }
    return logoPromise;
  }

  function buildPDF(logo) {
    var plan = activePlan();
    var assignments = computeAssignments(plan);
    var landscape = plan.orientation === 'landscape';
    var pageW = landscape ? 841.89 : 595.28;
    var pageH = landscape ? 595.28 : 841.89;
    var margin = 30;
    var usable = pageW - margin * 2;

    var groupW = landscape ? 30 : 23;
    var dateW = 80, timeW = 44;
    var rest = usable - dateW - timeW - groupW * GROUP_COUNT;
    var locW = Math.round(rest * 0.43);
    var noteW = rest - locW;

    // Spaltenanfänge
    var xDate = margin;
    var xTime = xDate + dateW;
    var xLoc = xTime + timeW;
    var xGroups = xLoc + locW;
    var xNote = xGroups + groupW * GROUP_COUNT;
    var xEnd = margin + usable;

    var fsBody = 10, fsHead = 10, fsMonth = 10.5;
    var headH = 27, monthH = 22;
    // Platz für Fußzeile und den Treffpunkt-Hinweis unter der Tabelle.
    var bottomLimit = pageH - margin - 72;

    var doc = new MiniPDF.Doc(pageW, pageH);
    var y = 0;

    // Kopfbereich: Logo links im Original, rechts gespiegelt — die beiden
    // schauen sich dadurch über den Titel hinweg an.
    var logoH = 70;
    var logoW = logo ? logoH * (logo.width / logo.height) : 0;
    var logoName = logo ? doc.addImage(logo) : null;
    var ruleY = margin + logoH + 8;
    var TABLE_TOP = ruleY + 15;

    // Titelgröße so wählen, dass er zwischen die Logos passt.
    var titleText = planTitle(plan);
    var titleRoom = usable - (logoW + 14) * 2;
    var titleSize = 19;
    while (titleSize > 10 && MiniPDF.textWidth(titleText, titleSize, true) > titleRoom) {
      titleSize -= 0.5;
    }

    function drawTitle() {
      if (logoName) {
        doc.drawImage(logoName, margin, margin, logoW, logoH, false);
        doc.drawImage(logoName, xEnd - logoW, margin, logoW, logoH, true);
      }
      doc.text(titleText, pageW / 2, margin + logoH / 2 + titleSize * 0.36, {
        size: titleSize, bold: true, align: 'center', color: C.ink
      });
      doc.line(margin, ruleY, xEnd, ruleY, C.headBg, 1.2);
      return TABLE_TOP;
    }

    function drawTableHead(top) {
      doc.rect(margin, top, usable, headH, C.headBg);
      var base = top + headH / 2 + fsHead * 0.36;
      doc.text('Datum', xDate + 6, base, { size: fsHead, bold: true, color: C.headText });
      doc.text('Zeit', xTime + 6, base, { size: fsHead, bold: true, color: C.headText });
      doc.text('Ort', xLoc + 6, base, { size: fsHead, bold: true, color: C.headText });
      for (var g = 0; g < GROUP_COUNT; g++) {
        doc.text(String(g + 1), xGroups + groupW * g + groupW / 2, base,
          { size: fsHead, bold: true, align: 'center', color: C.headText });
      }
      doc.text('Besonderheiten', xNote + 6, base, { size: fsHead, bold: true, color: C.headText });
      return top + headH;
    }

    function startPage(first) {
      if (!first) doc.newPage();
      var top = drawTitle();
      return drawTableHead(top);
    }

    y = startPage(true);
    var tableTop = TABLE_TOP;
    var pageTops = [tableTop];

    var lastMonth = null;
    var rowIndex = 0;
    var pageBottoms = [];   // tatsächliche Unterkante der Tabelle je Seite
    // Zeilen mit "Leiterrunde": dort wird der Text über die Gruppenspalten
    // gesetzt, die senkrechten Trennlinien müssen dafür ausgespart werden.
    var leiterBands = [];

    assignments.forEach(function (entry) {
      var ev = entry.event;
      var noteLines = MiniPDF.wrapText(ev.note, noteW - 12, fsBody, false, 3);
      var rowH = Math.max(26, 10 + noteLines.length * 13);

      var mk = monthKey(ev.date);
      var needsBand = mk && mk !== lastMonth;
      var needed = rowH + (needsBand ? monthH : 0);

      if (y + needed > bottomLimit) {
        pageBottoms.push(y);
        y = startPage(false);
        tableTop = TABLE_TOP;
        pageTops.push(tableTop);
        lastMonth = null;
        rowIndex = 0;
        needsBand = !!mk;
      }

      if (needsBand) {
        lastMonth = mk;
        doc.rect(margin, y, usable, monthH, C.monthBg);
        doc.text(monthLabel(ev.date), xDate + 6, y + monthH / 2 + fsMonth * 0.36,
          { size: fsMonth, bold: true, color: C.headBg });
        y += monthH;
      }

      var special = entry.mode !== 'rotation';
      if (special) doc.rect(margin, y, usable, rowH, C.specialBg);
      else if (rowIndex % 2) doc.rect(margin, y, usable, rowH, C.zebra);
      rowIndex++;

      if (entry.mode === 'leiter') {
        leiterBands.push({ page: doc.pages.length - 1, y0: y, y1: y + rowH });
      }

      var base = y + rowH / 2 + fsBody * 0.36;
      var firstLine = noteLines.length > 1 ? y + 16 : base;

      doc.text(formatDate(ev.date), xDate + 6, base, { size: fsBody, bold: true, color: C.ink });
      doc.text(ev.time, xTime + 6, base, { size: fsBody, color: C.ink });
      doc.text(MiniPDF.ellipsize(ev.location || '', locW - 12, fsBody, false),
        xLoc + 6, base, { size: fsBody, color: C.ink });

      if (entry.mode === 'leiter') {
        doc.text('Leiterrunde', xGroups + (groupW * GROUP_COUNT) / 2, base,
          { size: fsBody, bold: true, align: 'center', color: C.headBg });
      } else {
        for (var g = 1; g <= GROUP_COUNT; g++) {
          if (entry.groups.indexOf(g) >= 0) {
            doc.check(xGroups + groupW * (g - 1) + groupW / 2, y + rowH / 2, 9, C.headBg);
          }
        }
      }

      noteLines.forEach(function (ln, i) {
        doc.text(ln, xNote + 6, (noteLines.length > 1 ? firstLine + i * 13 : base),
          { size: fsBody, color: C.soft });
      });

      y += rowH;
      doc.line(margin, y, xEnd, y, C.rule, 0.5);
    });

    pageBottoms.push(y);

    // Rahmen und senkrechte Linien je Seite nachziehen.
    var totalPages = doc.pageCount();
    var xsOuter = [xDate, xTime, xLoc, xGroups, xNote, xEnd];
    var xsInner = [];
    for (var g2 = 1; g2 < GROUP_COUNT; g2++) xsInner.push(xGroups + groupW * g2);

    for (var p = 0; p < totalPages; p++) {
      doc.buf = doc.pages[p];
      var top = pageTops[p];
      var bottom = pageBottoms[p];

      xsOuter.forEach(function (x) {
        doc.line(x, top, x, bottom, C.border, 0.5);
      });

      // Trennlinien zwischen den Gruppenspalten, unterbrochen an
      // "Leiterrunde"-Zeilen, damit der Text nicht durchgestrichen wirkt.
      var gaps = leiterBands.filter(function (b) { return b.page === p; })
        .sort(function (a, b) { return a.y0 - b.y0; });
      xsInner.forEach(function (x) {
        var from = top;
        gaps.forEach(function (b) {
          if (b.y0 > from) doc.line(x, from, x, b.y0, C.border, 0.5);
          from = Math.max(from, b.y1);
        });
        if (bottom > from) doc.line(x, from, x, bottom, C.border, 0.5);
      });
      doc.line(margin, top, xEnd, top, C.border, 0.6);
      doc.line(margin, bottom, xEnd, bottom, C.border, 0.8);

      // Treffpunkt-Hinweis, deutlich abgesetzt unter der Tabelle.
      var noteY = bottom + 30;
      var noteW2 = MiniPDF.textWidth(LOGO_NOTE, 12.5, true) + 32;
      doc.rect(pageW / 2 - noteW2 / 2, noteY - 15.5, noteW2, 25, C.monthBg);
      doc.text(LOGO_NOTE, pageW / 2, noteY + 1.5,
        { size: 12.5, bold: true, align: 'center', color: C.headBg });

      // Fußzeile. Das Häkchen wird gezeichnet, nicht gesetzt — U+2713 gibt es
      // in WinAnsi nicht und würde als "?" erscheinen.
      var fy = pageH - margin + 2;
      doc.check(margin + 4, fy - 2.8, 7.5, C.soft);
      doc.text('= eingeteilt   ·   Alle = alle Gruppen   ·   Leiterrunde = Leiterrunde ministriert',
        margin + 12.5, fy, { size: 8.5, color: C.soft });
      doc.text('Erstellt am ' + formatToday() + '   ·   Seite ' + (p + 1) + ' von ' + totalPages,
        xEnd, fy, { size: 8.5, color: C.soft, align: 'right' });
    }
    doc.buf = doc.pages[doc.pages.length - 1];

    return doc.build();
  }

  function formatToday() {
    var d = new Date();
    return ('0' + d.getDate()).slice(-2) + '.' +
      ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear();
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function safeFilename(str) {
    return str.replace(/[^\wäöüÄÖÜß\-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  }


  /* ------------------------------------------------------- Kalender-Export */

  /* Der Zeitzonenblock gehoert in die Datei hinein. Sonst haengt die Uhrzeit
     an der Zeitzone des Rechners, auf dem exportiert wurde — ein Plan, der in
     Rom erstellt wird, waere sonst eine Stunde daneben. */
  var ICS_ZEITZONE = [
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Berlin',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'DTSTART:19700329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'DTSTART:19701025T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'END:STANDARD',
    'END:VTIMEZONE'
  ];

  /* Semikolon, Komma und Backslash haben im Format eine eigene Bedeutung. */
  function icsSchuetzen(text) {
    return String(text == null ? '' : text)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  /* Lange Zeilen werden umgebrochen, die Fortsetzung beginnt mit Leerzeichen. */
  function icsFalten(zeile) {
    if (zeile.length <= 74) return zeile;
    var teile = [zeile.slice(0, 74)];
    var rest = zeile.slice(74);
    while (rest.length > 73) {
      teile.push(' ' + rest.slice(0, 73));
      rest = rest.slice(73);
    }
    if (rest) teile.push(' ' + rest);
    return teile.join('\r\n');
  }

  function zwei(n) { return ('0' + n).slice(-2); }

  /** Zeitpunkt in Weltzeit — nur fuer den Zeitstempel des Exports. */
  function icsJetzt() {
    var d = new Date();
    return d.getUTCFullYear() + zwei(d.getUTCMonth() + 1) + zwei(d.getUTCDate()) +
      'T' + zwei(d.getUTCHours()) + zwei(d.getUTCMinutes()) + zwei(d.getUTCSeconds()) + 'Z';
  }

  /**
   * Datum und Uhrzeit des Termins, wie sie auf der Uhr stehen. Gerechnet wird
   * ueber UTC, damit die Zeitzone des Rechners nichts verschiebt — welche Zone
   * gemeint ist, sagt der Block oben.
   */
  function icsZeitpunkt(iso, zeit, plusMinuten) {
    var t = String(iso).split('-');
    var z = String(zeit || '09:00').split(':');
    var d = new Date(Date.UTC(+t[0], +t[1] - 1, +t[2], +z[0], +z[1]));
    if (plusMinuten) d = new Date(d.getTime() + plusMinuten * 60000);
    return d.getUTCFullYear() + zwei(d.getUTCMonth() + 1) + zwei(d.getUTCDate()) +
      'T' + zwei(d.getUTCHours()) + zwei(d.getUTCMinutes()) + '00';
  }

  /** "Gruppe 3 und 4", "alle Gruppen", "Leiterrunde". */
  function gruppenText(entry) {
    if (entry.mode === 'leiter') return 'Leiterrunde';
    if (entry.mode === 'all') return 'alle Gruppen';
    var g = entry.groups || [];
    if (!g.length) return 'noch offen';
    if (g.length === 1) return 'Gruppe ' + g[0];
    return 'Gruppe ' + g.slice(0, -1).join(', ') + ' und ' + g[g.length - 1];
  }

  function icsTitel(entry) {
    var ort = (entry.event.location || '').trim();
    return 'Minis' + (ort ? ' ' + ort : '') + ' \u2013 ' + gruppenText(entry);
  }

  function icsBauen(plan) {
    var eintraege = computeAssignments(plan);
    var stempel = icsJetzt();

    /* Die Folgenummer waechst mit jedem Export. Daran erkennt der Kalender,
       dass die neue Fassung die aeltere ersetzt. */
    var folge = Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 60000);

    var zeilen = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Miniplan//Ministrierplan//DE',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsSchuetzen(planTitle(plan))
    ].concat(ICS_ZEITZONE);

    eintraege.forEach(function (entry) {
      var ev = entry.event;
      zeilen.push('BEGIN:VEVENT');
      /* Die Kennung bleibt dem Termin erhalten, auch wenn sich Datum oder
         Uhrzeit aendern. Nur so wird beim naechsten Import aktualisiert
         statt doppelt angelegt. */
      zeilen.push('UID:' + ev.id + '@miniplan');
      zeilen.push('DTSTAMP:' + stempel);
      zeilen.push('SEQUENCE:' + folge);
      zeilen.push('DTSTART;TZID=Europe/Berlin:' + icsZeitpunkt(ev.date, ev.time, 0));
      zeilen.push('DTEND;TZID=Europe/Berlin:' + icsZeitpunkt(ev.date, ev.time, 60));
      zeilen.push('SUMMARY:' + icsSchuetzen(icsTitel(entry)));
      if (ev.location) zeilen.push('LOCATION:' + icsSchuetzen(ev.location));
      if (ev.note) zeilen.push('DESCRIPTION:' + icsSchuetzen(ev.note));
      zeilen.push('END:VEVENT');
    });

    zeilen.push('END:VCALENDAR');

    /* Das Format verlangt Zeilenenden mit Wagenruecklauf. */
    return zeilen.map(icsFalten).join('\r\n') + '\r\n';
  }

  function kalenderHilfeBeschriften() {
    $('#ics-help-toggle').textContent =
      $('#ics-help').hidden ? 'Anleitung anzeigen' : 'Anleitung ausblenden';
  }

  /* ------------------------------------------------------------ Sesam-Import */

  /* Titel, hinter denen nie ein Ministrantendienst steckt. */
  var SESAM_AUS = [
    /^\s*keine\b/i, /orgelunterricht/i, /anlieferung/i, /aufbau/i, /abbau/i,
    /stadtf(ü|ue)hrung/i, /adventskranz/i, /seelsorgliche/i, /beichte/i,
    /trauerfeier/i, /taufe/i, /kirchenmusik/i, /verwaltungsstandort/i,
    /* Schulgottesdienste tragen oft "zu Weihnachten" im Titel und wuerden
       sonst ueber die Hochfest-Liste faelschlich vorangehakt. */
    /schulgottesdienst/i, /weggottesdienst/i, /impuls/i
  ];

  /* Titel, die auf ein Hochfest hindeuten. */
  var SESAM_FEST = [
    /rorate/i, /christmette/i, /weihnacht/i, /krippenfeier/i, /patrozinium/i,
    /jahresabschluss/i, /silvester/i, /dreik(ö|oe)nig/i, /vesper/i, /ostern/i,
    /palmsonntag/i, /karfreitag/i, /gr(ü|ue)ndonnerstag/i, /fronleichnam/i,
    /allerheiligen/i, /aschermittwoch/i, /erstkommunion/i, /firmung/i,
    /pfingsten/i, /christk(ö|oe)nig/i, /advent/i, /himmelfahrt/i
  ];

  /*
   * Feste Festtage als MM-TT. Noetig, weil die Christmette in Sesam schlicht
   * "Eucharistiefeier" heisst — ueber den Titel allein waere sie nicht als
   * Hochfest zu erkennen.
   */
  var SESAM_FESTTAGE = ['12-24', '12-25', '12-26', '12-31',
    '01-01', '01-06', '08-15', '11-01'];

  /*
   * Nichtssagende Titel. Nur bei diesen bleibt die Bemerkung leer — sonst
   * wuerde z.B. "Eucharistiefeier zum Patrozinium" am Sonntag um 9 Uhr als
   * gewoehnlicher Sonntagsgottesdienst durchlaufen und der Anlass verloren.
   */
  var SESAM_ALLERWELT = /^(eucharistiefeier|wortgottesfeier|heilige messe|messe|gottesdienst)$/i;

  var sesamVorschlaege = null;

  function sesamHilfeBeschriften() {
    $('#sesam-help-toggle').textContent = $('#sesam-help').hidden
      ? 'Wie komme ich an die Termine?'
      : 'Anleitung ausblenden';
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function sesamTrifft(muster, titel) {
    var treffer = false;
    muster.forEach(function (re) { if (re.test(titel)) treffer = true; });
    return treffer;
  }

  /* Sesam nennt Orte "111 Sigmaringen St. Johann" — auf den eigenen Namen
     aus der Gottesdienst-Liste zurueckfuehren, sonst nur die Kennziffer weg. */
  function sesamOrtKurz(ort) {
    var treffer = null;
    state.services.forEach(function (svc) {
      if (treffer || !svc.location) return;
      if (ort.toLowerCase().indexOf(svc.location.toLowerCase()) > -1) treffer = svc.location;
    });
    return treffer || ort.replace(/^\d+\s+/, '');
  }

  function sesamOrtBekannt(ort) {
    var bekannt = false;
    state.services.forEach(function (svc) {
      if (!svc.location) return;
      if (ort.toLowerCase().indexOf(svc.location.toLowerCase()) > -1) bekannt = true;
    });
    return bekannt;
  }

  /* Nimmt den Export des Lesezeichens oder die Rohantwort der Schnittstelle. */
  function sesamParse(raw) {
    var txt = (raw || '').trim();
    if (!txt) return { fehler: 'Es ist nichts eingefügt.' };

    var data;
    try {
      data = JSON.parse(txt);
    } catch (err) {
      return { fehler: 'Das ist kein gültiger Export. Bitte den gesamten Inhalt einfügen.' };
    }

    var liste;
    if (data && Array.isArray(data.termine)) {
      liste = data.termine.map(function (t) {
        return {
          datum: String(t.datum || ''), zeit: String(t.zeit || ''),
          ort: String(t.ort || '').trim(), titel: String(t.titel || '').trim()
        };
      });
    } else if (data && data.data && data.data.termine) {
      liste = Object.keys(data.data.termine).map(function (k) {
        var v = data.data.termine[k];
        var d = new Date(v.start * 1000);
        return {
          datum: toISO(d),
          zeit: pad2(d.getHours()) + ':' + pad2(d.getMinutes()),
          ort: String(v.name_intern || '').trim(),
          titel: String(v.title || '').trim()
        };
      });
    } else {
      return { fehler: 'Unbekanntes Format — erwartet wird der Export aus Sesam.' };
    }

    liste = liste.filter(function (t) {
      return /^\d{4}-\d{2}-\d{2}$/.test(t.datum) && /^\d{2}:\d{2}$/.test(t.zeit);
    });
    if (!liste.length) return { fehler: 'Der Export enthält keine verwertbaren Termine.' };
    return { termine: liste };
  }

  /*
   * Teilt die Termine in drei Toepfe: was der Gottesdienst-Liste entspricht,
   * was nach Hochfest aussieht, und was gar nicht erst angeboten wird.
   */
  function sesamClassify(liste) {
    var out = liste.map(function (t) {
      var d = parseDate(t.datum);
      var svc = null;
      state.services.forEach(function (s) {
        if (svc || !s.location) return;
        if (s.weekday === d.getDay() && s.time === t.zeit &&
            t.ort.toLowerCase().indexOf(s.location.toLowerCase()) > -1) svc = s;
      });

      var gruppe, grund = '';
      if (!sesamOrtBekannt(t.ort)) {
        gruppe = 'aus'; grund = 'anderer Ort';
      } else if (/^\s*keine\b/i.test(t.titel)) {
        gruppe = 'aus'; grund = 'abgesagt';
      } else if (sesamTrifft(SESAM_AUS, t.titel)) {
        gruppe = 'aus'; grund = 'kein Ministrantendienst';
      } else if (svc) {
        gruppe = 'regel';
      } else if (sesamTrifft(SESAM_FEST, t.titel) ||
                 SESAM_FESTTAGE.indexOf(t.datum.slice(5)) > -1) {
        gruppe = 'fest'; grund = 'Hochfest';
      } else {
        gruppe = 'weitere';
      }

      return {
        datum: t.datum, zeit: t.zeit, titel: t.titel,
        ort: sesamOrtKurz(t.ort), gruppe: gruppe, grund: grund,
        count: svc ? svc.count : 2
      };
    });

    out.sort(function (a, b) {
      return a.datum === b.datum
        ? a.zeit.localeCompare(b.zeit)
        : a.datum.localeCompare(b.datum);
    });
    return out;
  }

  var SESAM_GRUPPEN = [
    { key: 'vorschlag', titel: 'Vorgeschlagen', an: true,
      hint: 'Regelmäßige Gottesdienste aus deiner Liste und erkannte Hochfeste.' },
    { key: 'weitere', titel: 'Weitere Gottesdienste', an: false,
      hint: 'An deinen Orten, aber nicht eindeutig zuzuordnen — bitte durchsehen.' },
    { key: 'aus', titel: 'Ausgeblendet', an: false,
      hint: 'Absagen, andere Orte und Termine ohne Ministrantendienst.' }
  ];

  var SESAM_TOPF = { regel: 'vorschlag', fest: 'vorschlag', weitere: 'weitere', aus: 'aus' };

  function renderSesam() {
    var box = $('#sesam-result');
    box.innerHTML = '';
    if (!sesamVorschlaege) return;

    var vorhanden = {};
    activePlan().events.forEach(function (ev) { vorhanden[ev.date + ' ' + ev.time] = true; });

    SESAM_GRUPPEN.forEach(function (g) {
      var zeilen = sesamVorschlaege.filter(function (v) { return SESAM_TOPF[v.gruppe] === g.key; });
      if (!zeilen.length) return;

      var tbl = el('table', { class: 'sesam-table' });
      zeilen.forEach(function (v) {
        var schon = !!vorhanden[v.datum + ' ' + v.zeit];
        var cb = el('input', { type: 'checkbox' });
        cb.checked = g.an && !schon;
        cb.disabled = schon;
        v.feld = cb;
        tbl.appendChild(el('tr', { class: schon ? 'sesam-schon' : null }, [
          el('td', { class: 'sesam-cb' }, [cb]),
          // formatDate() bringt den Wochentag schon mit.
          el('td', { class: 'sesam-tag', text: formatDate(v.datum) }),
          el('td', { text: v.zeit }),
          el('td', { text: v.ort }),
          el('td', { class: 'sesam-titel', text: v.titel }),
          el('td', { class: 'sesam-grund', text: schon ? 'schon im Plan' : v.grund })
        ]));
      });

      if (g.key === 'aus') {
        box.appendChild(el('details', { class: 'sesam-group' }, [
          el('summary', { text: g.titel + ' (' + zeilen.length + ')' }),
          el('p', { class: 'hint', text: g.hint }),
          tbl
        ]));
      } else {
        box.appendChild(el('div', { class: 'sesam-group' }, [
          el('h3', { text: g.titel + ' (' + zeilen.length + ')' }),
          el('p', { class: 'hint', text: g.hint }),
          tbl
        ]));
      }
    });

    var knopf = el('button', { type: 'button', class: 'primary', text: 'Ausgewählte übernehmen' });
    knopf.addEventListener('click', sesamApply);
    box.appendChild(el('div', { class: 'row-actions' }, [knopf]));
  }

  function sesamApply() {
    if (!sesamVorschlaege) return;

    var plan = activePlan();
    var vorhanden = {};
    plan.events.forEach(function (ev) { vorhanden[ev.date + ' ' + ev.time] = true; });

    var neu = [];
    sesamVorschlaege.forEach(function (v) {
      if (!v.feld || !v.feld.checked) return;
      var schluessel = v.datum + ' ' + v.zeit;
      if (vorhanden[schluessel]) return;
      vorhanden[schluessel] = true;
      neu.push(newEvent({
        date: v.datum, time: v.zeit, location: v.ort,
        // Den Titel als Bemerkung mitgeben. Leer bleibt sie nur beim
        // gewoehnlichen Sonntagsgottesdienst: "Patrozinium" soll auch auf dem
        // regulaeren Sonntagsplatz stehen bleiben, und an Heiligabend ist auch
        // eine schlichte "Eucharistiefeier" einen Hinweis wert.
        note: (v.gruppe === 'regel' && SESAM_ALLERWELT.test(v.titel)) ? '' : v.titel,
        mode: 'rotation', count: v.count
      }));
    });

    if (!neu.length) {
      $('#sesam-status').textContent = 'Nichts ausgewählt.';
      return;
    }

    plan.events = plan.events.concat(neu);
    sesamVorschlaege = null;
    $('#sesam-input').value = '';
    $('#sesam-result').innerHTML = '';
    commit(true);
    $('#sesam-status').textContent = neu.length === 1
      ? '1 Termin übernommen.'
      : neu.length + ' Termine übernommen.';
  }

  /* Baut die javascript:-Adresse aus dem Quellblock in index.html. */
  function sesamCodeBauen() {
    var src = document.getElementById('sesam-bookmarklet-src');
    if (!src) return '';
    var code = src.textContent.replace(/\s+/g, ' ').trim();
    return 'javascript:' + encodeURIComponent(code);
  }

  /* ------------------------------------------------------------- Neuzeichnen */

  function commit(full) {
    saveState();
    if (full) renderEvents();
    renderPreview();
    renderPlanBar();
    $('#plan-title-preview').textContent = planTitle(activePlan());
  }

  function renderAll() {
    renderPlanBar();
    renderSettings();
    renderServices();
    renderEvents();
    renderPreview();
  }

  /* -------------------------------------------------- Dialog: Einzeltermin */

  function updateDialogWeekday() {
    var d = parseDate($('#dlg-date').value);
    $('#dlg-weekday').textContent = isNaN(d) ? '' : WEEKDAYS_FULL[d.getDay()];
  }

  function openEventDialog() {
    var plan = activePlan();

    // Als Startdatum den Tag nach dem letzten Termin vorschlagen.
    var last = sortedEvents(plan).slice(-1)[0];
    var start = last ? new Date(parseDate(last.date).getTime() + 864e5) : new Date();
    $('#dlg-date').value = toISO(start);
    $('#dlg-time').value = '09:00';
    $('#dlg-loc').value = '';
    $('#dlg-mode').value = 'rotation';
    $('#dlg-count').value = '2';
    $('#dlg-note').value = '';
    $('#dlg-count-field').style.visibility = 'visible';
    updateDialogWeekday();

    // Bereits verwendete Orte als Vorschläge anbieten.
    var seen = {};
    state.services.forEach(function (s) { if (s.location) seen[s.location] = true; });
    plan.events.forEach(function (e) { if (e.location) seen[e.location] = true; });
    var dl = $('#dlg-locations');
    dl.innerHTML = '';
    Object.keys(seen).forEach(function (loc) {
      dl.appendChild(el('option', { value: loc }));
    });

    $('#event-dialog').showModal();
    $('#dlg-date').focus();
  }

  function saveEventDialog() {
    var date = $('#dlg-date').value;
    if (!date) { alert('Bitte ein Datum angeben.'); $('#dlg-date').focus(); return; }

    var mode = $('#dlg-mode').value;
    var ev = newEvent({
      date: date,
      time: $('#dlg-time').value || '09:00',
      location: $('#dlg-loc').value.trim(),
      note: $('#dlg-note').value.trim(),
      mode: mode,
      count: mode === 'rotation'
        ? Math.max(1, Math.min(GROUP_COUNT, parseInt($('#dlg-count').value, 10) || 1))
        : 1
    });

    activePlan().events.push(ev);
    $('#event-dialog').close();
    flashEvent(ev.id);
    commit(true);

    // Zur neuen Zeile scrollen, damit die Hervorhebung auch gesehen wird.
    var row = $('#event-rows tr.just-added');
    if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------ Events */

  function wire() {
    $('#plan-select').addEventListener('change', function (e) {
      state.activeId = e.target.value;
      editingId = null;
      saveState();
      renderAll();
    });

    $('#plan-new').addEventListener('click', function () {
      var p = newPlan();
      state.plans.push(p);
      state.activeId = p.id;
      editingId = null;
      saveState();
      renderAll();
    });

    $('#plan-duplicate').addEventListener('click', function () {
      var src = activePlan();
      var copy = JSON.parse(JSON.stringify(src));
      copy.id = uid();
      copy.events.forEach(function (ev) { ev.id = uid(); });
      state.plans.push(copy);
      state.activeId = copy.id;
      saveState();
      renderAll();
    });

    $('#plan-delete').addEventListener('click', function () {
      if (state.plans.length === 1) {
        alert('Der letzte Plan kann nicht gelöscht werden. Lege zuerst einen neuen an.');
        return;
      }
      var plan = activePlan();
      if (!confirm('„' + planTitle(plan) + '" mit ' + plan.events.length +
        ' Terminen wirklich löschen?')) return;
      state.plans = state.plans.filter(function (p) { return p.id !== plan.id; });
      state.activeId = state.plans[0].id;
      saveState();
      renderAll();
    });

    ['#month-from', '#month-to'].forEach(function (sel) {
      $(sel).addEventListener('input', function (e) {
        var plan = activePlan();
        plan[sel === '#month-from' ? 'monthFrom' : 'monthTo'] = e.target.value;
        commit(false);
      });
    });

    $('#last-group').addEventListener('change', function (e) {
      activePlan().lastGroup = parseInt(e.target.value, 10);
      commit(true);
    });

    $('#orientation').addEventListener('change', function (e) {
      activePlan().orientation = e.target.value;
      commit(false);
    });

    $('#gen-run').addEventListener('click', function () {
      var from = $('#gen-from').value;
      var to = $('#gen-to').value;
      if (!from || !to) { alert('Bitte Zeitraum von und bis angeben.'); return; }

      var services = state.services.filter(function (s) { return s.on; });
      if (!services.length) { alert('Bitte mindestens einen Gottesdienst auswählen.'); return; }

      var created = generateEvents(from, to, services);
      if (!created.length) {
        var tage = services.map(function (s) { return WEEKDAYS_FULL[s.weekday]; })
          .filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ');
        alert('In diesem Zeitraum liegt kein passender Tag (' + tage + ').');
        return;
      }

      var plan = activePlan();
      // Doppelte (gleiches Datum + Uhrzeit) überspringen.
      var known = {};
      plan.events.forEach(function (ev) { known[ev.date + ' ' + ev.time] = true; });
      var added = created.filter(function (ev) { return !known[ev.date + ' ' + ev.time]; });
      plan.events = plan.events.concat(added);

      var skipped = created.length - added.length;
      commit(true);
      $('#gen-status').textContent = added.length + ' Termine angelegt' +
        (skipped ? ', ' + skipped + ' bereits vorhanden' : '') + '.';
    });

    $('#svc-add').addEventListener('click', function () {
      var last = state.services[state.services.length - 1];
      state.services.push(last
        ? { weekday: last.weekday, time: '10:30', location: last.location, count: 1, on: true }
        : JSON.parse(JSON.stringify(DEFAULT_SERVICES[0])));
      saveState();
      renderServices();
    });

    $('#event-add').addEventListener('click', openEventDialog);
    $('#dlg-cancel').addEventListener('click', function () { $('#event-dialog').close(); });
    $('#dlg-save').addEventListener('click', saveEventDialog);
    $('#dlg-date').addEventListener('input', updateDialogWeekday);
    $('#dlg-mode').addEventListener('change', function () {
      $('#dlg-count-field').style.visibility =
        this.value === 'rotation' ? 'visible' : 'hidden';
    });

    $('#events-clear').addEventListener('click', function () {
      var plan = activePlan();
      if (!plan.events.length) return;
      if (!confirm('Alle ' + plan.events.length + ' Termine dieses Plans löschen?')) return;
      plan.events = [];
      commit(true);
    });

    $('#pdf-download').addEventListener('click', function () {
      var plan = activePlan();
      if (!plan.events.length) { alert('Es sind noch keine Termine erfasst.'); return; }

      var btn = this;
      btn.disabled = true;
      var label = btn.textContent;
      btn.textContent = 'PDF wird erstellt …';

      getLogo()
        .then(function (logo) { return buildPDF(logo); })
        .then(function (blob) {
          downloadBlob(blob, safeFilename(planTitle(plan)) + '.pdf');
        })
        .catch(function (err) {
          console.error(err);
          alert('Beim Erstellen des PDF ist ein Fehler aufgetreten: ' + err.message);
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = label;
        });
    });

    $('#sesam-help-toggle').addEventListener('click', function () {
      var box = $('#sesam-help');
      box.hidden = !box.hidden;
      sesamHilfeBeschriften();
      // Zustand je Browser merken: Felix klappt sie weg, neue Leiter
      // bekommen sie beim ersten Besuch zu sehen.
      try {
        localStorage.setItem(HILFE_KEY, box.hidden ? 'zu' : 'auf');
      } catch (err) { /* Privater Modus: dann eben nicht merken. */ }
    });

    $('#sesam-code-copy').addEventListener('click', function () {
      var feld = $('#sesam-code');
      feld.value = sesamCodeBauen();
      feld.focus();
      feld.select();
      var fertig = function () { $('#sesam-status').textContent = 'Code kopiert.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(feld.value).then(fertig, function () {
          $('#sesam-status').textContent = 'Bitte von Hand kopieren (Cmd+C).';
        });
      } else {
        $('#sesam-status').textContent = 'Bitte von Hand kopieren (Cmd+C).';
      }
    });

    $('#sesam-parse').addEventListener('click', function () {
      var ergebnis = sesamParse($('#sesam-input').value);
      if (ergebnis.fehler) {
        sesamVorschlaege = null;
        renderSesam();
        $('#sesam-status').textContent = ergebnis.fehler;
        return;
      }
      sesamVorschlaege = sesamClassify(ergebnis.termine);
      renderSesam();
      var angeboten = sesamVorschlaege.filter(function (v) { return v.gruppe !== 'aus'; }).length;
      $('#sesam-status').textContent = ergebnis.termine.length + ' Termine gelesen, '
        + angeboten + ' zur Auswahl.';
    });

    $('#sesam-reset').addEventListener('click', function () {
      sesamVorschlaege = null;
      $('#sesam-input').value = '';
      renderSesam();
      $('#sesam-status').textContent = '';
    });

    $('#ics-download').addEventListener('click', function () {
      var plan = activePlan();
      if (!plan.events.length) { alert('Es sind noch keine Termine erfasst.'); return; }
      var text = icsBauen(plan);
      downloadBlob(new Blob([text], { type: 'text/calendar;charset=utf-8' }),
        safeFilename(planTitle(plan)) + '.ics');
      $('#ics-status').textContent = plan.events.length +
        (plan.events.length === 1 ? ' Termin' : ' Termine') + ' in der Datei.';
    });

    $('#ics-help-toggle').addEventListener('click', function () {
      var box = $('#ics-help');
      box.hidden = !box.hidden;
      kalenderHilfeBeschriften();
      try {
        localStorage.setItem(KAL_HILFE_KEY, box.hidden ? 'zu' : 'auf');
      } catch (err) { /* Privater Modus: dann eben nicht merken. */ }
    });

    $('#json-export').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      downloadBlob(blob, 'miniplan-sicherung-' + today() + '.json');
    });

    $('#json-import').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          var plans = Array.isArray(data.plans) ? data.plans : (Array.isArray(data) ? data : null);
          if (!plans || !plans.length) throw new Error('Keine Pläne in der Datei gefunden.');

          // Gottesdienst-Liste nur übernehmen, wenn die eigene noch unberührt
          // ist — sonst würde eine Sicherung die eigenen Einstellungen kippen.
          if (Array.isArray(data.services) && data.services.length &&
            JSON.stringify(state.services) === JSON.stringify(DEFAULT_SERVICES)) {
            state.services = data.services;
          }
          plans.forEach(function (p) {
            p.id = uid();
            (p.events || []).forEach(function (ev) { ev.id = uid(); });
            state.plans.push(p);
          });
          state.activeId = state.plans[state.plans.length - 1].id;
          saveState();
          renderAll();
          alert(plans.length + ' Plan/Pläne importiert.');
        } catch (err) {
          alert('Import fehlgeschlagen: ' + err.message);
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });
  }

  /* -------------------------------------------------------------- Startwerte */

  function seedGeneratorDates() {
    var d = new Date();
    $('#gen-from').value = toISO(d);
    var end = new Date(d.getTime());
    end.setMonth(end.getMonth() + 3);
    $('#gen-to').value = toISO(end);
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!storageOK) showStorageWarning();
    // Schreibzugriff früh prüfen, damit die Warnung nicht erst beim Speichern kommt.
    try {
      localStorage.setItem(STORAGE_KEY + '.probe', '1');
      localStorage.removeItem(STORAGE_KEY + '.probe');
    } catch (e) {
      storageOK = false;
      showStorageWarning();
    }
    var vEl = $('#app-version');
    if (vEl) vEl.textContent = APP_VERSION;

    // Anleitung steht offen, bis sie jemand wegklappt.
    try {
      if (localStorage.getItem(HILFE_KEY) === 'zu') $('#sesam-help').hidden = true;
    } catch (err) { /* Privater Modus: dann eben offen lassen. */ }
    sesamHilfeBeschriften();
    $('#sesam-code').value = sesamCodeBauen();

    seedGeneratorDates();
    wire();
    renderAll();
  });
})();
