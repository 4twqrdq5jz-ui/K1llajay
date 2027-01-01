/* Files (podcast audio, covers, portfolio photos) stored in Cloud Firestore instead of Firebase Storage.

   A Firestore document holds at most 1 MiB, so each file is split into ~900 KB pieces:
     files/{fileId}                 { name, type, size, chunks, createdAt }   (written last = upload finished)
     files/{fileId}/chunks/{index}  { index, type, data: <bytes> }

   FirestoreFiles.upload(blob, { name, onProgress })  -> Promise<fileId>   editors only: needs the Firestore
                                                                           compat SDK and a signed-in user
   FirestoreFiles.url(fileId)                          -> Promise<blob URL> any page: uses Firestore's REST API
   FirestoreFiles.shrinkImage(file, maxSize, quality)  -> Promise<Blob>     downscales a photo to a JPEG

   Firestore rules needed (Firestore Database -> Rules):
     match /files/{fileId} {
       allow read: if true;
       allow write: if request.auth != null;
       match /chunks/{chunk} { allow read: if true; allow write: if request.auth != null; }
     } */
(function () {
  var PROJECT = 'mainsite-eb919';
  var API_KEY = 'AIzaSyDQwlDjIGA2whvBDhOeLrnseQB4EoP7EcA';
  var REST = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/files/';
  var CHUNK_BYTES = 900 * 1024;
  var urlCache = {};

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function url(fileId) {
    if (!fileId) return Promise.reject(new Error('No file id'));
    if (urlCache[fileId]) return urlCache[fileId];
    var pieces = [];
    var type = 'application/octet-stream';

    function page(token) {
      var address = REST + encodeURIComponent(fileId) + '/chunks?pageSize=8&key=' + API_KEY +
        (token ? '&pageToken=' + encodeURIComponent(token) : '');
      return fetch(address)
        .then(function (res) {
          if (!res.ok) throw new Error('Could not load file (' + res.status + ')');
          return res.json();
        })
        .then(function (json) {
          (json.documents || []).forEach(function (doc) {
            var f = doc.fields || {};
            if (f.type && f.type.stringValue) type = f.type.stringValue;
            pieces.push({ index: Number(f.index && f.index.integerValue), bytes: base64ToBytes(f.data.bytesValue) });
          });
          return json.nextPageToken ? page(json.nextPageToken) : null;
        });
    }

    urlCache[fileId] = page().then(function () {
      if (!pieces.length) throw new Error('File not found');
      pieces.sort(function (a, b) { return a.index - b.index; });
      return URL.createObjectURL(new Blob(pieces.map(function (p) { return p.bytes; }), { type: type }));
    });
    urlCache[fileId].catch(function () { delete urlCache[fileId]; });
    return urlCache[fileId];
  }

  function upload(blob, options) {
    options = options || {};
    if (typeof firebase === 'undefined' || !firebase.firestore) {
      return Promise.reject(new Error('The Firestore SDK is not loaded on this page.'));
    }
    var db = firebase.firestore();
    var fileDoc = db.collection('files').doc();
    var type = blob.type || 'application/octet-stream';
    var total = Math.max(1, Math.ceil(blob.size / CHUNK_BYTES));
    var index = 0;

    function next() {
      if (index >= total) return null;
      var i = index++;
      return blob.slice(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES).arrayBuffer().then(function (buffer) {
        return fileDoc.collection('chunks').doc(String(i)).set({
          index: i,
          type: type,
          data: firebase.firestore.Blob.fromUint8Array(new Uint8Array(buffer))
        });
      }).then(function () {
        if (options.onProgress) options.onProgress(index / total);
        return next();
      });
    }

    return Promise.resolve(next()).then(function () {
      return fileDoc.set({
        name: options.name || blob.name || 'file',
        type: type,
        size: blob.size,
        chunks: total,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }).then(function () { return fileDoc.id; });
  }

  // Downscale a photo so uploads stay small. Falls back to the original file if the browser can't decode it.
  function shrinkImage(file, maxSize, quality) {
    if (typeof createImageBitmap !== 'function') return Promise.resolve(file);
    return createImageBitmap(file).then(function (bitmap) {
      var scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return new Promise(function (resolve) {
        canvas.toBlob(function (out) { resolve(out || file); }, 'image/jpeg', quality || 0.85);
      });
    }).catch(function () { return file; });
  }

  window.FirestoreFiles = { upload: upload, url: url, shrinkImage: shrinkImage };
})();
