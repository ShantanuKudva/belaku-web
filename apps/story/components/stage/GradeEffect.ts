// The grade: a vignette and film grain, after bloom and before tone mapping, as in the approved
// sketch. A postprocessing Effect, so it merges into the same pass as bloom and tone mapping.
import { BlendFunction, Effect } from 'postprocessing';
import { Uniform } from 'three';

const FRAGMENT = /* glsl */ `
uniform float gradeTime;
uniform float gradeVignette;
uniform float gradeBlack;
uniform float gradeContrast;
float gradeHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + gradeTime) * 43758.5453); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float d = distance(uv, vec2(0.5));
  vec3 c = inputColor.rgb;
  // Black point and contrast, in the display's own brightness (lib/grade.ts holds the same sum). Skipped when neutral, so the
  // beats before the home journey are bit for bit what they were.
  if (gradeBlack > 0.0 || gradeContrast != 1.0) {
    vec3 p = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
    p = max(p - gradeBlack, 0.0) / (1.0 - gradeBlack);
    vec3 u = clamp(p, 0.0, 1.0);
    p += (u * u * (3.0 - 2.0 * u) - u) * (gradeContrast - 1.0) * 2.0;
    c = pow(max(p, vec3(0.0)), vec3(2.2));
  }
  c *= mix(1.0, smoothstep(0.85, 0.2, d), gradeVignette);
  c += (gradeHash(uv * 900.0) - 0.5) * 0.035;
  outputColor = vec4(c, inputColor.a);
}
`;

export class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['gradeTime', new Uniform(0)],
        ['gradeVignette', new Uniform(0.35)],
        ['gradeBlack', new Uniform(0)],
        ['gradeContrast', new Uniform(1)],
      ]),
    });
  }

  /** Seconds, wrapped, so the grain moves every frame. */
  setTime(seconds: number) {
    (this.uniforms.get('gradeTime') as Uniform<number>).value = seconds % 100;
  }

  /** How much the corners darken, 0 to 1. */
  setVignette(amount: number) {
    (this.uniforms.get('gradeVignette') as Uniform<number>).value = amount;
  }

  /** The black point, 0 to 1: this much of the display's brightness goes to black. */
  setBlack(amount: number) {
    (this.uniforms.get('gradeBlack') as Uniform<number>).value = amount;
  }

  /** The slope about mid grey, 1 for none. */
  setContrast(amount: number) {
    (this.uniforms.get('gradeContrast') as Uniform<number>).value = amount;
  }
}
