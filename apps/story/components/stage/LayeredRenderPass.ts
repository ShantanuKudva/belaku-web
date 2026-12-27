// Draws the sets, then the lantern over them in its own scene with its own key light and its own lens, so that light
// never falls on a set. The lantern is always the nearest thing, so only depth is cleared between
// the two; the colour of the sets stays and bloom then grows from both.
import { Pass, RenderPass } from 'postprocessing';
import type { Camera, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';

export class LayeredRenderPass extends Pass {
  private readonly sets: RenderPass;
  private readonly lantern: RenderPass;

  constructor(sets: Scene, lantern: Scene, camera: Camera, lens: Camera) {
    super('LayeredRenderPass', sets, camera);
    this.needsSwap = false;
    this.needsDepthBlit = true;
    this.sets = new RenderPass(sets, camera);
    this.lantern = new RenderPass(lantern, lens);
    // Its own clear pass is off: the sets' colour must stay, and depth is cleared by hand in render().
    this.lantern.clearPass.enabled = false;
    this.lantern.ignoreBackground = true;
  }

  initialize(renderer: WebGLRenderer, alpha: boolean, frameBufferType: number) {
    this.sets.initialize(renderer, alpha, frameBufferType);
    this.lantern.initialize(renderer, alpha, frameBufferType);
  }

  setSize(width: number, height: number) {
    this.sets.setSize(width, height);
    this.lantern.setSize(width, height);
  }

  render(renderer: WebGLRenderer, input: WebGLRenderTarget | null, output: WebGLRenderTarget | null, deltaTime?: number, stencilTest?: boolean) {
    this.sets.render(renderer, input, output, deltaTime, stencilTest);
    // The composer leaves autoClear on for its first pass. The lantern must draw over what the sets
    // left, so three.js may not clear the colour again when it renders the second scene.
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(input);
    renderer.clearDepth();
    this.lantern.render(renderer, input, output, deltaTime, stencilTest);
    renderer.autoClear = autoClear;
  }

  dispose() {
    this.sets.dispose();
    this.lantern.dispose();
    super.dispose();
  }
}
