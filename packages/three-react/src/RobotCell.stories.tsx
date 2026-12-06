import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  type FrameTreeRuntime,
  GIZMO_LAYER,
  type MeshLoader,
  type RemapTable,
  TargetBoard as TargetBoardObject,
  imageBorderPixels,
} from "@vitavision/three";
import { useMemo, useState } from "react";
import { expect, waitFor } from "storybook/test";
import { BoxGeometry, Color, type LineLoop, Mesh, MeshBasicMaterial, MeshStandardMaterial, type SphereGeometry } from "three";

import { AtFrame, FrameTree, type PlayheadSource } from "./FrameTree";
import { CameraFrustum, FrameAxes, LaserFan, LightGizmo, TargetBoard } from "./gizmos";
import { Robot } from "./Robot";
import { SceneColorsProvider } from "./colors";
import { SceneCanvas } from "./SceneCanvas";
import { SensorImage } from "./SensorImage";

/** A 160 × 128 sensor with the frustum's 60° field of view; identity remap (no distortion). */
const SENSOR = { width: 160, height: 128, focalPx: 80 / Math.tan(Math.PI / 6) };
function identityLut(): RemapTable {
  const data = new Float32Array(2 * SENSOR.width * SENSOR.height);
  for (let j = 0; j < SENSOR.height; j++) {
    for (let i = 0; i < SENSOR.width; i++) data.set([i, j], 2 * (j * SENSOR.width + i));
  }
  return { width: SENSOR.width, height: SENSOR.height, data, pixelCentre: "integer" };
}

const I = { rotation: [0, 0, 0, 1], translation: [0, 0, 0] };

/** A camera orbiting a board at 0.5 m, looking down at it: 60 samples, 0.05 s apart. */
function orbitScenario() {
  const samples = Array.from({ length: 60 }, (_, k) => {
    const a = (2 * Math.PI * k) / 60;
    // Camera at radius 0.4, height 0.5, optical axis (+Z) pointing down (rotation π about X,
    // then yaw a about world Z).
    const half = a / 2;
    const cz = Math.cos(half);
    const sz = Math.sin(half);
    // q = qz(a) · qx(π) = (cz, 0, 0, sz) ⊗ (0 w, 1 x) → [x, y, z, w] = [cz, sz, 0, 0]
    const camera = { rotation: [cz, sz, 0, 0], translation: [0.4 * Math.cos(a), 0.4 * Math.sin(a), 0.5] };
    const link = { rotation: [0, 0, sz, cz], translation: [0, 0, 0.1] };
    return {
      t: k * 0.05,
      world_se3_frame: [I, I, link, camera, I, { rotation: [0, 0, 0, 1], translation: [0.2, 0, 0.6] }],
      ...(k % 20 === 0 ? { capture: { id: `c${k / 20}` } } : {}),
    };
  });
  return {
    dt: 0.05,
    frames: ["world", "arm/base", "arm/link1", "cam", "board", "lamp"],
    samples,
  };
}

/** Pinhole border rays for a 60° × 48° field of view (a test double for `backprojectPixels`). */
function borderRays(): Float64Array {
  const px = imageBorderPixels(1280, 1024, 8);
  const f = 1280 / 2 / Math.tan(Math.PI / 6);
  const rays = new Float64Array((px.length / 2) * 3);
  for (let i = 0; i < px.length / 2; i++) rays.set([(px[2 * i]! - 640) / f, (px[2 * i + 1]! - 512) / f, 1], 3 * i);
  return rays;
}

const boxLoader: MeshLoader = {
  load: (url) =>
    url.includes("missing")
      ? Promise.reject(new Error("404"))
      : Promise.resolve(new Mesh(new BoxGeometry(0.08, 0.08, 0.2), new MeshBasicMaterial())),
};

/** The runtime each rendered story built, by sample — how `play` reaches it. */
const RUNTIMES = new Map<number, FrameTreeRuntime>();

interface CellProps {
  /** Sample shown. */
  sample: number;
}

