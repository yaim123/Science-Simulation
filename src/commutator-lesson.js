import { brushContact, commutatorGapDegrees, commutatorPhase, CONTACT_GAP, motorCurrent, RAD } from './physics.js';
import { icon } from './icons.js';

const phases = [
  ['틈에 닿기 전', '구리 조각에 접촉'],
  ['틈에 닿는 순간', '두 브러시가 절연 틈에 닿음'],
  ['틈을 지난 뒤', '반대쪽 구리 조각에 접촉'],
];

export function lessonAngle(gap, direction, phase) {
  return gap + (phase - 1) * 18 * direction;
}

function halfRing(sign) {
  const radius = 24;
  const x = Math.sin(CONTACT_GAP) * radius * sign;
  const y = Math.cos(CONTACT_GAP) * radius;
  return `<path d="M${x} ${-y} A24 24 0 0 ${sign > 0 ? 1 : 0} ${x} ${y} Z" fill="${sign > 0 ? '#bb651e' : '#984a17'}"/>`;
}

function contactDiagram() {
  return `<svg class="contact-diagram" viewBox="0 0 124 62" aria-hidden="true">
    <g transform="translate(62 31)">
      <circle r="24.5" fill="#7351b6"/>
      <g data-diagram-rotor>${halfRing(-1)}${halfRing(1)}</g>
      <circle r="5.5" fill="#e3e5ef" stroke="#626985" stroke-width="1.6"/>
      <text data-diagram-label="-1">A</text><text data-diagram-label="1">B</text>
    </g>
    <rect x="6" y="23" width="25" height="16" rx="4" fill="#59647e"/>
    <rect x="93" y="23" width="25" height="16" rx="4" fill="#59647e"/>
    <path d="M29 31h9m48 0h9" stroke-width="5.5" stroke-linecap="round" class="diagram-contact"/>
  </svg>`;
}

export function createCommutatorLesson(panel) {
  panel.innerHTML = `
    <div class="lesson-heading">
      <div><h3 id="lesson-title">정류자의 세 순간</h3><p>회색 브러시는 고정되어 있고, A·B 구리 조각은 코일과 함께 돌아갑니다.</p></div>
      <button type="button" class="action-button" id="replay-commutator">${icon('play')} 느리게 통과 보기</button>
    </div>
    <div class="lesson-steps" role="group" aria-label="정류 과정 단계">
      ${phases.map(([title, subtitle], index) => `<button type="button" class="lesson-step" data-phase="${index}" aria-pressed="false">
        ${contactDiagram()}<strong>${title}</strong><span data-diagram-contact>${subtitle}</span>
      </button>`).join('')}
    </div>
    <div class="lesson-readout" id="lesson-readout">
      <div class="lesson-current"><span>코일 전류</span><strong id="lesson-current"></strong></div>
      <p id="lesson-explanation"></p>
    </div>`;
  const steps = [...panel.querySelectorAll('.lesson-step')];
  const replay = panel.querySelector('#replay-commutator');
  const readout = panel.querySelector('#lesson-readout');
  const currentLabel = panel.querySelector('#lesson-current');
  const explanation = panel.querySelector('#lesson-explanation');
  let scheme;
  let stateKey;

  return (model, settings) => {
    const { angle } = model;
    const direction = (settings.playing && Math.sign(model.velocity)) || settings.polarity * settings.magnet;
    const gap = commutatorGapDegrees(angle);
    const phase = commutatorPhase(angle, direction);
    const current = motorCurrent(angle, settings);
    const contact = brushContact(angle);
    if (scheme !== `${gap}:${direction}`) {
      scheme = `${gap}:${direction}`;
      steps.forEach((step, index) => {
        const degrees = lessonAngle(gap, direction, index);
        step.querySelector('[data-diagram-rotor]').setAttribute('transform', `rotate(${-degrees})`);
        if (index !== 1) {
          const [left, right] = brushContact(degrees * RAD) > 0 ? ['A', 'B'] : ['B', 'A'];
          step.querySelector('[data-diagram-contact]').textContent = `왼쪽 ${left} · 오른쪽 ${right}`;
        }
        for (const marker of step.querySelectorAll('[data-diagram-label]')) {
          const offset = 14 * Number(marker.dataset.diagramLabel);
          marker.setAttribute('x', (Math.cos(degrees * RAD) * offset).toFixed(2));
          marker.setAttribute('y', (-Math.sin(degrees * RAD) * offset).toFixed(2));
        }
      });
    }
    const key = `${phase}:${current}:${contact}:${settings.power}:${settings.commutation}`;
    if (stateKey === key) return;
    stateKey = key;
    steps.forEach((step, index) => step.setAttribute('aria-pressed', String(phase === index)));
    replay.disabled = !settings.power || !settings.commutation;
    readout.dataset.open = String(!contact && settings.power && settings.commutation);
    currentLabel.textContent = current === 0 ? (settings.power ? '잠시 끊김' : '전원 꺼짐') : (current > 0 ? 'A → B' : 'B → A');
    if (!settings.power) {
      explanation.textContent = '전원이 꺼져 있어 접촉 위치를 바꿔도 코일에 전류가 흐르지 않습니다.';
    } else if (!settings.commutation) {
      explanation.textContent = '정류 기능을 끈 비교 상태에서는 코일 전류 방향을 일정하게 유지합니다.';
    } else if (phase === 1) {
      explanation.textContent = '보라색 틈은 전기가 통하지 않습니다. 전류와 힘은 잠시 사라지고, 이미 돌던 코일은 관성으로 틈을 지나갑니다.';
    } else if (phase === 2) {
      explanation.textContent = '브러시가 반대쪽 구리 조각에 닿아 전류가 뒤집힙니다. 코일 양쪽의 위치와 힘 방향이 함께 바뀌어 같은 방향으로 계속 회전합니다.';
    } else {
      const [left, right] = contact > 0 ? ['A', 'B'] : ['B', 'A'];
      explanation.textContent = `왼쪽 브러시는 ${left}, 오른쪽 브러시는 ${right}에 닿습니다. 회로가 이어져 코일에 전류가 흐릅니다.`;
    }
  };
}
