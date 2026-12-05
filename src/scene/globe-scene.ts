/**
 * The picture: the Earth, every object as a point, the trails, the horizon
 * ring and the observer's mark, drawn with WebGL.
 *
 * All objects are one draw call. Their arrays are allocated once, when the
 * number of objects is known, and from then on each answer of the orbit
 * worker is copied into them; no buffer is rebuilt while the page runs.
 *
 * This file is the only one that uses the drawing library. What the camera
 * shows is decided outside it, as a `CameraPose`; what the numbers mean is
 * decided outside it too. It draws what it is given.
 */
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DynamicDrawUsage,
  Line,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  PerspectiveCamera,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { OBJECT_CLASSES, type Observer, type Vector3 as Ecef } from '../core/types.ts';
import { STORY_GROUP } from '../core/story-words.ts';
import { CLASS_CODE_BEFORE_KNOWN, packStates, type TrailBuffers } from './attributes.ts';
import { sceneFromGeodetic, type CameraPose, type Triple } from './camera-pose.ts';
import { emptyPointLook, pointLookAt } from './dashboard-look.ts';
import { hiddenByEarth } from './projection.ts';
import {
  ABOVE_POINT,
  ATMOSPHERE,
  CAMERA_FAR,
  CAMERA_NEAR,
  DRAW_ORDER,
  EARTH,
  HORIZON_RING,
  JUNK_POINTS,
  OBSERVER_MARKER,
  POINT_GLOW,
  REST_POINT_BY_CLASS,
  SCENE_UNIT_KM,
  SPACE_COLOUR,
  TRAILS,
  WHOSE_POINTS,
  YEAR_DIAL_POINTS,
  ASK_ANSWER,
  ASK_REST_POINT,
  YEAR_LIT_POINT,
  type PointStyle,
} from './constants.ts';
import {
  ATMOSPHERE_FRAGMENT,
  ATMOSPHERE_VERTEX,
  EARTH_FRAGMENT,
  EARTH_VERTEX,
  MARKER_FRAGMENT,
  MARKER_VERTEX,
  POINT_FRAGMENT,
  POINT_VERTEX,
  TRAIL_FRAGMENT,
  TRAIL_VERTEX,
} from './shaders.ts';

/** The part of a worker's `frame` answer the picture draws. */
export interface DrawnFrame {
  readonly timeMs: number;
  readonly positionsEcefKm: Float32Array;
  readonly velocitiesEcefKmS: Float32Array;
  readonly placed: Uint8Array;
  readonly above: Uint8Array;
}

/** The parts of the picture that fade as the page scrolls; each from 0 to 1 of its own strength. */
export interface SceneLook {
  /** The horizon ring. */
  readonly ring: number;
  /** The trails. */
  readonly trails: number;
  /** The air at the Earth's edge, as an intensity (see `ATMOSPHERE`). */
  readonly atmosphereIntensity: number;
  /** From the first screen's colours (0) to colour by group (1): whose the objects are. */
  readonly whose: number;
  /** From there (0) to the year dial (1): a point is lit once the dial has reached its launch year. */
  readonly history: number;
  /** The dial's year, as a real number. */
  readonly dialYear: number;
  /** Whether a point comes up gradually as the dial passes its year, or at once. */
  readonly yearFade: boolean;
  /** How much a point just lit stands out, 0 to 1. */
  readonly fresh: number;
  /** From the dial's one tone (0) to junk in green and the rest receded (1). */
  readonly junk: number;
  /** Every point's strength multiplied by this: 1 at rest, less while one object is picked. */
  readonly dim: number;
  /** From the first screen's dust, ring and trails (0) to the dashboard's quieter ones (1). */
  readonly dashboard: number;
  /** From all of the above (0) to the look of "Ask the catalogue" (1): dust, and an answer's objects lit. */
  readonly ask: number;
  /** There, the dust's opacity multiplied by this: 1 with no answer, less under one. */
  readonly emphasisDim: number;
  /** There, how much larger an answer's points are as they arrive, 1 falling to 0. */
  readonly emphasisPulse: number;
}

