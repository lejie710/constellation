/**
 * The shader programs of the picture. Each is a pair: where a vertex goes,
 * and what colour a pixel gets.
 *
 * Object positions reach the shaders in Earth-fixed kilometres, exactly as
 * the orbit worker wrote them; the vertex shaders turn them into the scene
 * frame (x, z, -y, in Earth radii). Between two answers of the worker a
 * point moves along its own velocity for `uDt` seconds.
 */

/** The Earth: the day picture where the Sun is up, the city lights where it is not. */
export const EARTH_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vNormal = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const EARTH_FRAGMENT = /* glsl */ `
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform vec3 uSun;
uniform float uDayBrightness;
uniform float uNightBrightness;
uniform float uSaturation;
uniform float uLimb;
uniform float uLimbPower;
uniform float uDuskFrom;
uniform float uDuskTo;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorld;
vec3 saturate(vec3 c, float s) {
  float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(grey), c, s);
}
void main() {
  vec3 normal = normalize(vNormal);
  float day = smoothstep(uDuskFrom, uDuskTo, dot(normal, uSun));
  vec3 lit = saturate(texture2D(uDay, vUv).rgb, uSaturation) * uDayBrightness;
  vec3 dark = saturate(texture2D(uNight, vUv).rgb, uSaturation) * uNightBrightness;
  vec3 colour = mix(dark, lit, day);
  float facing = max(dot(normal, normalize(cameraPosition - vWorld)), 0.0);
  colour *= mix(1.0, pow(facing, uLimbPower), uLimb);
  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
}`;

