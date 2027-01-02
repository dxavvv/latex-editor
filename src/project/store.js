// Projects live in IndexedDB of this browser. Nothing is sent anywhere.
const NAME = 'latex-editor';
let opening;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('projects', { keyPath: 'id' });
      request.result.createObjectStore('versions', { keyPath: 'id', autoIncrement: true }).createIndex('project', 'project');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

async function run(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    let result;
    work(transaction, (value) => { result = value; });
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error('The browser refused to save.'));
  });
}

const get = (request, done) => { request.onsuccess = () => done(request.result); };
const MAX_VERSIONS = 60;

export const listProjects = () => run('projects', 'readonly', (t, done) => {
  const list = [];
  t.objectStore('projects').openCursor().onsuccess = ({ target: { result: cursor } }) => {
    if (!cursor) return done(list.sort((a, b) => b.updated - a.updated));
    const { id, name, updated, files } = cursor.value;
    list.push({ id, name, updated, count: Object.keys(files).length });
    cursor.continue();
  };
});
export const loadProject = (id) => run('projects', 'readonly', (t, done) => get(t.objectStore('projects').get(id), done));
export const saveProject = (project) => run('projects', 'readwrite', (t) => t.objectStore('projects').put(project));

export const removeProject = (id) => run(['projects', 'versions'], 'readwrite', (t) => {
  t.objectStore('projects').delete(id);
  t.objectStore('versions').index('project').openKeyCursor(IDBKeyRange.only(id)).onsuccess = ({ target: { result: cursor } }) => {
    if (!cursor) return;
    t.objectStore('versions').delete(cursor.primaryKey);
    cursor.continue();
  };
});

/** Keeps the text of a project. Pictures are not copied: they rarely change and take most of the space. */
export const addVersion = (project, label = '') => run('versions', 'readwrite', (t) => {
  const store = t.objectStore('versions');
  const files = Object.fromEntries(Object.entries(project.files).filter(([, data]) => typeof data === 'string'));
  store.add({ project: project.id, time: Date.now(), label, files });
  get(store.index('project').getAllKeys(project.id), (keys) => keys.slice(0, -MAX_VERSIONS).forEach((key) => store.delete(key)));
});
export const listVersions = (id) => run('versions', 'readonly', (t, done) => get(t.objectStore('versions').index('project').getAll(id), (all) => done(all.reverse())));

export const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
