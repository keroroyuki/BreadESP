// 3D view: draws the project's parts and makes them interactive (step 4).
//
// Dragging: the part follows the pointer on the board plane (raycast via the input
// bridge), snapping to the same grid and clamping to the same bounds the 2D canvas
// uses, so a saved layout is identical whichever view moved it. Per-frame moves go
// through `movePeripheral`, whose coalescing keeps a whole drag to one undo step.
// While a part is dragged the orbit controls are switched off, so the same left
// button that rotates the scene on empty space moves a part under the pointer.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { LayoutItem } from '@breadesp/netlist';
import type { RenderSnapshot } from '@breadesp/peripherals';
import { DoubleSide } from 'three';
import { useCaptureStore } from '../../store/captureStore';
import { bridge } from '../../ipc/bridge';
import { useProjectStore } from '../../store/projectStore';
import { useSelectionStore } from '../../store/selectionStore';
import { useSimulationStore } from '../../store/simulationStore';
import { snappedPlacement } from '../Breadboard/canvasView';
import { MCU_NODE, NODE_H, NODE_W, peripheralPins } from '../Breadboard/pinLayout';
import { boardPosition } from './boardSpace';
import { canvas3DInput } from './interaction/inputBridge';
import { partModelFor } from './modelRegistry';
import { MODEL_VISUALS, modelKeyFor } from './modelCatalog';
import { McuModel } from './models/McuModel';
import { useScreenTexture } from './wiring/useScreenTexture';

/** Kinds whose body has a framebuffer pane (their snapshots are 'pixels'). */
const SCREEN_KINDS: ReadonlySet<string> = new Set(['ssd1306', 'st7789']);

const clamp01 = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/**
 * 0..1 drive level from the latest snapshot: level = brightness, tone = duty while
 * sounding, audio = activity while PCM flows.
 */
function driveLevel(snap: RenderSnapshot | undefined): number {
  if (snap === undefined) return 0;
  if (snap.type === 'level') return clamp01((snap.payload as { level: number }).level);
  if (snap.type === 'tone') {
    const tone = snap.payload as { freqHz: number; duty: number };
    return tone.freqHz > 0 && tone.duty > 0 ? clamp01(tone.duty) : 0;
  }
  if (snap.type === 'audio') {
    const audio = snap.payload as { samples: number[] };
    return Array.isArray(audio.samples) && audio.samples.length > 0 ? 0.85 : 0;
  }
  return 0;
}

/** The subset of OrbitControls this file touches. */
interface OrbitLike {
  enabled: boolean;
}