/** The picture, as the page drives it. */
export interface GlobeScene {
  readonly canvas: HTMLCanvasElement;
  /** Allocates the per-object arrays. Called once, when the worker has said how many objects there are. */
  setObjectCount(count: number): void;
  /** What each object is: one class code per object. May arrive after the first frame. */
  setClasses(classCodes: Uint8Array): void;
  /**
   * What the story's colours need of each object: its group (a value of
   * `STORY_GROUP`), its launch year, and 1 where it is junk. Copied into
   * arrays allocated by `setObjectCount`; which of them shows is `setLook`'s.
   */
  setStoryAttributes(groups: Uint8Array, launchYears: Uint16Array, junk: Uint8Array): void;
  /** Where every object is, from the worker. Copies into the arrays allocated by `setObjectCount`. */
  setFrame(frame: DrawnFrame): void;
  /** The trails as packed by `packTrails`: `ends` line ends, valid at `headTimeMs`. */
  setTrails(buffers: TrailBuffers, ends: number, headTimeMs: number): void;
  /** The observer's mark, and the ring `ringAngleDeg` degrees of arc round it. */
  setObserver(observer: Observer, ringAngleDeg: number): void;
  /** The two pictures of the Earth. May be called again with larger ones. */
  setEarthImages(day: TexImageSource, night: TexImageSource): void;
  /** The direction of the Sun, Earth-fixed: sets the line between day and night. */
  setSun(direction: Ecef): void;
  setLook(look: SceneLook): void;
  /**
   * The objects an answer is about, by index, drawn in `colour` at `sizePx`
   * where the look's `ask` shows them; null for none. One unsigned byte per
   * object, 1 for the objects named.
   */
  setEmphasis(indices: Iterable<number> | null, style: PointStyle): void;
  /** The size of the picture in CSS pixels and the canvas pixels drawn for each. */
  resize(width: number, height: number, pixelRatio: number): void;
  /** Draws one picture: the camera at `pose`, the objects moved on to `nowMs`. */
  render(pose: CameraPose, nowMs: number): void;
  /** Frees the WebGL context. */
  dispose(): void;
}

const colour = new Color();
const rgba = (css: string, alpha: number): Vector4 => {
  colour.set(css);
  return new Vector4(colour.r, colour.g, colour.b, alpha);
};

const styleColour = (style: PointStyle): Vector4 => rgba(style.colour, style.opacity);

/** The points of a circle `angleDeg` of arc round a place, at `radius` Earth radii from the centre. */
function ringPositions(observer: Observer, angleDeg: number, radius: number): Float32Array {
  const centre = new Vector3(
    ...sceneFromGeodetic(observer.latitudeDeg, observer.longitudeDeg, 0),
  ).normalize();
  const east = new Vector3().crossVectors(new Vector3(0, 1, 0), centre).normalize();
  const north = new Vector3().crossVectors(centre, east).normalize();
  const cos = Math.cos((angleDeg * Math.PI) / 180);
  const sin = Math.sin((angleDeg * Math.PI) / 180);
  const out = new Float32Array((HORIZON_RING.segments + 1) * 3);
  for (let i = 0; i <= HORIZON_RING.segments; i++) {
    const t = (i / HORIZON_RING.segments) * Math.PI * 2;
    const ct = Math.cos(t);
    const st = Math.sin(t);
    out[i * 3] = (centre.x * cos + (east.x * ct + north.x * st) * sin) * radius;
    out[i * 3 + 1] = (centre.y * cos + (east.y * ct + north.y * st) * sin) * radius;
    out[i * 3 + 2] = (centre.z * cos + (east.z * ct + north.z * st) * sin) * radius;
  }
  return out;
}

/**
 * Builds the picture on a canvas. Throws when the browser gives no WebGL
 * context; the page then keeps its words and says the picture cannot be
 * drawn here.
 */
