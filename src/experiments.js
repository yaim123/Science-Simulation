import { defaultCompassSettings } from './compasses.js';

export const experiments = {
  straight: {
    tab: '직선 도선', icon: 'line', title: '직선 도선이 만드는 자기장',
    description: '도선 주위에 나침반을 놓고, 파란 자기장 화살표와 자침의 방향을 비교해 보세요.',
    concept: '오른손 엄지를 전류 방향으로 향하게 하면, 나머지 손가락을 감는 방향이 도선 주위의 자기장 방향입니다.',
    note: '전원이 꺼지면 나침반은 약한 배경 자기장의 방향으로 돌아갑니다. 전원이 켜지면 도선의 자기장이 지배적이라고 가정합니다.',
    overlays: ['current', 'field', 'compass'],
    camera: { target: [0, 0, 0], direction: [0.74, 1.13, 1.48], span: 5.65 },
  },
  loop: {
    tab: '원형 도선', icon: 'loop', title: '원형 도선이 만드는 자기장',
    description: '직선 연결부에서 고리로 이어지는 전류를 따라가며, 고리 중심에 놓인 나침반을 살펴보세요.',
    concept: '고리 한쪽 면에서 전류가 반시계 방향으로 보이면 자기장은 나를 향합니다. 전류가 시계 방향으로 보이면 자기장은 반대쪽을 향합니다.',
    note: '고리 중심 근처의 자기장만 나타냅니다. 연결 도선의 자기장은 생략했고 전원이 꺼지면 자침은 약한 배경 자기장 방향으로 돌아갑니다.',
    overlays: ['current', 'field', 'compass'],
    camera: { target: [0, -0.09, 0], direction: [0.32, 0.51, 1.72], span: 5.24 },
  },
  force: {
    tab: '자기장 속 도선', icon: 'magnet', title: '자기장 속 도선이 받는 힘',
    description: '말굽자석 사이에서 힘을 받은 가로 도선이 어느 쪽으로 살짝 들리는지 살펴보세요.',
    concept: '도선이 받는 힘은 전류와 자기장 모두에 수직입니다. 전류나 자석의 극 중 하나를 뒤집으면 힘이 반대로 향하고, 둘 다 뒤집으면 힘의 방향이 유지됩니다.',
    note: '위쪽에 매달린 도선은 힘을 받은 쪽으로 살짝 들립니다. 전원을 끄면 중력 때문에 처음 위치로 돌아옵니다.',
    overlays: ['current', 'field', 'force'],
    camera: { target: [-0.12, 0.43, -0.28], direction: [-1.15, 0.12, 1.58], span: 5.85 },
  },
  motor: {
    tab: '전동기', icon: 'motor', title: '전동기의 회전 원리',
    description: '코일의 양쪽이 받는 힘과 반 바퀴마다 전류 방향을 바꾸는 정류자의 역할을 관찰해 보세요.',
    concept: '코일 양쪽에 반대 방향의 힘이 작용해 코일이 회전합니다. 정류자는 반 바퀴마다 전류를 뒤집어 코일이 같은 방향으로 계속 돌도록 합니다.',
    note: '정류 기능을 끄면 전류 방향을 고정한 비교 모델이 됩니다. 정류 기능이 켜져 있을 때 절연 틈을 지나는 코일은 잠시 전류 없이 관성으로 움직입니다.',
    overlays: ['current', 'field', 'force'],
    camera: { target: [0, -0.24, 0.30], direction: [0.64, 0.93, 1.72], span: 6.1 },
  },
};

export const overlayLabels = {
  current: '전류', field: '자기장', force: '힘', compass: '나침반',
};

export function defaultSettings() {
  return {
    power: true, polarity: 1, magnet: 1, commutation: true, playing: true, speed: 1,
    current: true, field: true, force: true, compass: true,
    ...defaultCompassSettings(),
  };
}