function Cell({ sample }: CellProps) {
  const baked = useMemo(() => orbitScenario(), []);
  const rays = useMemo(() => borderRays(), []);
  const lut = useMemo(() => identityLut(), []);
  const [runtime, setRuntime] = useState<FrameTreeRuntime | null>(null);
  const playhead = useMemo<PlayheadSource>(() => ({ get: () => sample }), [sample]);
  return (
    <div data-testid="cell" data-sample={sample}>
      <SceneCanvas className="h-96 w-full" eye={[1.2, -1, 0.9]} target={[0, 0, 0.2]} label="Robot cell">
        <FrameTree
          baked={baked}
          playhead={playhead}
          onRuntime={(r) => {
            RUNTIMES.set(sample, r);
            setRuntime(r);
          }}
        >
          <Robot
            id="arm"
            visuals={[
              { link: "base", mesh: "base.glb" },
              { link: "link1", mesh: "missing.glb" },
            ]}
            resolve={(p) => p}
            loader={boxLoader}
            axes={["base"]}
          />
          <AtFrame name="cam">
            <FrameAxes />
            <CameraFrustum borderRays={rays} depth={0.15} active pickPadding={1.3} onSelect={() => undefined} />
          </AtFrame>
          <AtFrame name="board">
            <TargetBoard width={0.25} height={0.175} checker={{ cols: 10, rows: 7 }} onSelect={() => undefined} />
          </AtFrame>
          <AtFrame name="lamp">
            <LightGizmo shape={{ type: "spot", cone_angle: 0.6 }} />
          </AtFrame>
          <AtFrame name="arm/link1">
            <LaserFan halfAngle={0.4} length={0.3} />
          </AtFrame>
          <AtFrame name="no/such/frame">
            <FrameAxes />
          </AtFrame>
        </FrameTree>
      </SceneCanvas>
      {runtime && <SensorImage runtime={runtime} frame="cam" canonical={SENSOR} lut={lut} playhead={playhead} label="cam image" />}
    </div>
  );
}

const meta = {
  title: "three-react/Robot cell",
  component: Cell,
  args: { sample: 0 },
  argTypes: { sample: { control: { type: "range", min: 0, max: 59, step: 1 } } },
  parameters: {
    docs: {
      description: {
        component: `A robot cell put together from the package: a \`SceneCanvas\` viewport, a \`FrameTree\` that poses a baked
scenario at the playhead, a \`Robot\`, gizmos placed with \`AtFrame\`, and a \`SensorImage\` of the camera.

- **Physical and viewer-only:** the robot and the \`TargetBoard\` are physical, so the sensor image shows them; frusta,
  laser fans, light symbols, axes, the grid and the board's outline are viewer-only. The board is printed paper and ink
  (\`color\`, \`edgeColor\`) in every theme; only its outline follows the theme (\`muted\`) and the selection (\`signal\`).
- **On-demand sensor image:** \`SensorImage\` draws when the playhead's sample, the theme or the scene changes, and not
  while it is out of view or its tab is hidden. After changing the scene outside React, call
  \`invalidateScene(runtime)\` (or the function \`useSceneInvalidate()\` returns inside a \`FrameTree\`); \`Robot\` and
  \`TargetBoard\` do it themselves.
- **When not to use:** for a 2D image with overlays, use an image stage instead; a 3D view is for geometry that needs depth.
- **Accessibility:** the sensor image is an \`img\` named by \`label\`. Selection in the 3D view is by pointer: offer the
  same choices in a list or inspector beside it.`,
      },
    },
  },
} satisfies Meta<typeof Cell>;

export default meta;
type Story = StoryObj<typeof meta>;

async function renderedRuntime(canvasElement: HTMLElement, sample: number): Promise<FrameTreeRuntime> {
  await waitFor(() => expect(canvasElement.querySelector("canvas")).not.toBeNull());
  await waitFor(() => expect(RUNTIMES.get(sample)).toBeDefined());
  return RUNTIMES.get(sample)!;
}

/** A camera orbiting a checkerboard, a robot with one missing link mesh (drawn as axes), a laser, a spot light. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const runtime = await renderedRuntime(canvasElement, args.sample);
    await expect(runtime.captures.map((c) => c.id)).toEqual(["c0", "c1", "c2"]);
    await waitFor(() => expect(runtime.current).toBe(0));
    // The robot's box mesh is attached to its base frame.
    await waitFor(() => expect(runtime.frame("arm/base")!.children.length).toBeGreaterThan(0));
    // The camera's sensor image renders at the LUT's size.
    const image = canvasElement.querySelector<HTMLCanvasElement>('canvas[aria-label="cam image"]');
    await expect(image?.width).toBe(160);
    await expect(image?.height).toBe(128);
    // pickPadding 1.3: the pickable sphere at the optical centre is 0.3 × depth.
    const apex = runtime.frame("cam")!.getObjectByName("hitbox-apex") as Mesh<SphereGeometry>;
    await expect(apex.geometry.parameters.radius).toBeCloseTo(0.3 * 0.15, 9);
    // The board is white paper in either theme; its outline is a viewer-only gizmo.
    const board = runtime.frame("board")!.children.find((c) => c instanceof TargetBoardObject)!;
    const [paper, , outline] = board.children as [Mesh, Mesh, LineLoop];
    await expect((paper.material as MeshBasicMaterial).color.equals(new Color(0xf2f2f2))).toBe(true);
    await expect(outline.layers.isEnabled(GIZMO_LAYER) && !outline.layers.isEnabled(0)).toBe(true);
  },
};

/** The playhead is read every rendered frame: the runtime follows it without a React update. */
export const Playhead: Story = {
  args: { sample: 30 },
  play: async ({ canvasElement, args }) => {
    const runtime = await renderedRuntime(canvasElement, args.sample);
    await waitFor(() => expect(runtime.current).toBe(30));
    const pose = runtime.pose("cam")!;
    // Half an orbit: the camera is on the −X side.
    await expect(pose.translation[0]).toBeCloseTo(-0.4, 6);
  },
};

