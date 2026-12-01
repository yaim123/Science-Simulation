import { defaultSettings, experiments, overlayLabels } from './experiments.js';
import {
  addCompass, adjustCompass, COMPASS_BEARINGS, COMPASS_MAX_DISTANCE, COMPASS_MIN_DISTANCE,
  removeCompass, selectedCompass,
} from './compasses.js';
import { icon, renderIcons } from './icons.js';
import { createCommutatorLesson, lessonAngle } from './commutator-lesson.js';
import { brushContact, commutatorGapDegrees, RAD } from './physics.js';
import { createViewer } from './viewer.js';

const $ = (id) => document.getElementById(id);
const keys = Object.keys(experiments);
const states = Object.fromEntries(keys.map((key) => [key, defaultSettings()]));
let active = 'straight';
let settings = states[active];
let cameraView = 'default';
let explanationVisible = true;
let displayMode = null;
const tabs = $('tabs');
const controlBody = $('control-body');
const helpButton = $('help-button');
const fullscreenButton = $('fullscreen-button');
const viewerFullscreenButton = $('viewer-fullscreen');
const viewerCard = $('viewer');
const conceptButton = $('explanation-toggle');
const zoomButton = $('commutator-zoom');
const lessonPanel = $('commutator-lesson');
const updateLesson = createCommutatorLesson(lessonPanel);
document.body.classList.toggle('touch-capable', navigator.maxTouchPoints > 0);
renderIcons(document);
helpButton.setAttribute('aria-label', '사용 안내');
conceptButton.setAttribute('aria-label', '개념 숨기기');
fullscreenButton.setAttribute('aria-label', '전체 화면');

function onView(view) {
  cameraView = view;
  const observingCommutator = view === 'close';
  for (const button of $('camera-presets').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  }
  for (const button of [zoomButton, $('close-view')]) {
    if (!button) continue;
    button.setAttribute('aria-pressed', String(observingCommutator));
    button.lastElementChild.textContent = observingCommutator ? '확대 닫기' : '정류자 확대';
  }
  viewerCard.classList.toggle('commutator-view', observingCommutator);
  lessonPanel.hidden = !observingCommutator;
}

function onRender(experiment) {
  if (active !== 'motor' || !experiment?.model) return;
  const slider = $('angle');
  const degrees = Math.round(experiment.model.angle / RAD);
  if (settings.playing) slider.value = degrees;
  const angleText = `${slider.value}°`;
  if ($('angle-value').textContent !== angleText) $('angle-value').textContent = angleText;
  const contact = brushContact(experiment.model.angle);
  let status = contact > 0 ? '왼쪽 브러시와 A 접촉' : '왼쪽 브러시와 B 접촉';
  if (!contact) status = '절연 틈 · 전류 끊김';
  if (!settings.commutation) status = '비교 모드 · 전류 방향 고정';
  if (!settings.power) status = '전원 꺼짐';
  const contactStatus = $('contact-status');
  if (contactStatus.textContent !== status) contactStatus.textContent = status;
  if (cameraView === 'close') updateLesson(experiment.model, settings);
}

function onPickCompass(id) {
  settings.selectedCompass = id;
  $('compass-placement-note').textContent = '';
  syncControls();
  viewer?.refresh();
}

const viewer = createViewer($('viewport'), $('scene-labels'), $('axis-guide'), { onView, onRender, onPickCompass });

function toggle(id, label, marker, kind = 'neutral') {
  return `<label class="control-row"><span class="control-label"><span class="mark ${kind}">${icon(marker)}</span>${label}</span><input class="switch" type="checkbox" id="${id}" role="switch"></label>`;
}

function action(id, label, marker, statusId) {
  return `<div class="control-row"><span class="control-label"><span class="mark neutral">${icon(marker)}</span>${label}</span><span class="action-status" id="${statusId}"></span><button type="button" class="action-button" id="${id}" aria-label="${label} 반전">반전</button></div>`;
}

function slider(id, label, min, max, step) {
  return `<div class="slider-row"><label class="slider-label" for="${id}">${label}<output class="slider-value" id="${id}-value" for="${id}"></output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`;
}