export function createGlobeScene(canvas: HTMLCanvasElement): GlobeScene {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(new Color(SPACE_COLOUR), 1);
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, CAMERA_NEAR, CAMERA_FAR);
  let width = 1;
  let height = 1;
  let pixelRatio = 1;

  // ---- the Earth
  const placeholder = new DataTexture(new Uint8Array([...EARTH.placeholderRgb, 255]), 1, 1);
  placeholder.colorSpace = SRGBColorSpace;
  placeholder.needsUpdate = true;
  const earthUniforms = {
    uDay: { value: placeholder as Texture },
    uNight: { value: placeholder as Texture },
    uSun: { value: new Vector3(1, 0, 0) },
    uDayBrightness: { value: EARTH.dayBrightness },
    uNightBrightness: { value: EARTH.nightBrightness },
    uSaturation: { value: EARTH.saturation },
    uLimb: { value: EARTH.limbDarkening },
    uLimbPower: { value: EARTH.limbPower },
    uDuskFrom: { value: EARTH.duskFrom },
    uDuskTo: { value: EARTH.duskTo },
  };
  const earth = new Mesh(
    new SphereGeometry(1, EARTH.segmentsAround, EARTH.segmentsDown),
    new ShaderMaterial({
      uniforms: earthUniforms,
      vertexShader: EARTH_VERTEX,
      fragmentShader: EARTH_FRAGMENT,
    }),
  );
  earth.renderOrder = DRAW_ORDER.earth;
  scene.add(earth);
  const earthTextures: Texture[] = [];

  // ---- the air
  const atmosphereUniforms = {
    uColour: { value: new Color(ATMOSPHERE.colour) },
    uIntensity: { value: ATMOSPHERE.intensityWindow as number },
    uPower: { value: ATMOSPHERE.power },
    uEdge: { value: Math.sqrt(1 - 1 / (ATMOSPHERE.scale * ATMOSPHERE.scale)) },
  };
  const atmosphere = new Mesh(
    new SphereGeometry(1, 96, 48),
    new ShaderMaterial({
      uniforms: atmosphereUniforms,
      vertexShader: ATMOSPHERE_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      side: BackSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  atmosphere.scale.setScalar(ATMOSPHERE.scale);
  atmosphere.renderOrder = DRAW_ORDER.atmosphere;
  scene.add(atmosphere);

  // ---- the objects: one draw call
  /** The dust, ring and trail values now in use: the first screen's until the page says otherwise. */
  const pointLook = pointLookAt(0, emptyPointLook());
  let pointLookShare = 0;
  const pointUniforms = {
    uDt: { value: 0 },
    uScale: { value: 1 / SCENE_UNIT_KM },
    uPixelRatio: { value: 1 },
    uGlow: { value: POINT_GLOW },
    uRestColour: {
      value: OBJECT_CLASSES.map((name) =>
        rgba(REST_POINT_BY_CLASS[name].colour, REST_POINT_BY_CLASS[name].opacity),
      ),
    },
    uRestSize: { value: OBJECT_CLASSES.map((name) => REST_POINT_BY_CLASS[name].sizePx) },
    uAboveColour: { value: rgba(ABOVE_POINT.colour, ABOVE_POINT.opacity) },
    uAboveSize: { value: ABOVE_POINT.sizePx },
    uWhose: { value: 0 },
    uGroupColour: { value: WHOSE_POINTS.map(styleColour) },
    uGroupSize: { value: WHOSE_POINTS.map((style) => style.sizePx) },
    uHistory: { value: 0 },
    uYear: { value: 0 },
    uFadeYears: { value: YEAR_DIAL_POINTS.fadeYears as number },
    uFresh: { value: 0 },
    uFreshYears: { value: new Vector2(...YEAR_DIAL_POINTS.freshYears) },
    uFreshSize: { value: YEAR_DIAL_POINTS.freshSize },
    uFreshOpacity: { value: YEAR_DIAL_POINTS.freshOpacity },
    uLitColour: { value: styleColour(YEAR_LIT_POINT) },
    uLitSize: { value: YEAR_LIT_POINT.sizePx },
    uJunk: { value: 0 },
    uJunkColour: { value: JUNK_POINTS.map(styleColour) },
    uJunkSize: { value: JUNK_POINTS.map((style) => style.sizePx) },
    uDim: { value: 1 },
    uAsk: { value: 0 },
    uAskRest: { value: styleColour(ASK_REST_POINT) },
    uAskRestSize: { value: ASK_REST_POINT.sizePx },
    uAskLit: { value: styleColour({ ...ASK_REST_POINT, opacity: ASK_ANSWER.opacity }) },
    uAskLitSize: { value: ASK_ANSWER.sizePx as number },
    uAskDim: { value: 1 },
    uAskPulse: { value: 0 },
    uAskPulseSize: { value: ASK_ANSWER.pulseSize },
  };
  const pointMaterial = new ShaderMaterial({
    uniforms: pointUniforms,
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: AdditiveBlending,
  });
  const pointGeometry = new BufferGeometry();
  // The program that draws the objects is made with the first picture, while the element sets
  // are still on their way: until they arrive, one point that is not drawn stands in for them,
  // with the same attributes of the same types. The first picture with objects then waits for
  // no shader.
  const standInGeometry = new BufferGeometry();
  standInGeometry.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
  standInGeometry.setAttribute('aVelocity', new BufferAttribute(new Float32Array(3), 3));
  standInGeometry.setAttribute('aState', new BufferAttribute(new Uint8Array([2]), 1));
  standInGeometry.setAttribute('aClass', new BufferAttribute(new Uint8Array(1), 1));
  standInGeometry.setAttribute('aGroup', new BufferAttribute(new Uint8Array(1), 1));
  standInGeometry.setAttribute('aYear', new BufferAttribute(new Uint16Array(1), 1));
  standInGeometry.setAttribute('aJunk', new BufferAttribute(new Uint8Array(1), 1));
  standInGeometry.setAttribute('aAsk', new BufferAttribute(new Uint8Array(1), 1));
  const standIn = new Points(standInGeometry, pointMaterial);
  standIn.frustumCulled = false;
  standIn.renderOrder = DRAW_ORDER.points;
  scene.add(standIn);
  let points: Points | null = null;
  let pointPositions: BufferAttribute | null = null;
  let pointVelocities: BufferAttribute | null = null;
  let pointStates: BufferAttribute | null = null;
  let pointClasses: BufferAttribute | null = null;
  let pointGroups: BufferAttribute | null = null;
  let pointYears: BufferAttribute | null = null;
  let pointJunk: BufferAttribute | null = null;
  let pointEmphasis: BufferAttribute | null = null;
  let frameTimeMs = 0;

  // ---- the trails
  const trailUniforms = {
    uDt: { value: 0 },
    uScale: pointUniforms.uScale,
    uColour: { value: rgba(ABOVE_POINT.colour, ABOVE_POINT.opacity) },
    uOpacity: { value: TRAILS.opacity as number },
  };
  const trailMaterial = new ShaderMaterial({
    uniforms: trailUniforms,
    vertexShader: TRAIL_VERTEX,
    fragmentShader: TRAIL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: AdditiveBlending,
  });
  let trailGeometry: BufferGeometry | null = null;
  let trailLines: LineSegments | null = null;
  let trailArrays: TrailBuffers | null = null;
  let trailTimeMs = 0;

  // ---- the horizon ring
  const ringGeometry = new BufferGeometry();
  ringGeometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array((HORIZON_RING.segments + 1) * 3), 3),
  );
  const ringMaterial = new LineBasicMaterial({
    color: HORIZON_RING.colour,
    transparent: true,
    opacity: HORIZON_RING.opacity,
    depthWrite: false,
  });
  const ring = new Line(ringGeometry, ringMaterial);
  ring.frustumCulled = false;
  ring.renderOrder = DRAW_ORDER.ring;
  ring.visible = false;
  scene.add(ring);

  // ---- the observer's mark
  const markerGeometry = new BufferGeometry();
  markerGeometry.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
  const markerUniforms = {
    uSize: { value: OBSERVER_MARKER.sizePx },
    uPixelRatio: { value: 1 },
    uColour: { value: new Color(OBSERVER_MARKER.colour) },
  };
  const marker = new Points(
    markerGeometry,
    new ShaderMaterial({
      uniforms: markerUniforms,
      vertexShader: MARKER_VERTEX,
      fragmentShader: MARKER_FRAGMENT,
      transparent: true,
      depthWrite: false,
      // The mark is one flat disc facing the camera and the ground under it is round: tested
      // against the ground pixel by pixel, the ring loses the side where the ground is nearer.
      // It is drawn whole or not at all; `render` decides which.
      depthTest: false,
    }),
  );
  marker.frustumCulled = false;
  marker.renderOrder = DRAW_ORDER.marker;
  marker.visible = false;
  scene.add(marker);
  // The observer's own place, without the mark's lift, once one has been set: the place the
  // page pins the place's label to, so the mark and its label leave and return together.
  let observerAt: Triple | null = null;

  const texture = (image: TexImageSource): Texture => {
    const made = new Texture(image as HTMLImageElement);
    made.colorSpace = SRGBColorSpace;
    made.anisotropy = renderer.capabilities.getMaxAnisotropy();
    made.wrapS = RepeatWrapping;
    made.needsUpdate = true;
    earthTextures.push(made);
    return made;
  };

  return {
    canvas,

    setObjectCount(count) {
      if (points !== null) throw new Error('The number of objects is set once');
      scene.remove(standIn);
      standInGeometry.dispose();
      pointPositions = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(
        DynamicDrawUsage,
      );
      pointVelocities = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(
        DynamicDrawUsage,
      );
      pointStates = new BufferAttribute(new Uint8Array(count).fill(2), 1).setUsage(
        DynamicDrawUsage,
      );
      pointClasses = new BufferAttribute(new Uint8Array(count).fill(CLASS_CODE_BEFORE_KNOWN), 1);
      pointGeometry.setAttribute('position', pointPositions);
      pointGeometry.setAttribute('aVelocity', pointVelocities);
      pointGeometry.setAttribute('aState', pointStates);
      pointGeometry.setAttribute('aClass', pointClasses);
      // Until the file that says what each object is has arrived: everything else, never lit, not junk.
      pointGroups = new BufferAttribute(new Uint8Array(count).fill(STORY_GROUP.rest), 1);
      pointYears = new BufferAttribute(new Uint16Array(count).fill(65535), 1);
      pointJunk = new BufferAttribute(new Uint8Array(count), 1);
      pointGeometry.setAttribute('aGroup', pointGroups);
      pointGeometry.setAttribute('aYear', pointYears);
      pointGeometry.setAttribute('aJunk', pointJunk);
      pointEmphasis = new BufferAttribute(new Uint8Array(count), 1);
      pointGeometry.setAttribute('aAsk', pointEmphasis);
      points = new Points(pointGeometry, pointMaterial);
      points.frustumCulled = false;
      points.renderOrder = DRAW_ORDER.points;
      scene.add(points);
    },

    setClasses(classCodes) {
      if (pointClasses === null) throw new Error('The classes need the number of objects first');
      (pointClasses.array as Uint8Array).set(classCodes);
      pointClasses.needsUpdate = true;
    },

    setStoryAttributes(groups, launchYears, junk) {
      if (pointGroups === null || pointYears === null || pointJunk === null) {
        throw new Error('The story needs the number of objects first');
      }
      (pointGroups.array as Uint8Array).set(groups);
      (pointYears.array as Uint16Array).set(launchYears);
      (pointJunk.array as Uint8Array).set(junk);
      pointGroups.needsUpdate = true;
      pointYears.needsUpdate = true;
      pointJunk.needsUpdate = true;
    },

    setFrame(frame) {
      if (pointPositions === null || pointVelocities === null || pointStates === null) {
        throw new Error('A frame needs the number of objects first');
      }
      (pointPositions.array as Float32Array).set(frame.positionsEcefKm);
      (pointVelocities.array as Float32Array).set(frame.velocitiesEcefKmS);
      packStates(frame.placed, frame.above, pointStates.array as Uint8Array);
      pointPositions.needsUpdate = true;
      pointVelocities.needsUpdate = true;
      pointStates.needsUpdate = true;
      frameTimeMs = frame.timeMs;
    },

    setTrails(buffers, ends, headTimeMs) {
      if (trailArrays !== buffers || trailGeometry === null) {
        // New arrays: the first trails, or more objects above than the old arrays held.
        if (trailLines !== null) scene.remove(trailLines);
        trailGeometry?.dispose();
        trailGeometry = new BufferGeometry();
        trailGeometry.setAttribute(
          'position',
          new BufferAttribute(buffers.positions, 3).setUsage(DynamicDrawUsage),
        );
        trailGeometry.setAttribute(
          'aVelocity',
          new BufferAttribute(buffers.velocities, 3).setUsage(DynamicDrawUsage),
        );
        trailGeometry.setAttribute(
          'aAge',
          new BufferAttribute(buffers.ages, 1).setUsage(DynamicDrawUsage),
        );
        trailLines = new LineSegments(trailGeometry, trailMaterial);
        trailLines.frustumCulled = false;
        trailLines.renderOrder = DRAW_ORDER.trails;
        scene.add(trailLines);
        trailArrays = buffers;
      }
      for (const name of ['position', 'aVelocity', 'aAge']) {
        const attribute = trailGeometry.getAttribute(name) as BufferAttribute;
        attribute.needsUpdate = true;
      }
      trailGeometry.setDrawRange(0, ends);
      trailTimeMs = headTimeMs;
    },

    setObserver(observer, ringAngleDeg) {
      const at = sceneFromGeodetic(observer.latitudeDeg, observer.longitudeDeg, observer.heightKm);
      const position = markerGeometry.getAttribute('position') as BufferAttribute;
      position.setXYZ(
        0,
        at[0] * OBSERVER_MARKER.lift,
        at[1] * OBSERVER_MARKER.lift,
        at[2] * OBSERVER_MARKER.lift,
      );
      position.needsUpdate = true;
      observerAt = at;
      const ringAttribute = ringGeometry.getAttribute('position') as BufferAttribute;
      (ringAttribute.array as Float32Array).set(
        ringPositions(observer, ringAngleDeg, HORIZON_RING.radius),
      );
      ringAttribute.needsUpdate = true;
      ring.visible = true;
    },

    setEarthImages(day, night) {
      const old = earthTextures.splice(0);
      earthUniforms.uDay.value = texture(day);
      earthUniforms.uNight.value = texture(night);
      for (const used of old) used.dispose();
    },

    setSun(direction) {
      earthUniforms.uSun.value.set(direction.x, direction.z, -direction.y).normalize();
    },

    setLook(look) {
      if (look.dashboard !== pointLookShare) {
        pointLookShare = look.dashboard;
        pointLookAt(pointLookShare, pointLook);
        for (let i = 0; i < pointLook.restOpacity.length; i++) {
          const colour = pointUniforms.uRestColour.value[i];
          if (colour !== undefined) colour.w = pointLook.restOpacity[i] ?? 0;
          pointUniforms.uRestSize.value[i] = pointLook.restSizePx[i] ?? 0;
        }
        pointUniforms.uAboveSize.value = pointLook.aboveSizePx;
      }
      ringMaterial.opacity = pointLook.ringOpacity * look.ring;
      ring.visible = observerAt !== null && ringMaterial.opacity > 0.001;
      trailUniforms.uOpacity.value = pointLook.trailsOpacity * look.trails;
      atmosphereUniforms.uIntensity.value = look.atmosphereIntensity;
      pointUniforms.uWhose.value = look.whose;
      pointUniforms.uHistory.value = look.history;
      pointUniforms.uYear.value = look.dialYear;
      pointUniforms.uFadeYears.value = look.yearFade ? YEAR_DIAL_POINTS.fadeYears : 0;
      pointUniforms.uFresh.value = look.fresh;
      pointUniforms.uJunk.value = look.junk;
      pointUniforms.uDim.value = look.dim;
      pointUniforms.uAsk.value = look.ask;
      pointUniforms.uAskDim.value = look.emphasisDim;
      pointUniforms.uAskPulse.value = look.emphasisPulse;
    },

    setEmphasis(indices, style) {
      if (pointEmphasis === null) return;
      const marks = pointEmphasis.array as Uint8Array;
      marks.fill(0);
      if (indices !== null) {
        for (const index of indices) if (index >= 0 && index < marks.length) marks[index] = 1;
      }
      pointEmphasis.needsUpdate = true;
      pointUniforms.uAskLit.value.copy(styleColour(style));
      pointUniforms.uAskLitSize.value = style.sizePx;
    },

    resize(nextWidth, nextHeight, nextPixelRatio) {
      width = Math.max(1, nextWidth);
      height = Math.max(1, nextHeight);
      pixelRatio = nextPixelRatio;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      pointUniforms.uPixelRatio.value = pixelRatio;
      markerUniforms.uPixelRatio.value = pixelRatio;
    },

    render(pose, nowMs) {
      camera.fov = pose.fovDeg;
      camera.aspect = width / height;
      camera.position.set(...pose.position);
      camera.up.set(...pose.up);
      camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
      if (pose.shiftX !== 0 || pose.shiftY !== 0) {
        camera.setViewOffset(
          width,
          height,
          -Math.round(pose.shiftX * width),
          -Math.round(pose.shiftY * height),
          width,
          height,
        );
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
      pointUniforms.uDt.value = frameTimeMs === 0 ? 0 : (nowMs - frameTimeMs) / 1000;
      trailUniforms.uDt.value = trailTimeMs === 0 ? 0 : (nowMs - trailTimeMs) / 1000;
      // The mark is not tested against the ground, so it is put away as a whole while the
      // Earth stands between the camera and its place.
      marker.visible = observerAt !== null && !hiddenByEarth(pose.position, ...observerAt);
      renderer.render(scene, camera);
    },

    dispose() {
      for (const used of earthTextures.splice(0)) used.dispose();
      placeholder.dispose();
      earth.geometry.dispose();
      earth.material.dispose();
      atmosphere.geometry.dispose();
      atmosphere.material.dispose();
      pointGeometry.dispose();
      pointMaterial.dispose();
      trailGeometry?.dispose();
      trailMaterial.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
      markerGeometry.dispose();
      marker.material.dispose();
      renderer.dispose();
    },
  };
}
