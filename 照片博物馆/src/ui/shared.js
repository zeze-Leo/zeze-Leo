import { initAudio } from './audio.js';
import { loadExhibit } from '../storage/exhibit.js';

export async function initSharedOverlay(id, { onChange, onStart, onPhoto, canVisit }) {
  const byId = (name) => document.getElementById(name);
  const title = byId('exhibition-heading');
  const description = byId('exhibition-description');
  const home = byId('own-exhibit');
  byId('overlay').dataset.shared = '';
  home.href = new URL('./', window.location.href);
  home.hidden = false;
  byId('stage-label').hidden = true;
  byId('empty-list').hidden = true;
  byId('exit-btn').setAttribute('aria-label', '返回展厅首页');
  byId('exit-btn').querySelector('span').textContent = '返回展厅';
  description.textContent = '正在打开分享的展厅…';

  let exhibit;
  try {
    exhibit = await loadExhibit(id);
  } catch {
    title.textContent = '展厅暂不可用';
    description.textContent = '此展厅可能尚未发布或已被撤回。';
    return;
  }

  const { photos, theme, name } = exhibit;
  document.title = `${name}｜ZE LAB 照片博物馆`;
  title.textContent = name;
  description.textContent = '按顺序看展，或在展厅里自由走动。';
  byId('photo-count').textContent = `${photos.length} 张照片`;
  const rows = photos.map((photo) => {
    const row = document.createElement('li');
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'photo-link';
    link.setAttribute('aria-label', `查看 ${photo.name}`);
    const thumbnail = document.createElement('img');
    thumbnail.src = photo.previewUrl;
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    const label = document.createElement('span');
    label.textContent = photo.name;
    link.append(thumbnail, label);
    link.addEventListener('click', () => onPhoto(photo.id));
    row.append(link);
    return row;
  });
  byId('photo-list').replaceChildren(...rows);
  for (const [key, mode] of [['start-btn', 'guided'], ['roam-btn', 'roam']]) {
    const button = byId(key);
    button.disabled = !canVisit;
    button.addEventListener('click', () => onStart(mode));
  }
  byId('tree-btn').disabled = !canVisit;
  initAudio(byId('mute-btn'));
  onChange(photos, theme, name);
  byId('stage-label').hidden = !canVisit;
}
