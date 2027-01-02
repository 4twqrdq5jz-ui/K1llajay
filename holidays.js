/* Holidays for the events calendar.
   Worked out from the calendar for any year, never stored in Firebase, so they cannot be edited or
   deleted in the events editor. To add or remove a holiday, change the list below.
   window.SiteHolidays.forYear(2027) -> [{ date: '2027-01-18', title: 'Martin Luther King Jr. Day', type: 'holiday', holiday: true }, ...]
   window.SiteHolidays.between(fromDate, toDate) -> the same, for every day in that range (both ends included). */
(function () {
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function key(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }

  // The nth given weekday (0 = Sunday) of a month; n = -1 means the last one.
  function nthWeekday(y, m, weekday, n) {
    if (n > 0) {
      var first = new Date(y, m - 1, 1).getDay();
      return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
    }
    var lastDay = new Date(y, m, 0).getDate();
    var lastWeekday = new Date(y, m - 1, lastDay).getDay();
    return lastDay - ((lastWeekday - weekday + 7) % 7);
  }

  // Western Easter Sunday (Anonymous Gregorian algorithm).
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return [month, day];
  }

  var MON = 1, THU = 4, SUN = 0;

  function forYear(y) {
    var e = easter(y);
    var list = [
      [1, 1, "New Year's Day"],
      [1, nthWeekday(y, 1, MON, 3), 'Martin Luther King Jr. Day'],
      [2, 1, 'Black History Month Begins'],
      [2, 14, "Valentine's Day"],
      [2, nthWeekday(y, 2, MON, 3), "Presidents' Day"],
      [3, 17, "St. Patrick's Day"],
      [e[0], e[1], 'Easter Sunday'],
      [5, nthWeekday(y, 5, SUN, 2), "Mother's Day"],
      [5, nthWeekday(y, 5, MON, -1), 'Memorial Day'],
      [6, 1, 'Pride Month Begins'],
      [6, 19, 'Juneteenth'],
      [6, nthWeekday(y, 6, SUN, 3), "Father's Day"],
      [7, 4, 'Independence Day'],
      [9, nthWeekday(y, 9, MON, 1), 'Labor Day'],
      [10, nthWeekday(y, 10, MON, 2), "Indigenous Peoples' Day"],
      [10, 31, 'Halloween'],
      [11, 11, 'Veterans Day'],
      [11, nthWeekday(y, 11, THU, 4), 'Thanksgiving'],
      [12, 24, 'Christmas Eve'],
      [12, 25, 'Christmas Day'],
      [12, 26, 'Kwanzaa Begins'],
      [12, 31, "New Year's Eve"]
    ];
    return list.map(function (h) {
      return { date: key(y, h[0], h[1]), title: h[2], type: 'holiday', holiday: true };
    }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  function between(from, to) {
    var start = key(from.getFullYear(), from.getMonth() + 1, from.getDate());
    var end = key(to.getFullYear(), to.getMonth() + 1, to.getDate());
    var out = [];
    for (var y = from.getFullYear(); y <= to.getFullYear(); y++) {
      forYear(y).forEach(function (h) { if (h.date >= start && h.date <= end) out.push(h); });
    }
    return out;
  }

  window.SiteHolidays = { forYear: forYear, between: between, color: '#7BE495' };
})();