function section(name, content) {
  return `<section class="control-section" aria-label="${name}"><h3 class="control-caption">${name}</h3>${content}</section>`;
}

function renderControls() {
  const usesMagnet = active === 'force' || active === 'motor';
  const overlayList = experiments[active].overlays;
  const power = section('전원과 방향',
    toggle('power', '전원', 'power') +
    action('reverse-current', active === 'motor' ? '전원 극성' : '전류 방향', 'reverse', 'current-status') +
    (usesMagnet ? action('reverse-magnet', '자석 극성', 'magnet', 'magnet-status') : ''));
  const overlays = section('표시 설정', overlayList.map((key) => toggle(key, key === 'compass' ? '나침반' : `${overlayLabels[key]} 화살표`, key === 'compass' ? 'compass' : 'arrow', key)).join(''));
  const position = active === 'straight' ? section('나침반 배치',
    `<label class="control-row" for="compass-select">조절할 나침반<span class="select-wrap"><select id="compass-select"></select>${icon('chevron')}</span></label>` +
    `<div class="control-actions"><button type="button" class="action-button" id="add-compass">${icon('plus')} 나침반 추가</button><button type="button" class="action-button secondary-action" id="remove-compass">선택 삭제</button></div>` +
    slider('bearing', '둘레 각도', -180, 180, 1) +
    slider('distance', '도선과 거리', COMPASS_MIN_DISTANCE, COMPASS_MAX_DISTANCE, .01) +
    slider('rotation', '나침반 몸체 회전', -180, 180, 1) +
    '<p id="compass-placement-note" class="control-hint placement-note" role="status"></p>') : '';
  const motion = active === 'motor' ? section('회전 조절',
    `<div class="control-actions"><button type="button" class="action-button" id="play-pause"></button><button type="button" class="action-button" id="step" aria-label="15도 한 단계 회전">${icon('step')} 한 단계</button></div>` +
    slider('angle', '회전 각도', 0, 360, 1) +
    `<label class="control-row" for="speed">재생 속도<span class="select-wrap"><select id="speed"><option value="0.1">0.1배속</option><option value="0.25">0.25배속</option><option value="0.5">0.5배속</option><option value="1">1배속</option></select>${icon('chevron')}</span></label>` +
    toggle('commutation', '정류 기능', 'reverse') +
    `<button type="button" class="action-button" id="close-view" aria-pressed="false">${icon('zoom')}<span>정류자 확대</span></button>` +
    '<p id="contact-status" class="control-hint"></p>') : '';
  controlBody.innerHTML = power + overlays + position + motion;
  $('legend').innerHTML = overlayList.filter((key) => key !== 'compass').map((key) =>
    `<span class="legend-item" data-kind="${key}">${icon('arrow')} ${overlayLabels[key]}</span>`).join('');
}

function syncCompassControls() {
  const compass = selectedCompass(settings);
  const select = $('compass-select');
  const ids = settings.compasses.map(({ id }) => id).join(',');
  if (select.dataset.ids !== ids) {
    select.innerHTML = settings.compasses.length
      ? settings.compasses.map(({ id }) => `<option value="${id}">나침반 ${id}</option>`).join('')
      : '<option value="">배치 없음</option>';
    select.dataset.ids = ids;
  }
  select.value = compass?.id ?? '';
  select.disabled = $('remove-compass').disabled = !compass;
  $('add-compass').disabled = settings.compasses.length === COMPASS_BEARINGS.length;
  for (const key of ['bearing', 'distance', 'rotation']) {
    $(key).disabled = !compass;
    if (compass) $(key).value = compass[key];
    $(`${key}-value`).textContent = compass ? (key === 'distance' ? compass[key].toFixed(2) : `${compass[key]}°`) : '−';
  }
}

