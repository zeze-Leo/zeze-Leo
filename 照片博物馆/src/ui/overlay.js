import { initAudio } from './audio.js';
import { handleUpload, processImage } from './upload.js';
import { deletePhoto, getAlbumPhotos, reorderPhotos, replacePhoto } from '../storage/db.js';
import { createExhibitArchive } from '../storage/exhibit.js';

const DEFAULT_THEME = { wall: '#d8d3c3', floor: '#62503d', light: '#fff2da' };
const SETTINGS_KEY = 'ze-lab-albums';
const byId = (id) => document.getElementById(id);

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (saved?.albums?.some((album) => album.id === saved.active)) return saved;
  } catch { /* Use the default collection when stored settings cannot be read. */ }
  return { active: 'default', albums: [{ id: 'default', name: '我的相册', theme: DEFAULT_THEME }] };
}

export async function initOverlay({ onChange, onStart, onPhoto, canVisit }) {
  const settings = loadSettings();
  const select = byId('album-select');
  const list = byId('photo-list');
  const drop = byId('upload-btn');
  const fileInput = byId('file-input');
  const replaceInput = byId('replace-input');
  const status = byId('status');
  const form = byId('album-form');
  const name = byId('album-name');
  let photos = [];
  let urls = [];
  let busy = false;
  let replacing;
  const album = () => settings.albums.find(({ id }) => id === settings.active);
  const exportButton = byId('export-exhibit');
  const exportStatus = byId('export-status');
  let exporting = false;

  function announce(message, isError = false) {
    status.textContent = message;
    status.hidden = !message;
    status.toggleAttribute('data-error', isError);
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function syncControls() {
    for (const button of list.querySelectorAll('button')) {
      button.disabled = busy || button.dataset.available === 'false';
    }
    for (const control of [drop, select, byId('new-album'), ...form.elements,
      ...Object.keys(DEFAULT_THEME).map(byId)]) {
      control.disabled = busy;
    }
    for (const id of ['start-btn', 'roam-btn']) {
      byId(id).disabled = busy || !photos.length || !canVisit;
    }
    byId('tree-btn').disabled = busy || !canVisit;
    exportButton.disabled = busy || exporting || !photos.length;
  }

  function refreshScene() {
    const active = album();
    onChange(photos, { ...DEFAULT_THEME, ...active.theme }, active.name);
  }

  function action(label, title, handler, available = true) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.dataset.available = available;
    button.addEventListener('click', handler);
    return button;
  }

  async function refresh() {
    photos = await getAlbumPhotos(settings.active);
    select.replaceChildren(...settings.albums.map(({ name, id }) => new Option(name, id)));
    select.value = settings.active;
    const theme = { ...DEFAULT_THEME, ...album().theme };
    for (const [key, value] of Object.entries(theme)) byId(key).value = value;

    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
    const rows = photos.map((photo, index) => {
      const { id, name, blob } = photo;
      const row = document.createElement('li');
      row.dataset.photoId = id;
      const link = action('', `查看 ${name}`, () => onPhoto(id));
      link.className = 'photo-link';
      const thumb = document.createElement('img');
      const text = document.createElement('span');
      const url = URL.createObjectURL(blob);
      urls.push(url);
      thumb.src = url;
      thumb.alt = '';
      thumb.loading = 'lazy';
      text.textContent = name;
      link.append(thumb, text);
      row.append(link,
        action('↑', `上移 ${name}`, () => movePhoto(index, -1), index > 0),
        action('↓', `下移 ${name}`, () => movePhoto(index, 1), index < photos.length - 1),
        action('替换', `替换 ${name}`, () => { replacing = id; replaceInput.click(); }),
        action('移除', `移除 ${name}`, () => {
          if (window.confirm(`从相册移除「${name}」？`)) perform(() => deletePhoto(id));
        }),
      );
      return row;
    });
    const scroll = list.scrollTop;
    list.replaceChildren(...rows);
    list.scrollTop = scroll;
    byId('photo-count').textContent = `${photos.length} 张照片`;
    byId('empty-list').hidden = photos.length > 0;
    refreshScene();
    syncControls();
  }

  async function perform(work) {
    if (busy) return;
    busy = true;
    syncControls();
    announce('');
    try {
      const result = await work();
      await refresh();
      if (result) announce(result.message, result.isError);
    } catch {
      announce('操作未完成，请检查浏览器存储空间后重试。', true);
    } finally {
      busy = false;
      syncControls();
    }
  }

  function movePhoto(index, direction) {
    const reordered = [...photos];
    const [photo] = reordered.splice(index, 1);
    reordered.splice(index + direction, 0, photo);
    perform(() => reorderPhotos(reordered)).then(() => {
      list.querySelector(`[data-photo-id="${photo.id}"] .photo-link`)?.focus({ preventScroll: true });
    });
  }

  function importFiles(files) {
    if (!files.length) return;
    perform(async () => {
      const result = await handleUpload(files, settings.active,
        (index, total) => announce(`正在导入 ${index} / ${total}`));
      let message = `已导入 ${result.saved} 张照片。`;
      if (result.skipped) message += ` ${result.skipped} 个文件无法读取。`;
      if (result.storageError) message += ' 存储写入失败，剩余文件未导入。';
      return { message, isError: !result.saved || result.storageError };
    });
  }

  drop.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    importFiles([...fileInput.files]);
    fileInput.value = '';
  });
  replaceInput.addEventListener('change', () => {
    const [file] = replaceInput.files;
    if (file) perform(async () => {
      let image;
      try { image = await processImage(file); } catch {
        return { message: '无法读取替换图片，原照片仍在。', isError: true };
      }
      await replacePhoto(replacing, image);
      return { message: '已替换照片。' };
    });
    replaceInput.value = '';
  });

  const isFileDrag = (event) => event.dataTransfer.types.includes('Files');
  window.addEventListener('dragover', (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    const accepts = !busy && !byId('overlay').hidden;
    event.dataTransfer.dropEffect = accepts ? 'copy' : 'none';
    drop.classList.toggle('dragging', accepts);
  });
  window.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) drop.classList.remove('dragging');
  });
  window.addEventListener('drop', (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    drop.classList.remove('dragging');
    if (!byId('overlay').hidden) importFiles([...event.dataTransfer.files]);
  });

  select.addEventListener('change', () => perform(() => {
    settings.active = select.value;
    saveSettings();
  }));
  byId('new-album').addEventListener('click', () => {
    form.hidden = false;
    name.focus();
  });
  byId('cancel-album').addEventListener('click', () => {
    form.hidden = true;
    byId('new-album').focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = name.value.trim();
    if (!title) return name.focus();
    perform(() => {
      const id = crypto.randomUUID();
      settings.albums.push({ id, name: title, theme: DEFAULT_THEME });
      settings.active = id;
      saveSettings();
      form.reset();
      form.hidden = true;
    }).then(() => drop.focus());
  });

  for (const key of Object.keys(DEFAULT_THEME)) {
    byId(key).addEventListener('change', (event) => {
      album().theme = { ...album().theme, [key]: event.target.value };
      try {
        saveSettings();
        refreshScene();
      } catch {
        announce('无法保存展厅外观，请检查浏览器存储后重试。', true);
      }
    });
  }

  byId('start-btn').addEventListener('click', () => onStart('guided'));
  byId('roam-btn').addEventListener('click', () => onStart('roam'));
  exportButton.addEventListener('click', async () => {
    if (busy || exporting || !photos.length) return;
    exporting = true;
    syncControls();
    exportStatus.hidden = false;
    const active = album();
    const snapshot = { photos, name: active.name, theme: { ...DEFAULT_THEME, ...active.theme } };
    try {
      const { id, blob } = await createExhibitArchive(snapshot, (current, total) => {
        exportStatus.textContent = `正在打包照片 ${current} / ${total}…`;
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ZE-LAB-exhibit-${id}.zip`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      exportStatus.textContent = '发布包已准备好。上线后，访客链接就能打开这版展厅。';
    } catch {
      exportStatus.textContent = '无法打包展厅，请检查设备空间后重试。';
    } finally {
      exporting = false;
      syncControls();
    }
  });
  initAudio(byId('mute-btn'));
  await refresh();
}
