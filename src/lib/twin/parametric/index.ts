/**
 * 파라메트릭 에셋 레지스트리 — single source of truth.
 *
 * 이 배열이 곧 카탈로그다. `50-seed-parametric_assets.sql` 은 여기서 생성되고
 * (`seed.ts`), 드리프트는 `seed.test.ts` 가 잡는다. 새 빌더는 파일 하나를 만들고
 * 아래 목록에 한 줄 더하면 카탈로그·에셋 브라우저·속성 패널이 자동 반영된다.
 *
 * **`id` 는 배포 후 절대 바꾸지 않는다.** 씬 문서가 이 값으로 노드를 가리키므로,
 * 바꾸는 순간 이미 배치된 설비가 전부 "없는 빌더"가 된다.
 */
import type {
  MeshData,
  ParametricBuilder,
  ParamValues,
} from '@/lib/twin/parametric/types';

import agvCart from '@/lib/twin/parametric/builders/agv-cart';
import airCompressor from '@/lib/twin/parametric/builders/air-compressor';
import andonBoard from '@/lib/twin/parametric/builders/andon-board';
import asrsCrane from '@/lib/twin/parametric/builders/asrs-crane';
import barrierGate from '@/lib/twin/parametric/builders/barrier-gate';
import bollard from '@/lib/twin/parametric/builders/bollard';
import boxTruck from '@/lib/twin/parametric/builders/box-truck';
import cableChain from '@/lib/twin/parametric/builders/cable-chain';
import cableTray from '@/lib/twin/parametric/builders/cable-tray';
import cantileverRack from '@/lib/twin/parametric/builders/cantilever-rack';
import catwalkBridge from '@/lib/twin/parametric/builders/catwalk-bridge';
import cctvMast from '@/lib/twin/parametric/builders/cctv-mast';
import centrifugalPump from '@/lib/twin/parametric/builders/centrifugal-pump';
import chargingStation from '@/lib/twin/parametric/builders/charging-station';
import chute from '@/lib/twin/parametric/builders/chute';
import cncMachine from '@/lib/twin/parametric/builders/cnc-machine';
import cobotArm from '@/lib/twin/parametric/builders/cobot-arm';
import cobotKinematic from '@/lib/twin/parametric/builders/cobot-kinematic';
import controlCabinet from '@/lib/twin/parametric/builders/control-cabinet';
import controlConsole from '@/lib/twin/parametric/builders/control-console';
import conveyorBelt from '@/lib/twin/parametric/builders/conveyor-belt';
import conveyorCurve from '@/lib/twin/parametric/builders/conveyor-curve';
import conveyorIncline from '@/lib/twin/parametric/builders/conveyor-incline';
import conveyorRoller from '@/lib/twin/parametric/builders/conveyor-roller';
import coolingTower from '@/lib/twin/parametric/builders/cooling-tower';
import cratePallet from '@/lib/twin/parametric/builders/crate-pallet';
import deltaRobot from '@/lib/twin/parametric/builders/delta-robot';
import displayPanel from '@/lib/twin/parametric/builders/display-panel';
import distillationColumn from '@/lib/twin/parametric/builders/distillation-column';
import dockLeveler from '@/lib/twin/parametric/builders/dock-leveler';
import dockShelter from '@/lib/twin/parametric/builders/dock-shelter';
import drumStack from '@/lib/twin/parametric/builders/drum-stack';
import dustCollector from '@/lib/twin/parametric/builders/dust-collector';
import dustMotes from '@/lib/twin/parametric/builders/dust-motes';
import estopPedestal from '@/lib/twin/parametric/builders/estop-pedestal';
import exhaustStack from '@/lib/twin/parametric/builders/exhaust-stack';
import eyewashStation from '@/lib/twin/parametric/builders/eyewash-station';
import factoryHall from '@/lib/twin/parametric/builders/factory-hall';
import firePoint from '@/lib/twin/parametric/builders/fire-point';
import floorMarkings from '@/lib/twin/parametric/builders/floor-markings';
import floorScale from '@/lib/twin/parametric/builders/floor-scale';
import floorSlab from '@/lib/twin/parametric/builders/floor-slab';
import floorZone from '@/lib/twin/parametric/builders/floor-zone';
import forklift from '@/lib/twin/parametric/builders/forklift';
import gantryCrane from '@/lib/twin/parametric/builders/gantry-crane';
import gasCylinderRack from '@/lib/twin/parametric/builders/gas-cylinder-rack';
import gateValve from '@/lib/twin/parametric/builders/gate-valve';
import groundPlane from '@/lib/twin/parametric/builders/ground-plane';
import guardBooth from '@/lib/twin/parametric/builders/guard-booth';
import guardRail from '@/lib/twin/parametric/builders/guard-rail';
import heatExchanger from '@/lib/twin/parametric/builders/heat-exchanger';
import highBayLight from '@/lib/twin/parametric/builders/high-bay-light';
import hmiPanel from '@/lib/twin/parametric/builders/hmi-panel';
import hopper from '@/lib/twin/parametric/builders/hopper';
import horizontalDrum from '@/lib/twin/parametric/builders/horizontal-drum';
import ibcTote from '@/lib/twin/parametric/builders/ibc-tote';
import industrialOven from '@/lib/twin/parametric/builders/industrial-oven';
import injectionMolder from '@/lib/twin/parametric/builders/injection-molder';
import interiorWall from '@/lib/twin/parametric/builders/interior-wall';
import jibCrane from '@/lib/twin/parametric/builders/jib-crane';
import kiosk from '@/lib/twin/parametric/builders/kiosk';
import machineCabinet from '@/lib/twin/parametric/builders/machine-cabinet';
import mezzanine from '@/lib/twin/parametric/builders/mezzanine';
import officeContainer from '@/lib/twin/parametric/builders/office-container';
import overheadConveyor from '@/lib/twin/parametric/builders/overhead-conveyor';
import overheadCrane from '@/lib/twin/parametric/builders/overhead-crane';
import pallet from '@/lib/twin/parametric/builders/pallet';
import palletJack from '@/lib/twin/parametric/builders/pallet-jack';
import palletRack from '@/lib/twin/parametric/builders/pallet-rack';
import palletWrapper from '@/lib/twin/parametric/builders/pallet-wrapper';
import palletizerArm from '@/lib/twin/parametric/builders/palletizer-arm';
import pipeManifold from '@/lib/twin/parametric/builders/pipe-manifold';
import pipeRack from '@/lib/twin/parametric/builders/pipe-rack';
import pipeRun from '@/lib/twin/parametric/builders/pipe-run';
import pipeSpool from '@/lib/twin/parametric/builders/pipe-spool';
import pressMachine from '@/lib/twin/parametric/builders/press-machine';
import roadSegment from '@/lib/twin/parametric/builders/road-segment';
import robotArm from '@/lib/twin/parametric/builders/robot-arm';
import rollerDoor from '@/lib/twin/parametric/builders/roller-door';
import roofCanopy from '@/lib/twin/parametric/builders/roof-canopy';
import safetyFence from '@/lib/twin/parametric/builders/safety-fence';
import scaraArm from '@/lib/twin/parametric/builders/scara-arm';
import sceneCamera from '@/lib/twin/parametric/builders/scene-camera';
import scissorLift from '@/lib/twin/parametric/builders/scissor-lift';
import scrapBin from '@/lib/twin/parametric/builders/scrap-bin';
import sensorPost from '@/lib/twin/parametric/builders/sensor-post';
import shelfUnit from '@/lib/twin/parametric/builders/shelf-unit';
import shippingContainer from '@/lib/twin/parametric/builders/shipping-container';
import skyDome from '@/lib/twin/parametric/builders/sky-dome';
import skylineBackdrop from '@/lib/twin/parametric/builders/skyline-backdrop';
import stairFlight from '@/lib/twin/parametric/builders/stair-flight';
import storageTank from '@/lib/twin/parametric/builders/storage-tank';
import structuralColumn from '@/lib/twin/parametric/builders/structural-column';
import supervisor from '@/lib/twin/parametric/builders/supervisor';
import switchgearRow from '@/lib/twin/parametric/builders/switchgear-row';
import technician from '@/lib/twin/parametric/builders/technician';
import toolCart from '@/lib/twin/parametric/builders/tool-cart';
import transformer from '@/lib/twin/parametric/builders/transformer';
import treeline from '@/lib/twin/parametric/builders/treeline';
import turningRoller from '@/lib/twin/parametric/builders/turning-roller';
import turntable from '@/lib/twin/parametric/builders/turntable';
import verticalLadder from '@/lib/twin/parametric/builders/vertical-ladder';
import videoWall from '@/lib/twin/parametric/builders/video-wall';
import visitor from '@/lib/twin/parametric/builders/visitor';
import wallPanel from '@/lib/twin/parametric/builders/wall-panel';
import weighbridge from '@/lib/twin/parametric/builders/weighbridge';
import weldPowerSource from '@/lib/twin/parametric/builders/weld-power-source';
import weldingColumnBoom from '@/lib/twin/parametric/builders/welding-column-boom';
import weldingGantry from '@/lib/twin/parametric/builders/welding-gantry';
import weldingPositioner from '@/lib/twin/parametric/builders/welding-positioner';
import wirePailPack from '@/lib/twin/parametric/builders/wire-pail-pack';
import workbench from '@/lib/twin/parametric/builders/workbench';
import worker from '@/lib/twin/parametric/builders/worker';

