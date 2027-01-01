/* One-time fix: replaces the old artist name "Yae Yadir" with "Jae Laurent" in every text field under a
   database path. Used by the "Rename Yae Yadir" buttons in edit-database.html and edit-events.html. */
function hasOldArtist(value) {
  if (typeof value === 'string') return /Yae\s*Yadir/i.test(value);
  if (value && typeof value === 'object') return Object.keys(value).some(function (key) { return hasOldArtist(value[key]); });
  return false;
}

// The button only shows while something under the path still says Yae Yadir.
window.watchOldArtist = function (ref, button) {
  button.style.display = 'none';
  ref.on('value', function (snap) {
    button.style.display = hasOldArtist(snap.val()) ? '' : 'none';
  });
};

window.renameOldArtist = function (ref, button) {
  var OLD = /Yae\s*Yadir/gi;
  var NEW = 'Jae Laurent';
  var label = button.textContent;
  button.disabled = true;
  button.textContent = 'Checking...';

  ref.once('value').then(function (snap) {
    var updates = {};
    (function walk(value, path) {
      if (typeof value === 'string') {
        if (OLD.test(value)) updates[path] = value.replace(OLD, NEW);
        OLD.lastIndex = 0;
      } else if (value && typeof value === 'object') {
        Object.keys(value).forEach(function (key) { walk(value[key], path ? path + '/' + key : key); });
      }
    })(snap.val(), '');

    var count = Object.keys(updates).length;
    if (!count) { alert('No "Yae Yadir" left here. Everything already says Jae Laurent.'); return null; }
    if (!confirm('Change "Yae Yadir" to "Jae Laurent" in ' + count + ' place(s)?')) return null;
    button.textContent = 'Renaming...';
    return ref.update(updates).then(function () {
      alert('Done: renamed ' + count + ' place(s) to Jae Laurent.');
    });
  }).catch(function (err) {
    alert('Rename failed: ' + err.message);
  }).finally(function () {
    button.disabled = false;
    button.textContent = label;
  });
};