function PartBody({ item }: { item: LayoutItem }) {
  const Model = partModelFor(item.kind);
  const snap = useSimulationStore((s) => s.snapshots[item.instanceId]);
  const captured = useCaptureStore((s) => s.capturing[item.instanceId] === true);
  const startCapture = useCaptureStore((s) => s.startCapture);
  const stopCapture = useCaptureStore((s) => s.stopCapture);
  const selected = useSelectionStore((s) => s.instanceId === item.instanceId);
  const selectInstance = useSelectionStore((s) => s.selectInstance);
  const movePeripheral = useProjectStore((s) => s.movePeripheral);
  const controls = useThree((s) => s.controls) as unknown as OrbitLike | null;
  const [pressed, setPressed] = useState(false);
  const [angle, setAngle] = useState(0);
  const pressedRef = useRef(false);
  const releaseTimer = useRef<number | null>(null);

  const isScreen = SCREEN_KINDS.has(item.kind);
  const screen = useScreenTexture(item.instanceId, isScreen);
  const pinDescriptors = peripheralPins(item.kind);
  const pins = pinDescriptors.length;
  const inputPin = pinDescriptors.find((pin) => pin.role === 'gpio-in')?.id;
  const visual = MODEL_VISUALS[modelKeyFor(item.kind)];
  // The mic's acoustic port doubles as its LIVE lamp.
  const level = item.kind === 'mic' && captured ? 1 : driveLevel(snap);

  /** Pointer-to-part offset in layout coordinates, fixed for the whole gesture. */
  const dragOffset = useRef<{ x: number; z: number } | null>(null);
  const detach = useRef<(() => void) | null>(null);

  const drive = (level: 0 | 1): void => {
    if (inputPin === undefined) return;
    void bridge.per.driveInput({ instanceId: item.instanceId, pin: inputPin, level }).catch(() => {});
  };

  const releaseButton = (): void => {
    if (releaseTimer.current !== null) window.clearTimeout(releaseTimer.current);
    releaseTimer.current = null;
    if (!pressedRef.current) return;
    pressedRef.current = false;
    setPressed(false);
    drive(0);
  };

  const pulseButton = (): void => {
    if (inputPin === undefined) return;
    if (releaseTimer.current !== null) window.clearTimeout(releaseTimer.current);
    pressedRef.current = true;
    setPressed(true);
    drive(1);
    releaseTimer.current = window.setTimeout(releaseButton, 180);
  };

  /** Input parts stay operable in 3D without giving up drag-to-move. */
  const onClick = (e: ThreeEvent<MouseEvent>): void => {
    e.stopPropagation();
    // A drag is a move, not a press/detent. R3F reports pointer travel here.
    if (e.delta > 3) return;
    if (item.kind === 'button') pulseButton();
    if (item.kind === 'knob') {
      const delta = e.nativeEvent.shiftKey ? -1 : 1;
      void bridge.per.rotateKnob({ instanceId: item.instanceId, delta }).catch(() => {});
      setAngle((current) => current - delta * (Math.PI / 12));
    }
  };

  const onDoubleClick = (e: ThreeEvent<MouseEvent>): void => {
    e.stopPropagation();
    if (item.kind !== 'mic') return;
    if (captured) stopCapture(item.instanceId);
    else void startCapture(item.instanceId);
  };

  const endDrag = useCallback((): void => {
    dragOffset.current = null;
    if (controls !== null) controls.enabled = true;
    document.body.style.cursor = '';
    detach.current?.();
    detach.current = null;
  }, [controls]);

  // A part can disappear mid-drag (mode switch, delete, undo): release the window
  // listeners so a stale handler cannot keep moving an instance that is gone.
  useEffect(() => () => {
    detach.current?.();
    if (releaseTimer.current !== null) window.clearTimeout(releaseTimer.current);
    if (pressedRef.current && inputPin !== undefined) {
      void bridge.per.driveInput({ instanceId: item.instanceId, pin: inputPin, level: 0 }).catch(() => {});
    }
  }, [inputPin, item.instanceId]);

  const onPointerDown = (e: ThreeEvent<PointerEvent>): void => {
    if (e.nativeEvent.button !== 0) return;
    e.stopPropagation();
    selectInstance(item.instanceId);
    const start = canvas3DInput()?.screenToBoard(e.nativeEvent.clientX, e.nativeEvent.clientY);
    if (start === null || start === undefined) return;
    dragOffset.current = { x: start.x - item.x, z: start.z - item.y };
    if (controls !== null) controls.enabled = false;
    document.body.style.cursor = 'grabbing';

    const onMove = (ev: PointerEvent): void => {
      const offset = dragOffset.current;
      if (offset === null) return;
      const point = canvas3DInput()?.screenToBoard(ev.clientX, ev.clientY);
      if (point === null || point === undefined) return;
      const snapped = snappedPlacement(point.x - offset.x, point.z - offset.z, NODE_W, NODE_H);
      movePeripheral(item.instanceId, snapped.x, snapped.y);
    };
    const onUp = (): void => endDrag();

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    detach.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  };

  return (
    <group
      position={boardPosition(item.x + NODE_W / 2, item.y + NODE_H / 2)}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (dragOffset.current === null) document.body.style.cursor = 'grab';
      }}
      onPointerOut={() => {
        if (dragOffset.current === null) document.body.style.cursor = '';
      }}
    >
      {/* Selection halo follows the real model footprint instead of a fixed
          circle, so a scope and an LED receive equally precise feedback. */}
      {selected && (() => {
        const halfW = visual.footprint[0] / 2;
        const halfD = visual.footprint[1] / 2;
        return (
          <group position={[0, 0.45, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[visual.footprint[0] + 10, visual.footprint[1] + 10]} />
              <meshBasicMaterial
                color="#4f46e5"
                transparent
                opacity={0.1}
                side={DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <Line
              points={[
                [-halfW - 3, 0, -halfD - 3],
                [halfW + 3, 0, -halfD - 3],
                [halfW + 3, 0, halfD + 3],
                [-halfW - 3, 0, halfD + 3],
                [-halfW - 3, 0, -halfD - 3],
              ]}
              color="#4f46e5"
              lineWidth={2.4}
            />
          </group>
        );
      })()}
      <Model
        instanceId={item.instanceId}
        pins={pins}
        level={level}
        screen={screen}
        pressed={pressed}
        angle={angle}
      />
    </group>
  );
}

export function PartsLayer() {
  const layout = useProjectStore((s) => s.layout);
  return (
    <>
      {/* The MCU node is fixed in the project model (MVP), so its board is
          positioned straight from MCU_NODE and is not draggable. */}
      <group position={[MCU_NODE.x + MCU_NODE.w / 2, 0, MCU_NODE.y + MCU_NODE.h / 2]}>
        <McuModel />
      </group>
      {layout.map((item) => (
        <PartBody key={item.instanceId} item={item} />
      ))}
    </>
  );
}