/** The air: drawn on the inside of a slightly larger sphere, brightest at the Earth's edge. */
export const ATMOSPHERE_VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vNormal = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const ATMOSPHERE_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uIntensity;
uniform float uPower;
uniform float uEdge;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vec3 view = normalize(cameraPosition - vWorld);
  // 0 at the outer edge of the shell, 1 where the shell meets the Earth's edge.
  float rim = clamp(dot(-normalize(vNormal), view) / uEdge, 0.0, 1.0);
  float alpha = clamp(pow(rim, uPower) * uIntensity, 0.0, 1.0);
  gl_FragColor = vec4(uColour, alpha);
  #include <colorspace_fragment>
}`;

/**
 * Every object, in one draw call. `aState` is 0 for dust, 1 for an object
 * above the observer, 2 for an object that is not drawn; `aClass` chooses
 * the tone of the dust.
 *
 * What a colour means changes as the page scrolls, and it changes here, on
 * the GPU, with no array rebuilt: each object also carries its group
 * (`aGroup`), its launch year (`aYear`) and whether it is junk (`aJunk`), and
 * uniforms say which meaning is shown. `uWhose` blends from the first
 * screen's colours to the groups; `uHistory` blends from there to the year
 * dial, where a point is lit once `uYear` has reached its launch year;
 * `uJunk` blends the dial's one tone into junk and the rest. `uDim`
 * multiplies every point's strength: the points step back while a visitor
 * has picked one of them.
 *
 * Last, `uAsk` blends all of that into the look of "Ask the catalogue":
 * every point faint dust, except the objects an answer is about (`aAsk`),
 * which take the answer's colour. `uAskDim` lets the dust recede further
 * under an answer, and `uAskPulse` makes an answer's points larger for a
 * moment as they arrive.
 */
export const POINT_VERTEX = /* glsl */ `
attribute vec3 aVelocity;
attribute float aClass;
attribute float aState;
attribute float aGroup;
attribute float aYear;
attribute float aJunk;
attribute float aAsk;
uniform float uDt;
uniform float uScale;
uniform float uPixelRatio;
uniform vec4 uRestColour[6];
uniform float uRestSize[6];
uniform vec4 uAboveColour;
uniform float uAboveSize;
uniform float uWhose;
uniform vec4 uGroupColour[3];
uniform float uGroupSize[3];
uniform float uHistory;
uniform float uYear;
uniform float uFadeYears;
uniform float uFresh;
uniform vec2 uFreshYears;
uniform float uFreshSize;
uniform float uFreshOpacity;
uniform vec4 uLitColour;
uniform float uLitSize;
uniform float uJunk;
uniform vec4 uJunkColour[2];
uniform float uJunkSize[2];
uniform float uDim;
uniform float uAsk;
uniform vec4 uAskRest;
uniform float uAskRestSize;
uniform vec4 uAskLit;
uniform float uAskLitSize;
uniform float uAskDim;
uniform float uAskPulse;
uniform float uAskPulseSize;
varying vec4 vColour;
void main() {
  vec3 ecef = (position + aVelocity * uDt) * uScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(ecef.x, ecef.z, -ecef.y, 1.0);
  int kind = int(aClass + 0.5);
  vec4 colour = uRestColour[kind];
  float size = uRestSize[kind];
  if (aState > 0.5 && aState < 1.5) {
    colour = uAboveColour;
    size = uAboveSize;
  }
  int group = int(aGroup + 0.5);
  colour = mix(colour, uGroupColour[group], uWhose);
  size = mix(size, uGroupSize[group], uWhose);
  if (uHistory > 0.0) {
    float age = uYear - aYear;
    // 0 before the launch year, 1 once the dial has passed it; a cut when nothing may fade.
    float lit = uFadeYears > 0.0 ? clamp(age / uFadeYears, 0.0, 1.0) : step(0.0, age);
    // A point just lit is larger and brighter for a moment, while the dial turns.
    float fresh = lit * (1.0 - smoothstep(uFreshYears.x, uFreshYears.y, age)) * uFresh;
    int junk = aJunk > 0.5 ? 1 : 0;
    vec4 told = mix(uLitColour, uJunkColour[junk], uJunk);
    float toldSize = mix(uLitSize, uJunkSize[junk], uJunk) * (1.0 + uFreshSize * fresh);
    told.a *= lit * (1.0 + uFreshOpacity * fresh);
    colour = mix(colour, told, uHistory);
    size = mix(size, toldSize, uHistory);
  }
  if (uAsk > 0.0) {
    vec4 asked = uAskRest;
    float askedSize = uAskRestSize;
    asked.a *= uAskDim;
    if (aAsk > 0.5) {
      asked = uAskLit;
      askedSize = uAskLitSize * (1.0 + uAskPulseSize * uAskPulse);
    }
    colour = mix(colour, asked, uAsk);
    size = mix(size, askedSize, uAsk);
  }
  gl_PointSize = max(size * uPixelRatio, 0.0);
  if (aState > 1.5 || colour.a <= 0.0 || size <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
  }
  vColour = vec4(colour.rgb, min(colour.a, 1.0) * uDim);
}`;

export const POINT_FRAGMENT = /* glsl */ `
uniform float uGlow;
varying vec4 vColour;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float disc = smoothstep(1.0, 0.72, d);
  float glow = exp(-d * d * 3.2) * smoothstep(1.0, 0.7, d) + 0.6 * smoothstep(0.45, 0.1, d);
  float alpha = mix(disc, min(glow, 1.0), uGlow) * vColour.a;
  gl_FragColor = vec4(vColour.rgb, alpha);
  #include <colorspace_fragment>
}`;

/** Trails: line pieces through real past positions, fading towards the oldest end. */
export const TRAIL_VERTEX = /* glsl */ `
attribute vec3 aVelocity;
attribute float aAge;
uniform float uDt;
uniform float uScale;
uniform vec4 uColour;
uniform float uOpacity;
varying vec4 vColour;
void main() {
  vec3 ecef = (position + aVelocity * uDt) * uScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(ecef.x, ecef.z, -ecef.y, 1.0);
  float fade = 1.0 - aAge;
  vColour = vec4(uColour.rgb, uColour.a * uOpacity * fade * fade);
}`;

export const TRAIL_FRAGMENT = /* glsl */ `
varying vec4 vColour;
void main() {
  gl_FragColor = vColour;
  #include <colorspace_fragment>
}`;

/** The observer's mark: a ring with a dot at its centre, the same size at any distance. */
export const MARKER_VERTEX = /* glsl */ `
uniform float uSize;
uniform float uPixelRatio;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize * uPixelRatio;
}`;

export const MARKER_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float ring = smoothstep(0.10, 0.04, abs(d - 0.48));
  float centre = smoothstep(0.20, 0.12, d);
  float alpha = max(ring, centre);
  if (alpha <= 0.003) discard;
  gl_FragColor = vec4(uColour, alpha);
  #include <colorspace_fragment>
}`;