/** 표시 순서가 있는 전체 빌더. 분류별로 묶어 두면 브라우저 트리가 그대로 읽힌다. */
export const PARAMETRIC_BUILDERS: readonly ParametricBuilder[] = [
  // conveyor
  conveyorBelt,
  conveyorCurve,
  conveyorRoller,
  conveyorIncline,
  overheadConveyor,
  turntable,
  chute,
  // storage
  palletRack,
  shelfUnit,
  storageTank,
  cratePallet,
  pallet,
  shippingContainer,
  ibcTote,
  drumStack,
  gasCylinderRack,
  cantileverRack,
  hopper,
  wirePailPack,
  horizontalDrum,
  distillationColumn,
  // machine
  machineCabinet,
  pressMachine,
  scissorLift,
  cncMachine,
  injectionMolder,
  industrialOven,
  palletWrapper,
  dustCollector,
  airCompressor,
  coolingTower,
  transformer,
  switchgearRow,
  weldingColumnBoom,
  weldingPositioner,
  turningRoller,
  weldPowerSource,
  controlCabinet,
  centrifugalPump,
  heatExchanger,
  // robot
  robotArm,
  cobotArm,
  cobotKinematic,
  scaraArm,
  palletizerArm,
  deltaRobot,
  weldingGantry,
  // vehicle
  agvCart,
  forklift,
  palletJack,
  boxTruck,
  gantryCrane,
  overheadCrane,
  jibCrane,
  asrsCrane,
  // infrastructure
  factoryHall,
  floorMarkings,
  treeline,
  roadSegment,
  roofCanopy,
  highBayLight,
  wallPanel,
  interiorWall,
  floorSlab,
  structuralColumn,
  floorZone,
  safetyFence,
  guardRail,
  chargingStation,
  dockLeveler,
  rollerDoor,
  dockShelter,
  officeContainer,
  guardBooth,
  catwalkBridge,
  verticalLadder,
  exhaustStack,
  weighbridge,
  barrierGate,
  bollard,
  pipeRun,
  pipeRack,
  pipeManifold,
  gateValve,
  cableTray,
  cableChain,
  stairFlight,
  mezzanine,
  // sensor / prop
  sensorPost,
  cctvMast,
  sceneCamera,
  andonBoard,
  controlConsole,
  estopPedestal,
  workbench,
  firePoint,
  eyewashStation,
  toolCart,
  scrapBin,
  floorScale,
  pipeSpool,
  // prop — display (거는 그림은 screen_image 바인딩이 정한다)
  displayPanel,
  videoWall,
  kiosk,
  hmiPanel,
  // person
  worker,
  supervisor,
  technician,
  visitor,
  // environment — 설비가 아니라 씬 전체에 거는 배경이다. 브라우저에서는 맨 앞에
  // 오지만(빈 씬에서 가장 먼저 놓는 것), 레지스트리 순서는 분류 묶음 그대로 둔다.
  skyDome,
  groundPlane,
  skylineBackdrop,
  dustMotes,
];