function syncControls() {
  const { power, polarity, magnet, playing, speed, commutation } = settings;
  $('power').checked = power;
  $('power-badge').classList.toggle('off', !power);
  $('power-badge').lastElementChild.textContent = power ? '전원 켜짐' : '전원 꺼짐';
  $('current-status').textContent = active === 'straight' ? (polarity > 0 ? '위쪽' : '아래쪽') : (polarity > 0 ? '기본' : '반전됨');
  if ($('magnet-status')) $('magnet-status').textContent = magnet > 0 ? '기본' : '반전됨';
  for (const key of experiments[active].overlays) $(key).checked = settings[key];
  for (const entry of $('legend').children) entry.classList.toggle('off', !settings[entry.dataset.kind]);
  if (active === 'straight') syncCompassControls();
  if (active === 'motor') {
    const playButton = $('play-pause');
    const label = playing ? '일시 정지' : '재생';
    if (playButton.textContent.trim() !== label) playButton.innerHTML = `${icon(playing ? 'pause' : 'play')} ${label}`;
    $('speed').value = speed;
    $('commutation').checked = commutation;
  }
}

function selectExperiment(key, focus = false) {
  active = key;
  settings = states[key];
  const experiment = experiments[key];
  zoomButton.hidden = key !== 'motor';
  for (const tab of tabs.children) {
    const selected = tab.dataset.key === key;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  }
  $('experiment').setAttribute('aria-labelledby', `tab-${key}`);
  $('experiment-title').textContent = experiment.title;
  $('experiment-description').textContent = experiment.description;
  $('concept-text').textContent = experiment.concept;
  $('concept-note').textContent = experiment.note;
  renderControls();
  syncControls();
  viewer?.open(key, experiment.camera, settings);
  if (active === 'motor' && viewer?.experiment?.model) {
    $('angle').value = Math.round(viewer.experiment.model.angle / RAD);
    onRender(viewer.experiment);
  }
}

tabs.innerHTML = keys.map((key) => `<button type="button" role="tab" class="experiment-tab" id="tab-${key}" data-key="${key}" aria-controls="experiment">${icon(experiments[key].icon)}<span>${experiments[key].tab}</span></button>`).join('');
tabs.addEventListener('click', (event) => {
  const key = event.target.closest('button')?.dataset.key;
  if (key && key !== active) selectExperiment(key);
});
tabs.addEventListener('keydown', (event) => {
  const index = keys.indexOf(active);
  const next = { ArrowLeft: keys[(index + keys.length - 1) % keys.length], ArrowRight: keys[(index + 1) % keys.length], Home: keys[0], End: keys.at(-1) }[event.key];
  if (!next) return;
  event.preventDefault();
  selectExperiment(next, true);
});

function setAngle(degrees) {
  const model = viewer?.experiment?.model;
  settings.playing = false;
  if (model) {
    model.angle = degrees * RAD;
    model.velocity = 0;
  }
  $('angle').value = degrees;
  $('angle-value').textContent = `${degrees}°`;
}

function toggleCommutatorView() {
  if (!viewer?.experiment?.model) return;
  if (cameraView === 'close') {
    viewer.setView();
    return;
  }
  $('angle').value = Math.round(viewer.experiment.model.angle / RAD);
  settings.playing = false;
  viewer.setView('close');
}

function refreshMotorControls() {
  syncControls();
  onRender(viewer?.experiment);
  viewer?.refresh();
}

zoomButton.addEventListener('click', () => {
  toggleCommutatorView();
  refreshMotorControls();
});
lessonPanel.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  const model = viewer?.experiment?.model;
  if (!button || !model) return;
  const gap = commutatorGapDegrees(model.angle);
  const direction = settings.polarity * settings.magnet;
  if (button.id === 'replay-commutator') {
    setAngle(gap - 45 * direction);
    settings.speed = .25;
    settings.playing = true;
  } else {
    setAngle(lessonAngle(gap, direction, Number(button.dataset.phase)));
  }
  refreshMotorControls();
});

controlBody.addEventListener('input', ({ target }) => {
  if (target.id === 'compass-select') {
    onPickCompass(Number(target.value));
    return;
  }
  if (target.type === 'checkbox') settings[target.id] = target.checked;
  if (target.id === 'speed') settings.speed = Number(target.value);
  if (['bearing', 'distance', 'rotation'].includes(target.id)) {
    const placed = adjustCompass(settings, target.id, Number(target.value));
    $('compass-placement-note').textContent = placed ? '' : '다른 나침반과 겹칩니다.';
  }
  if (target.id === 'angle') setAngle(Number(target.value));
  syncControls();
  onRender(viewer?.experiment);
  viewer?.refresh();
});