/**
 * A camera-frame (CV, +Y down) scene with an app palette instead of the tokens: `SceneCanvas`
 * with `up = −Y`, a `SceneColorsProvider`, an emphasised laser fan, and a selected board printed
 * in its own colours (`color`, `edgeColor`) with its outline in the palette's accent.
 */
export const CameraFrame: StoryObj = {
  render: () => (
    <SceneColorsProvider colors={{ signal: "orange", defect: "crimson" }}>
      <SceneCanvas
        className="h-96 w-full"
        eye={[0.4, -0.6, -0.6]}
        target={[0, 0, 0.5]}
        up={[0, -1, 0]}
        fov={40}
        clip={[0.001, 10]}
        label="Camera frame"
      >
        <group position={[0, 0, 0.5]}>
          <TargetBoard width={0.25} height={0.175} checker={{ cols: 10, rows: 7 }} color="ivory" edgeColor="midnightblue" active />
        </group>
        <LaserFan halfAngle={0.4} length={0.6} active />
      </SceneCanvas>
    </SceneColorsProvider>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector("canvas")).not.toBeNull());
  },
};

/** Link meshes that carry their own material, as a glTF file's would: brushed metal. */
const metalLoader: MeshLoader = {
  load: () =>
    Promise.resolve(
      new Mesh(
        // Standing on its link frame rather than centred on it.
        new BoxGeometry(0.08, 0.08, 0.2).translate(0, 0, 0.1),
        new MeshStandardMaterial({ color: "#b8bcc2", metalness: 0.9, roughness: 0.35 }),
      ),
    ),
};

/** Colours `decorate` gives each link. */
const LINK_COLORS: Record<string, string> = { base: "#3a3f47", link1: "#e8762b" };

/** The runtime the lit story built — how its `play` reaches it. */
let litRuntime: FrameTreeRuntime | undefined;

function LitCell() {
  const baked = useMemo(() => orbitScenario(), []);
  const playhead = useMemo<PlayheadSource>(() => ({ get: () => 5 }), []);
  return (
    <SceneCanvas
      className="h-96 w-full"
      eye={[0.9, -0.8, 0.6]}
      target={[0.1, 0.05, 0.1]}
      grid={0}
      label="Lit robot cell"
      lighting="none"
      shadows="soft"
      environment="room"
      environmentIntensity={0.5}
      toneMapping="neutral"
      exposure={0.9}
    >
      <hemisphereLight args={["#ffffff", "#6b7079", 0.4]} />
      <directionalLight
        position={[-0.3, 1.1, 1.3]}
        intensity={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={6}
        shadow-blurSamples={12}
        shadow-camera-left={-1}
        shadow-camera-right={1}
        shadow-camera-top={1}
        shadow-camera-bottom={-1}
      />
      <mesh receiveShadow>
        <planeGeometry args={[2, 2]} />
        <meshStandardMaterial color="#a4a8ae" roughness={0.9} />
      </mesh>
      <FrameTree baked={baked} playhead={playhead} onRuntime={(r) => (litRuntime = r)}>
        <Robot
          id="arm"
          visuals={[
            { link: "base", mesh: "base.glb" },
            { link: "link1", mesh: "link1.glb" },
          ]}
          resolve={(p) => p}
          loader={metalLoader}
          materials="source"
          castShadow
          receiveShadow
          decorate={(link, object) => {
            if (object instanceof Mesh) (object.material as MeshStandardMaterial).color.set(LINK_COLORS[link] ?? "gray");
          }}
        />
      </FrameTree>
      <group position={[0.3, 0.25, 0.001]}>
        <TargetBoard width={0.25} height={0.175} checker={{ cols: 10, rows: 7 }} />
      </group>
    </SceneCanvas>
  );
}

/**
 * A lit cell: the robot keeps its own materials (`materials="source"`, recoloured per link by
 * `decorate`), casts soft shadows on the floor (`shadows="soft"`, `castShadow`, `receiveShadow`),
 * and reflects a studio room (`environment="room"`) under neutral tone mapping. The scene brings
 * its own lights (`lighting="none"`).
 */
export const Lit: StoryObj = {
  render: () => <LitCell />,
  // Soft shadows and the room environment are slow on a CI runner's software GPU.
  parameters: { testTimeout: 90_000 },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector("canvas")).not.toBeNull());
    await waitFor(() => expect(litRuntime?.frame("arm/link1")?.children.length).toBeGreaterThan(0));
    const link = litRuntime!.frame("arm/link1")!.children[0] as Mesh;
    await waitFor(() => expect(link.castShadow && link.receiveShadow).toBe(true));
    const material = link.material as MeshStandardMaterial;
    await expect(material.metalness).toBe(0.9);
    await expect(material.color.equals(new Color(LINK_COLORS.link1))).toBe(true);
  },
};
