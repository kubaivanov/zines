let connection;

function open() {
  connection ??= new Promise((resolve, reject) => {
    // The database keeps its original name so drafts saved before the rename still open.
    const request = indexedDB.open('zajn-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('studio');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return connection;
}

export async function restore() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('studio').objectStore('studio').get('current');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function save(project, templates) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('studio', 'readwrite');
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore('studio').put({ project, templates }, 'current');
  });
}