controlBody.addEventListener('click', (event) => {
  switch (event.target.closest('button')?.id) {
    case 'reverse-current': settings.polarity *= -1; break;
    case 'reverse-magnet': settings.magnet *= -1; break;
    case 'play-pause': settings.playing = !settings.playing; break;
    case 'step': setAngle((Number($('angle').value) + 15) % 360); break;
    case 'close-view': toggleCommutatorView(); break;
    case 'add-compass': {
      const added = addCompass(settings);
      $('compass-placement-note').textContent = added ? '' : '나침반을 놓을 빈자리가 없습니다.';
      break;
    }
    case 'remove-compass':
      removeCompass(settings);
      $('compass-placement-note').textContent = '';
      break;
    default: return;
  }
  syncControls();
  onRender(viewer?.experiment);
  viewer?.refresh();
});

$('experiment-reset').addEventListener('click', () => {
  Object.assign(settings, defaultSettings());
  if (active === 'straight') $('compass-placement-note').textContent = '';
  syncControls();
  viewer?.reset();
  if (viewer?.experiment) onRender(viewer.experiment);
});
$('camera-reset').addEventListener('click', () => viewer?.setView());
$('camera-presets').addEventListener('click', (event) => {
  const view = event.target.closest('button')?.dataset.view;
  if (view) viewer?.setView(view);
});

conceptButton.addEventListener('click', () => {
  explanationVisible = !explanationVisible;
  $('concept').hidden = !explanationVisible;
  $('experiment-description').hidden = !explanationVisible;
  document.body.classList.toggle('explanation-hidden', !explanationVisible);
  conceptButton.setAttribute('aria-pressed', String(explanationVisible));
  const label = explanationVisible ? '개념 숨기기' : '개념 보기';
  conceptButton.setAttribute('aria-label', label);
  conceptButton.lastElementChild.textContent = label;
});
helpButton.addEventListener('click', () => $('help-dialog').showModal());

function syncFullscreen() {
  const full = document.fullscreenElement === document.documentElement || displayMode === 'page';
  const sceneOnly = document.fullscreenElement === viewerCard || displayMode === 'viewer';
  const label = full ? '전체 화면 종료' : '전체 화면';
  const viewerLabel = sceneOnly ? '3D 관찰 화면 닫기' : '3D 관찰 화면만 크게';
  fullscreenButton.setAttribute('aria-label', label);
  fullscreenButton.firstElementChild.innerHTML = icon(full ? 'minimize' : 'maximize');
  fullscreenButton.lastElementChild.textContent = label;
  viewerFullscreenButton.setAttribute('aria-label', viewerLabel);
  viewerFullscreenButton.title = viewerLabel;
  viewerFullscreenButton.firstElementChild.innerHTML = icon(sceneOnly ? 'minimize' : 'maximize');
  document.body.classList.toggle('fullscreen-fallback', displayMode === 'page');
  document.body.classList.toggle('viewer-open', displayMode === 'viewer');
  viewerCard.classList.toggle('presentation-fallback', displayMode === 'viewer');
}
document.addEventListener('fullscreenchange', syncFullscreen);
async function toggleFullscreen(target, fallback) {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else if (displayMode) {
    displayMode = null;
  } else if (document.fullscreenEnabled && target.requestFullscreen) {
    try { await target.requestFullscreen(); } catch { displayMode = fallback; }
  } else {
    displayMode = fallback;
  }
  syncFullscreen();
}
fullscreenButton.addEventListener('click', () => toggleFullscreen(document.documentElement, 'page'));
viewerFullscreenButton.addEventListener('click', () => toggleFullscreen(viewerCard, 'viewer'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && displayMode) {
    displayMode = null;
    syncFullscreen();
  }
});

selectExperiment(active);