const BY_ID: Record<string, ParametricBuilder> = Object.fromEntries(
  PARAMETRIC_BUILDERS.map(builder => [builder.id, builder])
);

export function getParametricBuilder(id: string): ParametricBuilder | undefined {
  return BY_ID[id];
}

/** 빌더의 기본 파라미터. 새 노드를 놓을 때의 시작값이다. */
export function defaultParams(builder: ParametricBuilder): ParamValues {
  const out: ParamValues = {};
  for (const [key, def] of Object.entries(builder.params)) {
    out[key] = def.default;
  }
  return out;
}

/**
 * 저장된 값을 빌더가 받을 수 있는 모양으로 정리한다.
 *
 * 범위 밖 값을 잘라 내는 것이 핵심이다. 문서는 손으로 편집되거나 옛 버전에서
 * 넘어오는데, 길이 10000 짜리 컨베이어가 들어오면 정점 수가 폭발해 탭이 굳는다 —
 * 그 자리에서 실패하는 대신 상한으로 잘라 화면은 계속 서게 둔다.
 */
export function resolveParams(
  builder: ParametricBuilder,
  values: ParamValues | undefined
): ParamValues {
  // 이관은 clamp·미정의 키 제거보다 먼저다 — 옛 키를 새 키로 옮긴 결과도
  // 아래의 범위 검사를 그대로 통과해야 하기 때문이다. 값이 아예 없으면(새 노드)
  // 이관할 것도 없다.
  const source =
    values && builder.migrateParams ? builder.migrateParams(values) : values;
  const out: ParamValues = {};
  for (const [key, def] of Object.entries(builder.params)) {
    const raw = source?.[key];
    switch (def.kind) {
      case 'number':
      case 'integer': {
        const fallback = def.default;
        const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
        const clamped = Math.min(def.max, Math.max(def.min, n));
        out[key] = def.kind === 'integer' ? Math.round(clamped) : clamped;
        break;
      }
      case 'boolean':
        out[key] = typeof raw === 'boolean' ? raw : def.default;
        break;
      case 'enum':
        out[key] =
          typeof raw === 'string' && def.options.includes(raw) ? raw : def.default;
        break;
    }
  }
  return out;
}

/** 빌더 id 와 값으로 메시를 만든다. 모르는 빌더면 null — 화면은 자리 표시로 대체한다. */
export function buildParametric(
  builderId: string,
  values: ParamValues | undefined
): MeshData | null {
  const builder = BY_ID[builderId];
  if (!builder) {
    return null;
  }
  return builder.build(resolveParams(builder, values));
}

export type {MeshData, ParametricBuilder, ParamValues};
